import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { S3Service } from '../src/common/storage/s3.service';
import { PdfExtractorService } from '../src/modules/ai/pdf-extractor.service';
import { AiService } from '../src/modules/ai/ai.service';
import { studyCacheKey } from '../src/modules/ai/cache-key';

// Real database, JWT login, HTTP routing, permission checks and Prisma selects.
// Storage/PDF/provider boundaries are observed so denied requests cannot spend tokens or touch files.
describe('Cross-account access control', () => {
  let app: INestApplication, db: PrismaService;
  let ownerId: string, otherId: string, ownerToken: string, otherToken: string;
  let privateId: string, publicId: string, viewerId: string, assetId: string;
  let provider: jest.SpyInstance;
  const users: string[] = [],
    workspaces: string[] = [];
  const marker = 'PRIVATE_SOURCE_SENTINEL';
  const password = 'isolated-test-password';
  const storage = {
    uploadFile: jest.fn().mockResolvedValue('test/new.pdf'),
    getSignedUrl: jest
      .fn()
      .mockResolvedValue('https://example.test/temporary-file'),
    deleteFile: jest.fn(),
  };
  const pdf = {
    extractBuffer: jest.fn().mockResolvedValue('New extracted PDF text.'),
    extract: jest.fn(),
  };
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const payload = (action = 'summary') => ({
    action,
    workspaceId: privateId,
    assetId,
    question: 'Explain this source.',
  });
  const upload = (token: string, workspaceId: string) =>
    request(app.getHttpServer())
      .post('/api/assets')
      .set(auth(token))
      .field('workspaceId', workspaceId)
      .field('name', 'Forbidden upload')
      .field('type', 'pdf')
      .attach('file', Buffer.from('%PDF-1.7 source'), 'source.pdf');

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(S3Service)
      .useValue(storage)
      .overrideProvider(PdfExtractorService)
      .useValue(pdf)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe());
    await app.init();
    db = app.get(PrismaService);
    provider = jest
      .spyOn(app.get(AiService) as any, 'client')
      .mockImplementation(() => {
        throw new Error('Provider must not be used by these tests');
      });
    const emails = [
      `owner-${randomUUID()}@example.test`,
      `other-${randomUUID()}@example.test`,
    ];
    for (const email of emails) {
      const user = await db.user.create({
        data: {
          email,
          password: await bcrypt.hash(password, 10),
          isActive: true,
        },
      });
      users.push(user.id);
    }
    [ownerId, otherId] = users;
    for (const [name, isPublic] of [
      ['Private source', false],
      ['Public listing', true],
      ['Viewer workspace', false],
    ] as const) {
      const workspace = await db.workspace.create({
        data: {
          name,
          isPublic,
          workspaceUsers: { create: { userId: ownerId, role: 'OWNER' } },
        },
      });
      workspaces.push(workspace.id);
    }
    [privateId, publicId, viewerId] = workspaces;
    // Legacy public membership must not grant editing/study access.
    await db.workspaceUser.createMany({
      data: [
        { userId: otherId, workspaceId: publicId, role: 'MEMBER' },
        { userId: otherId, workspaceId: viewerId, role: 'VIEWER' },
      ],
    });
    const model = process.env.CLAUDE_MODEL || 'claude-haiku-4-5';
    for (const workspaceId of workspaces) {
      const asset = await db.asset.create({
        data: {
          name: 'Source.pdf',
          type: 'pdf',
          workspaceId,
          userId: ownerId,
          // Deliberately stale visibility on a private asset must not leak via public routes.
          isPublic: true,
          filePath: 'private-storage-key',
          extractedText: marker,
          summaryCache: marker + ' summary',
          summaryCacheKey: studyCacheKey('summary', marker, model),
          flashcardCache: Array.from({ length: 10 }, (_, i) => ({
            question: 'Question ' + i,
            answer: 'Answer',
          })),
          flashcardCacheKey: studyCacheKey('flashcards', marker, model),
          quizCache: Array.from({ length: 10 }, (_, i) => ({
            question: 'Question ' + i,
            options: { A: 'Correct', B: 'Wrong', C: 'Wrong', D: 'Wrong' },
            answer: 'A',
            explanation: 'A is correct',
            hint: 'Think A',
          })),
          quizCacheKey: studyCacheKey('quiz', marker, model),
        },
      });
      if (workspaceId === privateId) assetId = asset.id;
    }
    const tokens = [];
    for (const email of emails) {
      const result = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(201);
      tokens.push(result.body.accessToken);
    }
    [ownerToken, otherToken] = tokens;
  });

  afterAll(async () => {
    provider?.mockRestore();
    if (db) {
      await db.asset.deleteMany({ where: { workspaceId: { in: workspaces } } });
      await db.workspaceUser.deleteMany({
        where: { workspaceId: { in: workspaces } },
      });
      await db.workspace.deleteMany({ where: { id: { in: workspaces } } });
      await db.user.deleteMany({ where: { id: { in: users } } });
    }
    await app?.close();
  });

  it('allows the owner to read private workspace metadata without shipping extracted text', async () => {
    const result = await request(app.getHttpServer())
      .get(`/api/workspaces/${privateId}`)
      .set(auth(ownerToken))
      .expect(200);
    expect(result.body.workspaceUsers).toEqual([
      { userId: ownerId, role: 'OWNER' },
    ]);
    expect(JSON.stringify(result.body)).not.toContain(marker);
  });

  it.each(['workspaces', 'assets'])(
    'denies another account access through %s',
    async (route) => {
      await request(app.getHttpServer())
        .get(`/api/${route}/${privateId}`)
        .set(auth(otherToken))
        .expect(403);
      await request(app.getHttpServer())
        .get(`/api/${route}/${privateId}`)
        .expect(401);
    },
  );

  it.each(['summary', 'flashcards', 'quiz', 'qna', 'chat'])(
    'blocks another account from the %s action, including cached outputs',
    async (action) => {
      const result = await request(app.getHttpServer())
        .post('/api/ai/process')
        .set(auth(otherToken))
        .send(payload(action))
        .expect(403);
      expect(JSON.stringify(result.body)).not.toContain(marker);
      expect(provider).not.toHaveBeenCalled();
    },
  );

  it.each(['summary', 'chat'])(
    'rejects unauthorised %s streaming before SSE headers',
    async (action) => {
      const result = await request(app.getHttpServer())
        .post('/api/ai/stream')
        .set(auth(otherToken))
        .send(payload(action))
        .expect(403);
      expect(result.headers['content-type']).toContain('application/json');
      expect(result.text).not.toContain(marker);
      expect(provider).not.toHaveBeenCalled();
    },
  );

  it.each(['process', 'stream'])(
    'requires authentication for AI %s',
    async (route) => {
      await request(app.getHttpServer())
        .post(`/api/ai/${route}`)
        .send(payload())
        .expect(401);
    },
  );

  it.each(['summary', 'flashcards', 'quiz'])(
    'still returns the owner’s cached %s without provider access',
    async (action) => {
      const result = await request(app.getHttpServer())
        .post('/api/ai/process')
        .set(auth(ownerToken))
        .send(payload(action))
        .expect(201);
      expect(result.body.meta.source).toBe('cache');
      expect(provider).not.toHaveBeenCalled();
    },
  );

  it('does not trust a forged caller identity in the request body', async () => {
    await request(app.getHttpServer())
      .post('/api/ai/process')
      .set(auth(otherToken))
      .send({ ...payload(), userId: ownerId })
      .expect(403);
  });

  it.each(['private', 'public'])(
    'does not let callers join the %s workspace by ID',
    async (kind) => {
      const count = await db.workspaceUser.count();
      await request(app.getHttpServer())
        .post(
          `/api/workspaces/${kind === 'private' ? privateId : publicId}/join`,
        )
        .set(auth(otherToken))
        .expect(403);
      expect(await db.workspaceUser.count()).toBe(count);
    },
  );

  it('rejects public creation both anonymously and for ordinary accounts', async () => {
    await request(app.getHttpServer())
      .post('/api/workspaces/publicWorkspaces')
      .send({ name: 'Unapproved public' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/workspaces/publicWorkspaces')
      .set(auth(otherToken))
      .send({ name: 'Unapproved public' })
      .expect(403);
    expect(
      await db.workspace.count({ where: { name: 'Unapproved public' } }),
    ).toBe(0);
  });

  it('denies uploads into another account’s workspace and into public workspaces', async () => {
    storage.uploadFile.mockClear();
    pdf.extractBuffer.mockClear();
    await upload(otherToken, privateId).expect(403);
    await upload(otherToken, publicId).expect(403);
    await upload(ownerToken, publicId).expect(403);
    expect(storage.uploadFile).not.toHaveBeenCalled();
    expect(pdf.extractBuffer).not.toHaveBeenCalled();
  });

  it('denies replacing or deleting another account’s source without touching storage', async () => {
    storage.deleteFile.mockClear();
    storage.uploadFile.mockClear();
    await request(app.getHttpServer())
      .delete(`/api/assets/${assetId}`)
      .set(auth(otherToken))
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/assets/${assetId}/file`)
      .set(auth(otherToken))
      .attach('file', Buffer.from('%PDF-1.7 source'), 'new.pdf')
      .expect(403);
    expect(storage.deleteFile).not.toHaveBeenCalled();
    expect(storage.uploadFile).not.toHaveBeenCalled();
    expect(
      await db.asset.findUnique({ where: { id: assetId } }),
    ).not.toBeNull();
  });

  it('denies renaming and deleting another account’s private workspace', async () => {
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${privateId}`)
      .set(auth(otherToken))
      .send({ name: 'Stolen' })
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/api/workspaces/${privateId}`)
      .set(auth(otherToken))
      .expect(403);
  });

  it.each(['listing', 'details', 'sources'])(
    'keeps public %s responses on an explicit metadata allowlist',
    async (kind) => {
      const path =
        kind === 'listing'
          ? '/api/workspaces/publicWorkspaces'
          : kind === 'details'
            ? `/api/workspaces/${publicId}`
            : `/api/assets/publicAssets/${publicId}`;
      const result = await request(app.getHttpServer()).get(path).expect(200);
      const body = JSON.stringify(result.body);
      for (const forbidden of [
        marker,
        'private-storage-key',
        'extractedText',
        'summaryCache',
        'flashcardCache',
        'quizCache',
        'fileUrl',
        'userId',
        'workspaceUsers',
      ])
        expect(body).not.toContain(forbidden);
      const publicAssets =
        kind === 'sources'
          ? result.body
          : kind === 'details'
            ? result.body.assets
            : result.body.find((w: any) => w.id === publicId).assets;
      expect(publicAssets).toHaveLength(1);
      expect(Object.keys(publicAssets[0]).sort()).toEqual([
        'id',
        'isPublic',
        'name',
        'type',
        'url',
        'workspaceId',
      ]);
    },
  );

  it('does not expose a private source through its stale public visibility flag', async () => {
    const result = await request(app.getHttpServer())
      .get(`/api/assets/publicAssets/${privateId}`)
      .expect(200);
    expect(result.body).toEqual([]);
  });

  it('denies public study actions even for a legacy member', async () => {
    const asset = await db.asset.findFirstOrThrow({
      where: { workspaceId: publicId },
    });
    await request(app.getHttpServer())
      .post('/api/ai/process')
      .set(auth(otherToken))
      .send({ ...payload(), workspaceId: publicId, assetId: asset.id })
      .expect(403);
  });

  it('allows a viewer to read metadata but not upload or generate', async () => {
    const result = await request(app.getHttpServer())
      .get(`/api/assets/${viewerId}`)
      .set(auth(otherToken))
      .expect(200);
    expect(result.body).toHaveLength(1);
    expect(result.body[0].fileUrl).toContain('https://example.test');
    expect(result.body[0].extractedText).toBeUndefined();
    const asset = await db.asset.findFirstOrThrow({
      where: { workspaceId: viewerId },
    });
    await upload(otherToken, viewerId).expect(403);
    await request(app.getHttpServer())
      .post('/api/ai/process')
      .set(auth(otherToken))
      .send({ ...payload(), workspaceId: viewerId, assetId: asset.id })
      .expect(403);
  });

  it('rejects tokens signed with the previous hard-coded fallback', async () => {
    const forged = new JwtService().sign(
      { sub: ownerId },
      { secret: 'super-secret' },
    );
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set(auth(forged))
      .expect(401);
  });

  it('rejects a validly signed token for a deactivated account', async () => {
    await db.user.update({ where: { id: otherId }, data: { isActive: false } });
    try {
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set(auth(otherToken))
        .expect(401);
    } finally {
      await db.user.update({
        where: { id: otherId },
        data: { isActive: true },
      });
    }
  });
}, 30000);
