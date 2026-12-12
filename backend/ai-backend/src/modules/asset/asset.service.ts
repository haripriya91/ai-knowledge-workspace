import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
import { PUBLIC_ASSET_SELECT } from '../../common/access/public-select';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssetDto } from './dto/create-asset.dto';
import { S3Service } from '../../common/storage/s3.service';
import { TextExtractorService } from './text-extractor.service';

@Injectable()
export class AssetService {
  private readonly logger = new Logger(AssetService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3Service: S3Service,
    private readonly extractor: TextExtractorService,
    private readonly access: WorkspaceAccessService,
  ) {}
  private async cleanup(key: string) {
    try {
      await this.s3Service.deleteFile(key);
    } catch {
      this.logger.warn(`Storage cleanup needs retry for ${key}`);
    }
  }
  async createAsset(
    userId: string,
    dto: CreateAssetDto,
    file?: Express.Multer.File,
  ) {
    await this.access.requirePrivate(userId, dto.workspaceId, true);
    if (!file && dto.type !== 'text')
      throw new BadRequestException('Choose a source file.');
    const extracted = file
      ? await this.extractor.extract(file)
      : {
          type: 'text',
          text: this.extractor.normalize(dto.text || ''),
          mime: 'text/plain; charset=utf-8',
        };
    if (dto.type !== extracted.type)
      throw new BadRequestException('Source type does not match the file.');
    const fileKey = file
      ? await this.s3Service.uploadFile({ ...file, mimetype: extracted.mime })
      : null;
    try {
      return await this.prisma.asset.create({
        data: {
          name: dto.name?.trim() || file?.originalname || 'Text source',
          type: extracted.type,
          filePath: fileKey,
          userId,
          extractedText: extracted.text,
          workspaceId: dto.workspaceId,
          isPublic: false,
        },
      });
    } catch (error) {
      if (fileKey) await this.cleanup(fileKey);
      throw error;
    }
  }
  private async withUrls(assets: any[]) {
    return Promise.all(
      assets.map(async (asset) => ({
        ...asset,
        fileUrl: asset.filePath
          ? await this.s3Service.getSignedUrl(asset.filePath)
          : null,
      })),
    );
  }
  async getMyAssets(userId: string, workspaceId: string) {
    await this.access.requirePrivate(userId, workspaceId);
    return this.withUrls(
      await this.prisma.asset.findMany({
        where: { workspaceId },
        select: {
          ...PUBLIC_ASSET_SELECT,
          userId: true,
          filePath: true,
          createdAt: true,
          contentVersion: true,
          finalUrl: true, sourceTitle: true, sourceAuthor: true,
          sourcePublisher: true, sourceLicense: true, sourceLicenseUrl: true, fetchedAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
    );
  }
  async getPublicAssets(workspaceId: string) {
    return this.prisma.asset.findMany({
      where: { isPublic: true, workspaceId, workspace: { isPublic: true } },
      select: PUBLIC_ASSET_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }
  private async owned(userId: string, id: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Asset not found');
    await this.access.requirePrivate(userId, asset.workspaceId, true);
    if (asset.userId !== userId) throw new ForbiddenException('Not allowed');
    return asset;
  }
  async sourceText(userId: string, id: string) {
    await this.access.requireSource(userId, id);
    const source = await this.prisma.asset.findUniqueOrThrow({
      where: { id },
      select: { name: true, extractedText: true, contentVersion: true },
    });
    return {
      name: source.name,
      text: source.extractedText || '',
      contentVersion: source.contentVersion,
    };
  }
  async updateText(userId: string, id: string, name: string, text: string) {
    const asset = await this.owned(userId, id);
    if (asset.type !== 'text')
      throw new BadRequestException(
        'Only text sources can be edited directly. Replace other documents with a file.',
      );
    const normalized = this.extractor.normalize(text);
    const updated = await this.prisma.asset.update({
      where: { id },
      data: {
        name: name.trim() || asset.name,
        extractedText: normalized,
        filePath: null,
        contentVersion: { increment: 1 },
        summaryCacheKey: null,
        summaryCache: null,
        summaryCachedAt: null,
        flashcardCacheKey: null,
        flashcardCache: Prisma.DbNull,
        flashcardCachedAt: null,
        quizCacheKey: null,
        quizCache: Prisma.DbNull,
        quizCachedAt: null,
      },
    });
    if (asset.filePath) await this.cleanup(asset.filePath);
    return updated;
  }
  async deleteAsset(userId: string, assetId: string) {
    const asset = await this.owned(userId, assetId);
    if (asset.filePath) await this.s3Service.deleteFile(asset.filePath);
    return this.prisma.asset.delete({ where: { id: assetId } });
  }
  async replaceFile(
    userId: string,
    assetId: string,
    file: Express.Multer.File,
  ) {
    const asset = await this.owned(userId, assetId);
    const extracted = await this.extractor.extract(file);
    const newKey = await this.s3Service.uploadFile({
      ...file,
      mimetype: extracted.mime,
    });
    let updated;
    try {
      updated = await this.prisma.asset.update({
        where: { id: assetId },
        data: {
          filePath: newKey,
          name: file.originalname,
          type: extracted.type,
          url: null, finalUrl: null, sourceTitle: null, sourceAuthor: null,
          sourcePublisher: null, sourceLicense: null, sourceLicenseUrl: null, fetchedAt: null,
          extractedText: extracted.text,
          contentVersion: { increment: 1 },
          summaryCacheKey: null,
          flashcardCacheKey: null,
          quizCacheKey: null,
          summaryCache: null,
          summaryCachedAt: null,
          flashcardCache: Prisma.DbNull,
          flashcardCachedAt: null,
          quizCache: Prisma.DbNull,
          quizCachedAt: null,
        },
      });
    } catch (error) {
      await this.cleanup(newKey);
      throw error;
    }
    if (asset.filePath) await this.cleanup(asset.filePath);
    return updated;
  }
}
import { Prisma } from '@prisma/client';
