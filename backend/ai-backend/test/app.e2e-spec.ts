import { studyCacheKey } from '../src/modules/ai/cache-key';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { S3Service } from '../src/common/storage/s3.service';
import { PdfExtractorService } from '../src/modules/ai/pdf-extractor.service';

describe('Local PDF workflow (real PostgreSQL; simulated storage/extraction)', () => {
  let app: INestApplication,
    db: PrismaService,
    userId: string,
    token: string,
    workspaceId: string;
  const email = `workflow-${randomUUID()}@example.test`;
  const password = 'local-workflow-password';
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(S3Service)
      .useValue({
        uploadFile: jest.fn().mockResolvedValue('test/document.pdf'),
        getSignedUrl: jest
          .fn()
          .mockResolvedValue('https://example.test/document.pdf'),
        deleteFile: jest.fn(),
      })
      .overrideProvider(PdfExtractorService)
      .useValue({
        extractBuffer: jest
          .fn()
          .mockResolvedValue(
            'A sufficiently long simulated PDF document for the local workflow test.',
          ),
      })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe());
    await app.init();
    db = app.get(PrismaService);
    userId = (
      await db.user.create({
        data: {
          email,
          password: await bcrypt.hash(password, 10),
          isActive: true,
        },
      })
    ).id;
  });
  afterAll(async () => {
    if (db && userId) {
      if (workspaceId)
        await db.$transaction([
          db.asset.deleteMany({ where: { workspaceId } }),
          db.workspaceUser.deleteMany({ where: { workspaceId } }),
          db.workspace.deleteMany({ where: { id: workspaceId } }),
        ]);
      await db.user.delete({ where: { id: userId } });
      await db.$disconnect();
    }
    await app?.close();
  });
  it('logs in, creates/renames a workspace, uploads/selects a PDF, streams a cached summary, and deletes the workspace', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(201);
    token = login.body.accessToken;
    const auth = { Authorization: `Bearer ${token}` };
    const workspace = await request(app.getHttpServer())
      .post('/api/workspaces')
      .set(auth)
      .send({ name: 'Workflow test' })
      .expect(201);
    workspaceId = workspace.body.id;
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${workspaceId}`)
      .set(auth)
      .send({ name: 'Renamed workflow' })
      .expect(200);
    const upload = await request(app.getHttpServer())
      .post('/api/assets')
      .set(auth)
      .field('workspaceId', workspaceId)
      .field('name', 'Document')
      .field('type', 'pdf')
      .attach(
        'file',
        Buffer.from('%PDF-1.7 fake content for simulated extractor'),
        'document.pdf',
      )
      .expect(201);
    const assets = await request(app.getHttpServer())
      .get(`/api/assets/${workspaceId}`)
      .set(auth)
      .expect(200);
    expect(assets.body[0].id).toBe(upload.body.id);
    await db.asset.update({
      where: { id: upload.body.id },
      data: {
        summaryCache: 'Cached document summary.',
        summaryCacheKey: studyCacheKey(
          'summary',
          upload.body.extractedText,
          process.env.CLAUDE_MODEL || 'claude-haiku-4-5',
        ),
      },
    });
    const stream = await request(app.getHttpServer())
      .post('/api/ai/stream')
      .set(auth)
      .send({ action: 'summary', workspaceId, assetId: upload.body.id })
      .expect(200);
    expect(stream.text).toContain('Cached document summary.');
    expect(stream.text).toContain('event: done');
    await request(app.getHttpServer())
      .delete(`/api/workspaces/${workspaceId}`)
      .set(auth)
      .expect(200);
    expect(await db.asset.count({ where: { workspaceId } })).toBe(0);
    workspaceId = '';
  });
}, 30000);
