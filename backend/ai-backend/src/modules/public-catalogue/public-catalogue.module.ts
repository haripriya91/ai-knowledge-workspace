import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Module,
  Injectable,
  NotFoundException,
  ConflictException,
  UseGuards,
  HttpException,
  BadRequestException,
} from '@nestjs/common';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { AiModule } from '../ai/ai.module';
import { studyCacheKey } from '../ai/cache-key';
import { UrlSourcesModule } from '../url-sources/url-sources.module';
import {
  UrlExtractorService,
  UrlImportError,
} from '../url-sources/url-extractor.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { GetUser } from '../auth/get-user.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
const publicSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  category: true,
  thumbnail: true,
  assets: {
    where: { isPublic: true, type: 'url' },
    orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }],
    select: {
      id: true,
      name: true,
      url: true,
      finalUrl: true,
      sourceTitle: true,
      sourceAuthor: true,
      sourcePublisher: true,
      sourceLicense: true,
      sourceLicenseUrl: true,
      fetchedAt: true,
      processingStatus: true,
      processedUrl: true,
      processingError: true,
      summaryCache: true,
    },
  },
} satisfies Prisma.WorkspaceSelect;
type PublicRow = Prisma.WorkspaceGetPayload<{ select: typeof publicSelect }>;
export class PublicListQuery {
  @IsOptional() @Matches(/^[1-9]\d{0,5}$/) page?: string;
  @IsOptional() @IsString() @MaxLength(120) category?: string;
}
@Injectable()
export class PublicCatalogueService {
  constructor(
    private db: PrismaService,
    private extractor: UrlExtractorService,
    private ai: AiService,
  ) {}
  private where(identifier: string) {
    if (!identifier || identifier.length > 160)
      throw new NotFoundException('Public workspace not found.');
    return { isPublic: true, OR: [{ id: identifier }, { slug: identifier }] };
  }
  private dto(row: PublicRow, details = false) {
    const sources = row.assets.map((a) => ({
      id: a.id,
      name: a.name,
      url: a.url,
      finalUrl: a.finalUrl,
      sourceTitle: a.sourceTitle,
      author: a.sourceAuthor,
      publisher: a.sourcePublisher,
      license: a.sourceLicense,
      licenseUrl: a.sourceLicenseUrl,
      fetchedAt: a.fetchedAt,
      status:
        a.processingStatus === 'ready' && a.url !== a.processedUrl
          ? 'unprocessed'
          : a.processingStatus,
      errorCode: a.processingError,
      hasSummary:
        a.processingStatus === 'ready' &&
        a.url === a.processedUrl &&
        !!a.summaryCache,
      ...(details
        ? {
            summary:
              a.processingStatus === 'ready' && a.url === a.processedUrl
                ? a.summaryCache
                : null,
          }
        : {}),
    }));
    const primary = sources[0];
    const status = !sources.length
      ? 'unprocessed'
      : sources.some((a) => a.status === 'processing')
        ? 'processing'
        : sources.some((a) => a.status === 'failed')
          ? 'failed'
          : sources.every((a) => a.status === 'ready')
            ? 'ready'
            : 'unprocessed';
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      category: row.category || 'Uncategorised',
      thumbnail: row.thumbnail,
      url: primary?.url || null,
      publisher: primary?.publisher || null,
      license: primary?.license || null,
      licenseUrl: primary?.licenseUrl || null,
      sourceTitle: primary?.sourceTitle || null,
      finalUrl: primary?.finalUrl || null,
      fetchedAt: primary?.fetchedAt || null,
      status,
      hasSummary: sources.some((a) => a.hasSummary),
      canCopy:
        !!sources.length &&
        sources.every((a) => a.status === 'ready' && !!a.url),
      ...(details ? { summary: primary?.summary || null, sources } : {}),
    };
  }
  async list(query: PublicListQuery = {}) {
    const where: Prisma.WorkspaceWhereInput = {
      isPublic: true,
      ...(query.category && query.category !== 'All'
        ? {
            category:
              query.category === 'Uncategorised' ? null : query.category,
          }
        : {}),
    };
    const total = await this.db.workspace.count({ where });
    const page = Math.min(
      Number(query.page || 1),
      Math.max(1, Math.ceil(total / 6)),
    );
    const [rows, categories] = await Promise.all([
      this.db.workspace.findMany({
        where,
        select: publicSelect,
        orderBy: [{ publicOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * 6,
        take: 6,
      }),
      this.db.workspace.findMany({
        where: { isPublic: true },
        distinct: ['category'],
        select: { category: true },
      }),
    ]);
    return {
      items: rows.map((row) => this.dto(row)),
      total,
      page,
      pageSize: 6,
      categories: categories
        .map((row) => row.category || 'Uncategorised')
        .sort(),
    };
  }
  async details(identifier: string) {
    const row = await this.db.workspace.findFirst({
      where: this.where(identifier),
      select: publicSelect,
    });
    if (!row) throw new NotFoundException('Public workspace not found.');
    return this.dto(row, true);
  }
  async credits() {
    return (
      await this.db.asset.findMany({
        where: { isPublic: true, type: 'url', workspace: { isPublic: true } },
        select: {
          id: true,
          name: true,
          url: true,
          sourcePublisher: true,
          sourceLicense: true,
          sourceLicenseUrl: true,
        },
        orderBy: { name: 'asc' },
      })
    ).map((a) => ({
      id: a.id,
      name: a.name,
      url: a.url,
      publisher: a.sourcePublisher,
      license: a.sourceLicense,
      licenseUrl: a.sourceLicenseUrl,
    }));
  }
  async failedIdentifiers() {
    return this.db.workspace.findMany({
      where: {
        isPublic: true,
        assets: {
          some: { isPublic: true, type: 'url', processingStatus: 'failed' },
        },
      },
      select: { id: true, slug: true, name: true },
      orderBy: [{ publicOrder: 'asc' }, { id: 'asc' }],
    });
  }
  async identifiers() {
    return this.db.workspace.findMany({
      where: { isPublic: true },
      select: { id: true, slug: true, name: true },
      orderBy: [{ publicOrder: 'asc' }, { id: 'asc' }],
    });
  }
  async copy(userId: string, identifier: string) {
    const where = this.where(identifier);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      if (
        (await tx.workspaceUser.count({
          where: {
            userId,
            role: 'OWNER',
            createdAt: { gte: new Date(Date.now() - 86400000) },
          },
        })) >= 30
      )
        throw new HttpException('Daily workspace creation limit reached.', 429);
      const workspace = await tx.workspace.findFirst({
        where,
        include: {
          assets: {
            where: { isPublic: true, type: 'url' },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          },
        },
      });
      if (!workspace)
        throw new NotFoundException('Public workspace not found.');
      if (
        !workspace.assets.length ||
        workspace.assets.some(
          (a) =>
            a.processingStatus !== 'ready' ||
            a.url !== a.processedUrl ||
            !a.extractedText ||
            !a.url,
        )
      )
        throw new ConflictException(
          'This workspace has unprepared sources. Read the original links while preparation is pending.',
        );
      const model = process.env.CLAUDE_MODEL || 'claude-haiku-4-5';
      return tx.workspace.create({
        data: {
          name: workspace.name,
          description: workspace.description,
          category: workspace.category,
          thumbnail: workspace.thumbnail,
          isPublic: false,
          workspaceUsers: { create: { userId, role: 'OWNER' } },
          assets: {
            create: workspace.assets.map((source) => {
              const cached =
                !!source.summaryCache &&
                source.summaryCacheKey ===
                  studyCacheKey('summary', source.extractedText!, model);
              return {
                name: source.name,
                type: 'url',
                url: source.url,
                finalUrl: source.finalUrl,
                sourceTitle: source.sourceTitle,
                sourceAuthor: source.sourceAuthor,
                sourcePublisher: source.sourcePublisher,
                sourceLicense: source.sourceLicense,
                sourceLicenseUrl: source.sourceLicenseUrl,
                fetchedAt: source.fetchedAt,
                extractedText: source.extractedText,
                contentHash: source.contentHash,
                processingStatus: 'ready',
                processedUrl: source.url,
                isPublic: false,
                userId,
                summaryCache: cached ? source.summaryCache : null,
                summaryCacheKey: cached ? source.summaryCacheKey : null,
                summaryCachedAt: cached ? source.summaryCachedAt : null,
              };
            }),
          },
        },
        select: { id: true, name: true, isPublic: true },
      });
    });
  }
  async prepare(identifier: string, summary = false) {
    const workspace = await this.db.workspace.findFirst({
      where: this.where(identifier),
      select: {
        id: true,
        assets: {
          where: { isPublic: true, type: 'url' },
          select: { id: true },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!workspace) throw new NotFoundException('Public workspace not found.');
    if (!workspace.assets.length)
      throw new BadRequestException(
        'Add a public URL asset to this workspace before preparation.',
      );
    const results: unknown[] = [];
    let firstError: unknown;
    for (const asset of workspace.assets) {
      try {
        results.push(await this.prepareSource(workspace.id, asset.id, summary));
      } catch (error) {
        firstError ||= error;
      }
    }
    if (firstError) throw firstError;
    return { id: workspace.id, status: 'ready', sources: results };
  }
  private async prepareSource(
    workspaceId: string,
    id: string,
    summary: boolean,
  ) {
    const source = await this.db.asset.findFirst({
      where: {
        id,
        workspaceId,
        isPublic: true,
        type: 'url',
        workspace: { isPublic: true },
      },
    });
    if (!source?.url)
      throw new BadRequestException(
        'Set the public source URL before preparation.',
      );
    const now = new Date();
    const claim = await this.db.asset.updateMany({
      where: {
        id,
        isPublic: true,
        workspace: { isPublic: true },
        OR: [
          { processingStatus: { not: 'processing' } },
          { processingAt: { lt: new Date(now.getTime() - 600000) } },
        ],
      },
      data: {
        processingStatus: 'processing',
        processingAt: now,
        processingError: null,
      },
    });
    if (!claim.count)
      throw new ConflictException('This public source is already processing.');
    try {
      const article = await this.extractor.extract(source.url);
      if (new URL(article.finalUrl).hostname !== new URL(source.url).hostname)
        throw new UrlImportError(
          'publisher_changed',
          'The source redirected to a different publisher. Review its URL in the database.',
        );
      const key = studyCacheKey(
        'summary',
        article.text,
        process.env.CLAUDE_MODEL || 'claude-haiku-4-5',
      );
      let saved = source.summaryCacheKey === key ? source.summaryCache : null;
      if (summary && !saved)
        saved = (await this.ai.preparePublicSummary(article.text)).text;
      const changed =
        source.extractedText !== null &&
        (source.extractedText !== article.text ||
          source.processedUrl !== source.url);
      const result = await this.db.asset.updateMany({
        where: {
          id,
          workspaceId,
          isPublic: true,
          url: source.url,
          processingAt: now,
          contentVersion: source.contentVersion,
          workspace: { isPublic: true },
        },
        data: {
          processingStatus: 'ready',
          processedUrl: source.url,
          processingError: null,
          processingAt: null,
          sourceTitle: article.title,
          sourceAuthor: article.author,
          sourcePublisher: source.sourcePublisher || article.publisher,
          finalUrl: article.finalUrl,
          extractedText: article.text,
          fetchedAt: article.fetchedAt,
          contentHash: createHash('sha256').update(article.text).digest('hex'),
          ...(changed
            ? {
                contentVersion: { increment: 1 },
                flashcardCache: Prisma.DbNull,
                flashcardCacheKey: null,
                flashcardCachedAt: null,
                quizCache: Prisma.DbNull,
                quizCacheKey: null,
                quizCachedAt: null,
              }
            : {}),
          summaryCache: saved,
          summaryCacheKey: saved ? key : null,
          summaryCachedAt: saved
            ? source.summaryCacheKey === key
              ? source.summaryCachedAt
              : now
            : null,
        },
      });
      if (!result.count)
        throw new ConflictException(
          'Source settings changed during preparation. Reload and retry.',
        );
      return { id, status: 'ready', hasSummary: !!saved };
    } catch (error) {
      const failure =
        error instanceof HttpException ? error.getResponse() : null;
      const contextError =
        typeof failure === 'object' &&
        failure !== null &&
        'code' in failure &&
        failure.code === 'context_too_large';
      await this.db.asset.updateMany({
        where: { id, processingAt: now },
        data: {
          processingStatus: 'failed',
          processingError:
            error instanceof UrlImportError
              ? error.reason
              : contextError
                ? 'context_too_large'
                : 'processing_failed',
          processingAt: null,
          summaryCache: null,
          summaryCacheKey: null,
          summaryCachedAt: null,
        },
      });
      throw error;
    }
  }
}
@Controller(['public-catalogue', 'workspaces/public'])
export class PublicCatalogueController {
  constructor(private service: PublicCatalogueService) {}
  @Get(['', 'catalogue']) list(@Query() query: PublicListQuery) {
    return this.service.list(query);
  }
  @Get('credits') credits() {
    return this.service.credits();
  }
  @Get([':slug', 'details/:slug']) details(@Param('slug') id: string) {
    return this.service.details(id);
  }
  @Post(':slug/copy') @UseGuards(JwtAuthGuard) copy(
    @GetUser() user: JwtPayload,
    @Param('slug') id: string,
  ) {
    return this.service.copy(user.userId, id);
  }
}
@Module({
  imports: [UrlSourcesModule, AiModule],
  providers: [PublicCatalogueService],
  controllers: [PublicCatalogueController],
  exports: [PublicCatalogueService],
})
export class PublicCatalogueModule {}
