import { Test } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  BadRequestException,
} from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import {
  UrlExtractorService,
  UrlImportError,
} from '../src/modules/url-sources/url-extractor.service';
import { PublicCatalogueService } from '../src/modules/public-catalogue/public-catalogue.module';
import { AiService } from '../src/modules/ai/ai.service';
import { studyCacheKey } from '../src/modules/ai/cache-key';

describe('URL imports and curated public snapshots (real database, simulated network/AI)', () => {
  let app: INestApplication,
    db: PrismaService,
    owner: string,
    other: string,
    token: string,
    otherToken: string,
    w: string,
    source: string;
  const workspaces: string[] = [],
    slug = `public-test-${randomUUID()}`;
  const text = 'Renewable energy uses naturally replenished sources. '.repeat(
    20,
  );
  const article = {
    url: 'https://example.com/article',
    finalUrl: 'https://example.com/article',
    title: 'Readable article',
    text,
    author: 'Example author',
    publisher: 'example.com',
    fetchedAt: new Date(),
  };
  const extract = jest.fn().mockImplementation(async (url: string) => ({
    ...article,
    url,
    finalUrl: url,
  }));
  let service: PublicCatalogueService;
  let publicSourceId: string;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(UrlExtractorService)
      .useValue({ extract })
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe());
    await app.init();
    db = app.get(PrismaService);
    service = app.get(PublicCatalogueService);
    for (const name of ['owner', 'other']) {
      const email = `url-${name}-${randomUUID()}@example.test`;
      const user = await db.user.create({
        data: {
          email,
          isActive: true,
          password: await bcrypt.hash('url-test-password', 10),
        },
      });
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password: 'url-test-password' })
        .expect(201);
      if (name === 'owner') {
        owner = user.id;
        token = login.body.accessToken;
      } else {
        other = user.id;
        otherToken = login.body.accessToken;
      }
    }
    const workspace = await request(app.getHttpServer())
      .post('/api/workspaces')
      .auth(token, { type: 'bearer' })
      .send({ name: 'URL private test' })
      .expect(201);
    w = workspace.body.id;
    workspaces.push(w);
    const pub = await db.workspace.create({
      data: {
        name: 'Public test workspace',
        slug,
        isPublic: true,
        category: 'Test',
        assets: {
          create: {
            name: 'Article',
            type: 'url',
            url: article.url,
            isPublic: true,
            sourcePublisher: 'Example',
            sourceLicense: 'Test attribution',
          },
        },
      },
      include: { assets: true },
    });
    workspaces.push(pub.id);
    publicSourceId = pub.assets[0].id;
  });
  afterAll(async () => {
    if (db) {
      await db.asset.deleteMany({ where: { workspaceId: { in: workspaces } } });
      await db.workspaceUser.deleteMany({
        where: { workspaceId: { in: workspaces } },
      });
      await db.workspace.deleteMany({ where: { id: { in: workspaces } } });

      await db.user.deleteMany({ where: { id: { in: [owner, other] } } });
    }
    await app?.close();
  });
  it('lists seeded records and newly inserted public workspaces from the database with server pagination', async () => {
    const list = await request(app.getHttpServer())
      .get('/api/workspaces/public/catalogue?page=1')
      .expect(200);
    expect((await service.identifiers()).some((row) => row.slug === slug)).toBe(
      true,
    );
    expect(list.body.items.length).toBe(6);
    expect(list.body.total).toBeGreaterThanOrEqual(19);
    expect(list.body.categories).toContain('Test');
    const filtered = await request(app.getHttpServer())
      .get('/api/workspaces/public/catalogue?category=Test')
      .expect(200);
    expect(filtered.body.items.some((entry: any) => entry.slug === slug)).toBe(
      true,
    );
    await db.workspace.update({
      where: { slug },
      data: { name: 'Database-edited name' },
    });
    const detail = await request(app.getHttpServer())
      .get(`/api/workspaces/public/details/${slug}`)
      .expect(200);
    expect(detail.body.name).toBe('Database-edited name');
    expect(detail.body.sources[0].id).toBe(publicSourceId);
    expect(detail.body.sources[0].extractedText).toBeUndefined();
    expect(detail.body.workspaceUsers).toBeUndefined();
    const privateDetail = await request(app.getHttpServer())
      .get(`/api/workspaces/public/details/${w}`)
      .expect(404);
    const page2 = await request(app.getHttpServer())
      .get('/api/workspaces/public/catalogue?page=2')
      .expect(200);
    expect(page2.body.items.length).toBe(6);
    expect(
      list.body.items.some((a: any) =>
        page2.body.items.some((b: any) => a.id === b.id),
      ),
    ).toBe(false);
  });
  it('checks private workspace permission before any URL access', async () => {
    extract.mockClear();
    await request(app.getHttpServer())
      .post('/api/url-sources')
      .auth(otherToken, { type: 'bearer' })
      .send({ workspaceId: w, url: article.url })
      .expect(403);
    expect(extract).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/api/url-sources')
      .send({ workspaceId: w, url: article.url })
      .expect(401);
  });
  it('saves a private extracted snapshot and exposes preview only to its member', async () => {
    const result = await request(app.getHttpServer())
      .post('/api/url-sources')
      .auth(token, { type: 'bearer' })
      .send({ workspaceId: w, url: article.url })
      .expect(201);
    source = result.body.id;
    expect(result.body.type).toBe('url');
    expect(result.body.isPublic).toBe(false);
    const preview = await request(app.getHttpServer())
      .get(`/api/assets/source/${source}/text`)
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(preview.body.text).toBe(text);
    await request(app.getHttpServer())
      .get(`/api/assets/source/${source}/text`)
      .auth(otherToken, { type: 'bearer' })
      .expect(403);
    const publicAssets = await request(app.getHttpServer())
      .get(`/api/assets/publicAssets/${w}`)
      .expect(200);
    expect(publicAssets.body).toEqual([]);
  });
  it('reuses URL summary results and denies non-owner AI/cache access', async () => {
    const key = studyCacheKey(
      'summary',
      text,
      process.env.CLAUDE_MODEL || 'claude-haiku-4-5',
    );
    await db.asset.update({
      where: { id: source },
      data: {
        summaryCache: 'Saved URL summary',
        summaryCacheKey: key,
        summaryCachedAt: new Date(),
      },
    });
    const result = await request(app.getHttpServer())
      .post('/api/ai/process')
      .auth(token, { type: 'bearer' })
      .send({ workspaceId: w, assetId: source, action: 'summary' })
      .expect(201);
    expect(result.body.data).toBe('Saved URL summary');
    expect(result.body.meta.source).toBe('cache');
    await request(app.getHttpServer())
      .post('/api/ai/process')
      .auth(otherToken, { type: 'bearer' })
      .send({ workspaceId: w, assetId: source, action: 'summary' })
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/sources/${source}/notes`)
      .auth(otherToken, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/sources/${source}/chat`)
      .auth(otherToken, { type: 'bearer' })
      .expect(403);
  });
  it('refreshes unchanged content without invalidation; changed content starts a new version', async () => {
    await request(app.getHttpServer())
      .patch(`/api/url-sources/${source}/refresh`)
      .auth(token, { type: 'bearer' })
      .send({})
      .expect(200);
    expect(
      (await db.asset.findUniqueOrThrow({ where: { id: source } }))
        .summaryCache,
    ).toBe('Saved URL summary');
    extract.mockResolvedValueOnce({
      ...article,
      text: text + ' Updated content.',
    });
    await request(app.getHttpServer())
      .patch(`/api/url-sources/${source}/refresh`)
      .auth(token, { type: 'bearer' })
      .send({})
      .expect(200);
    const changed = await db.asset.findUniqueOrThrow({ where: { id: source } });
    expect(changed.contentVersion).toBe(2);
    expect(changed.summaryCache).toBeNull();
  });
  it('returns an honest failure without creating a fabricated source', async () => {
    const before = await db.asset.count({ where: { workspaceId: w } });
    extract.mockRejectedValueOnce(
      new UrlImportError('no_readable_text', 'No readable article text.'),
    );
    const result = await request(app.getHttpServer())
      .post('/api/url-sources')
      .auth(token, { type: 'bearer' })
      .send({ workspaceId: w, url: article.url })
      .expect(400);
    expect(result.body.code).toBe('no_readable_text');
    expect(await db.asset.count({ where: { workspaceId: w } })).toBe(before);
  });
  it('publishes metadata but no raw text or generation endpoints', async () => {
    await db.asset.update({
      where: { id: publicSourceId },
      data: {
        processingStatus: 'unprocessed',
        extractedText: null,
        summaryCache: null,
        summaryCacheKey: null,
      },
    });
    extract.mockClear();
    const empty = await request(app.getHttpServer())
      .get(`/api/public-catalogue/${slug}`)
      .expect(200);
    expect(empty.body.status).toBe('unprocessed');
    expect(empty.body.summary).toBeNull();
    await request(app.getHttpServer())
      .post(`/api/public-catalogue/${slug}/copy`)
      .auth(token, { type: 'bearer' })
      .send({})
      .expect(409);
    await request(app.getHttpServer())
      .post(`/api/public-catalogue/${slug}/prepare`)
      .send({})
      .expect(404);
    expect(extract).not.toHaveBeenCalled();
    const model = process.env.CLAUDE_MODEL || 'claude-haiku-4-5';
    jest.spyOn(app.get(AiService), 'preparePublicSummary').mockResolvedValue({
      text: 'Prepared public summary',
      key: studyCacheKey('summary', text, model),
    });
    await service.prepare(slug, true);
    extract.mockClear();
    const page = await request(app.getHttpServer())
      .get(`/api/public-catalogue/${slug}`)
      .expect(200);
    expect(page.body.summary).toBe('Prepared public summary');
    expect(page.body.canCopy).toBe(true);
    expect(page.body.extractedText).toBeUndefined();
    expect(page.body.contentHash).toBeUndefined();
    expect(page.body.summaryKey).toBeUndefined();
    expect(extract).not.toHaveBeenCalled();
  });
  it('copies a prepared snapshot into an independently owned private workspace', async () => {
    await request(app.getHttpServer())
      .post(`/api/public-catalogue/${slug}/copy`)
      .send({})
      .expect(401);
    const first = await request(app.getHttpServer())
      .post(`/api/public-catalogue/${slug}/copy`)
      .auth(token, { type: 'bearer' })
      .send({})
      .expect(201);
    workspaces.push(first.body.id);
    const second = await request(app.getHttpServer())
      .post(`/api/public-catalogue/${slug}/copy`)
      .auth(otherToken, { type: 'bearer' })
      .send({})
      .expect(201);
    workspaces.push(second.body.id);
    const a = await db.asset.findFirstOrThrow({
        where: { workspaceId: first.body.id },
      }),
      b = await db.asset.findFirstOrThrow({
        where: { workspaceId: second.body.id },
      });
    expect(a.id).not.toBe(b.id);
    expect(a.userId).toBe(owner);
    expect(b.userId).toBe(other);
    expect(a.isPublic).toBe(false);
    expect(a.summaryCache).toBe('Prepared public summary');
    expect(await db.note.count({ where: { assetId: a.id } })).toBe(0);
    expect(await db.conversation.count({ where: { assetId: a.id } })).toBe(0);
    await db.asset.update({
      where: { id: a.id },
      data: { extractedText: 'Independent edit' },
    });
    expect(
      (await db.asset.findUniqueOrThrow({ where: { id: b.id } })).extractedText,
    ).toBe(text);
    expect(
      (await db.asset.findUniqueOrThrow({ where: { id: publicSourceId } }))
        .extractedText,
    ).toBe(text);
    await request(app.getHttpServer())
      .get(`/api/assets/${first.body.id}`)
      .auth(otherToken, { type: 'bearer' })
      .expect(403);
  });
  it('hides stale previews after a database URL edit until the saved source is prepared again', async () => {
    const source = await db.asset.findUniqueOrThrow({
      where: { id: publicSourceId },
    });
    await db.asset.update({
      where: { id: publicSourceId },
      data: { url: 'https://example.com/changed-article' },
    });
    const detail = await request(app.getHttpServer())
      .get(`/api/workspaces/public/details/${slug}`)
      .expect(200);
    expect(detail.body.status).toBe('unprocessed');
    expect(detail.body.summary).toBeNull();
    expect(detail.body.canCopy).toBe(false);
    await request(app.getHttpServer())
      .post(`/api/workspaces/public/${slug}/copy`)
      .auth(token, { type: 'bearer' })
      .send({})
      .expect(409);
    await db.asset.update({
      where: { id: publicSourceId },
      data: { url: source.url },
    });
  });
  it('excludes non-public assets from public details and copies', async () => {
    const workspace = await db.workspace.findUniqueOrThrow({ where: { slug } });
    const hidden = await db.asset.create({
      data: {
        name: 'Hidden source',
        type: 'url',
        url: 'https://example.com/private',
        workspaceId: workspace.id,
        isPublic: false,
        extractedText: 'hidden-extracted-text',
        summaryCache: 'hidden-summary',
        processingStatus: 'ready',
      },
    });
    const detail = await request(app.getHttpServer())
      .get(`/api/workspaces/public/details/${slug}`)
      .expect(200);
    expect(detail.body.sources.some((a: any) => a.id === hidden.id)).toBe(
      false,
    );
    expect(JSON.stringify(detail.body)).not.toContain('hidden-summary');
    const copied = await request(app.getHttpServer())
      .post(`/api/workspaces/public/${slug}/copy`)
      .auth(token, { type: 'bearer' })
      .send({})
      .expect(201);
    workspaces.push(copied.body.id);
    expect(
      await db.asset.count({ where: { workspaceId: copied.body.id } }),
    ).toBe(1);
  });
  it('keeps over-token-budget public sources failed and selects only failed workspaces for retry', async () => {
    await db.asset.update({where:{id:publicSourceId},data:{summaryCacheKey:null,summaryCache:null}});
    jest
      .spyOn(app.get(AiService), 'preparePublicSummary')
      .mockRejectedValueOnce(
        new BadRequestException({
          code: 'context_too_large',
          message: 'Article exceeds token budget.',
        }),
      );
    await expect(service.prepare(slug, true)).rejects.toThrow('token budget');
    const source = await db.asset.findUniqueOrThrow({
      where: { id: publicSourceId },
    });
    expect(source.processingError).toBe('context_too_large');
    expect(source.summaryCache).toBeNull();
    const failed = await service.failedIdentifiers();
    expect(failed.some((row) => row.slug === slug)).toBe(true);
    expect(failed.some((row) => row.slug === 'introduction')).toBe(false);
  });
  it('failed preparation exposes no stale summary and disables copying', async () => {
    extract.mockRejectedValueOnce(
      new UrlImportError('access_denied', 'Publisher blocked access.'),
    );
    await expect(service.prepare(slug, true)).rejects.toThrow();
    const page = await request(app.getHttpServer())
      .get(`/api/public-catalogue/${slug}`)
      .expect(200);
    expect(page.body.status).toBe('failed');
    expect(page.body.summary).toBeNull();
    expect(page.body.canCopy).toBe(false);
  });
});
