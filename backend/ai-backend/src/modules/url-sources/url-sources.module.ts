import {
  Module,
  Injectable,
  Controller,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  BadRequestException,
  ForbiddenException,
  HttpException,
} from '@nestjs/common';
import { IsString, IsNotEmpty, MaxLength, IsOptional } from 'class-validator';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
import { WorkspaceAccessModule } from '../../common/access/workspace-access.module';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { GetUser } from '../auth/get-user.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { UrlExtractorService } from './url-extractor.service';
export class ImportUrlDto {
  @IsString() @IsNotEmpty() workspaceId!: string;
  @IsString() @IsNotEmpty() @MaxLength(2048) url!: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
}
@Injectable()
export class UrlImportService {
  private active = 0;
  private slots = new Map<
    string,
    { time: number; count: number; active: number }
  >();
  constructor(
    private db: PrismaService,
    private access: WorkspaceAccessService,
    private extractor: UrlExtractorService,
  ) {}
  private async limited<T>(user: string, work: () => Promise<T>): Promise<T> {
    const now = Date.now();
    for (const [key, value] of this.slots)
      if (now - value.time > 3600000 && value.active === 0)
        this.slots.delete(key);
    const slot = this.slots.get(user) || { time: now, count: 0, active: 0 };
    if (
      this.active >= 4 ||
      slot.active ||
      slot.count >= 10 ||
      (this.slots.size >= 10000 && !this.slots.has(user))
    )
      throw new HttpException(
        'URL import limit reached. Try again later.',
        429,
      );
    slot.count++;
    slot.active++;
    this.active++;
    this.slots.set(user, slot);
    try {
      return await work();
    } finally {
      slot.active--;
      this.active--;
    }
  }
  async create(user: string, dto: ImportUrlDto) {
    await this.access.requirePrivate(user, dto.workspaceId, true);
    return this.limited(user, async () => {
      const article = await this.extractor.extract(dto.url);
      // Membership may have been revoked while the network request was running.
      await this.access.requirePrivate(user, dto.workspaceId, true);
      return this.db.asset.create({
        data: {
          name: dto.name?.trim() || article.title,
          type: 'url',
          url: article.url,
          finalUrl: article.finalUrl,
          extractedText: article.text,
          sourceTitle: article.title,
          sourceAuthor: article.author,
          sourcePublisher: article.publisher,
          fetchedAt: article.fetchedAt,
          userId: user,
          workspaceId: dto.workspaceId,
          isPublic: false,
        },
      });
    });
  }
  async refresh(user: string, id: string) {
    const asset = await this.db.asset.findUnique({ where: { id } });
    if (!asset) throw new BadRequestException('Source not found.');
    await this.access.requirePrivate(user, asset.workspaceId, true);
    if (asset.userId !== user)
      throw new ForbiddenException(
        'Only the source owner can refresh this URL.',
      );
    if (asset.type !== 'url' || !asset.url)
      throw new BadRequestException('Choose an imported URL source.');
    return this.limited(user, async () => {
      const article = await this.extractor.extract(asset.url!);
      await this.access.requirePrivate(user, asset.workspaceId, true);
      if (article.text === asset.extractedText) {
        const saved = await this.db.asset.updateMany({
          where: { id, contentVersion: asset.contentVersion },
          data: { fetchedAt: article.fetchedAt, finalUrl: article.finalUrl },
        });
        if (!saved.count)
          throw new HttpException(
            'The source changed during refresh. Reload and retry.',
            409,
          );
        return { id, changed: false };
      }
      const result = await this.db.asset.updateMany({
        where: { id, userId: user, contentVersion: asset.contentVersion },
        data: {
          extractedText: article.text,
          sourceTitle: article.title,
          sourceAuthor: article.author,
          sourcePublisher: article.publisher,
          finalUrl: article.finalUrl,
          fetchedAt: article.fetchedAt,
          contentVersion: { increment: 1 },
          summaryCache: null,
          summaryCacheKey: null,
          summaryCachedAt: null,
          flashcardCache: Prisma.DbNull,
          flashcardCacheKey: null,
          flashcardCachedAt: null,
          quizCache: Prisma.DbNull,
          quizCacheKey: null,
          quizCachedAt: null,
        },
      });
      if (!result.count)
        throw new HttpException(
          'The source changed during refresh. Reload and retry.',
          409,
        );
      return { id, changed: true };
    });
  }
}
@Controller('url-sources')
@UseGuards(JwtAuthGuard)
export class UrlSourcesController {
  constructor(private service: UrlImportService) {}
  @Post() create(@GetUser() user: JwtPayload, @Body() dto: ImportUrlDto) {
    return this.service.create(user.userId, dto);
  }
  @Patch(':id/refresh') refresh(
    @GetUser() user: JwtPayload,
    @Param('id') id: string,
  ) {
    return this.service.refresh(user.userId, id);
  }
}
@Module({
  imports: [WorkspaceAccessModule],
  providers: [UrlExtractorService, UrlImportService],
  controllers: [UrlSourcesController],
  exports: [UrlExtractorService],
})
export class UrlSourcesModule {}
