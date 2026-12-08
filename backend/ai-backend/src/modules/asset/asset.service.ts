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
import { PdfExtractorService } from '../ai/pdf-extractor.service';

@Injectable()
export class AssetService {
  private readonly logger = new Logger(AssetService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3Service: S3Service,
    private readonly pdfExtractorService: PdfExtractorService,
    private readonly access: WorkspaceAccessService,
  ) {}
  private validate(
    file?: Express.Multer.File,
  ): asserts file is Express.Multer.File {
    if (
      !file?.buffer ||
      file.size > 5 * 1024 * 1024 ||
      !file.buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'))
    ) {
      throw new BadRequestException(
        'Upload a valid PDF up to 5 MB. URL and DOCX ingestion are paused.',
      );
    }
  }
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
    this.validate(file);
    await this.access.requirePrivate(userId, dto.workspaceId, true);
    const extractedText = await this.pdfExtractorService.extractBuffer(
      file.buffer,
    );
    const fileKey = await this.s3Service.uploadFile(file);
    try {
      return await this.prisma.asset.create({
        data: {
          name: dto.name?.trim() || file.originalname,
          type: 'pdf',
          filePath: fileKey,
          userId,
          extractedText,
          workspaceId: dto.workspaceId,
          isPublic: false,
        },
      });
    } catch (error) {
      await this.cleanup(fileKey);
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
    this.validate(file);
    const asset = await this.owned(userId, assetId);
    const extractedText = await this.pdfExtractorService.extractBuffer(
      file.buffer,
    );
    const newKey = await this.s3Service.uploadFile(file);
    let updated;
    try {
      updated = await this.prisma.asset.update({
        where: { id: assetId },
        data: {
          filePath: newKey,
          name: file.originalname,
          type: 'pdf',
          url: null,
          extractedText,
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
