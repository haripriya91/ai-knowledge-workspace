import { studyCacheKey } from '../src/modules/ai/cache-key';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { DemoBudgetService } from '../src/modules/ai/demo-budget.service';
import { AiService } from '../src/modules/ai/ai.service';
import { MailService } from '../src/modules/mail/mail.service';

describe('Demo registration and spending (real PostgreSQL)', () => {
  let app: INestApplication, db: PrismaService, budget: DemoBudgetService;
  const prefix = 'reg-' + randomUUID(),
    created: string[] = [],
    actors: string[] = [];
  const mail = { sendActivationEmail: jest.fn(), sendEmail: jest.fn() };
  const configKeys = [
    'DEMO_MAX_USERS',
    'REGISTRATION_ENABLED',
    'AI_USER_DAILY_LIMIT',
    'AI_MONTHLY_BUDGET_MICRO_USD',
    'AI_GENERATION_ENABLED',
  ];
  const beforeEnv = Object.fromEntries(
    configKeys.map((k) => [k, process.env[k]]),
  );
  const email = (suffix: string) => `${prefix}-${suffix}@example.test`;
  const signup = (suffix: string) =>
    request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: email(suffix),
        password: 'registration-passphrase',
        privacyAcknowledged: true,
        privacyNoticeVersion: '2026-12-11',
      });
  async function actor() {
    const id = prefix + '-' + randomUUID();
    actors.push(id);
    return id;
  }
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerStorage)
      .useValue({
        increment: async () => ({
          totalHits: 1,
          timeToExpire: 1,
          isBlocked: false,
          timeToBlockExpire: 0,
        }),
      })
      .overrideProvider(MailService)
      .useValue(mail)
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
    db = app.get(PrismaService);
    budget = app.get(DemoBudgetService);
    process.env.DEMO_MAX_USERS = '10000';
    process.env.AI_USER_DAILY_LIMIT = '3';
    process.env.AI_MONTHLY_BUDGET_MICRO_USD = '1000000';
    process.env.REGISTRATION_ENABLED = 'true';
    process.env.AI_GENERATION_ENABLED = 'true';
  });
  afterAll(async () => {
    await db.demoAiUsage.deleteMany({ where: { actorId: { in: actors } } });
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
    for (const key of configKeys) {
      if (beforeEnv[key] === undefined) delete process.env[key];
      else process.env[key] = beforeEnv[key];
    }
    await app.close();
  });
  it('registers without mail; logs in with normalised email; protects its private API', async () => {
    const response = await signup('normal').expect(201);
    expect(response.body.emailVerified).toBe(false);
    expect(response.body.password).toBeUndefined();
    const user = await db.user.findUniqueOrThrow({
      where: { email: email('normal') },
    });
    created.push(user.id);
    expect(user.isActive).toBe(true);
    expect(user.emailVerified).toBe(false);
    expect(user.privacyNoticeVersion).toBe('2026-12-11');
    expect(user.privacyAcknowledgedAt).toBeInstanceOf(Date);
    expect(await bcrypt.compare('registration-passphrase', user.password)).toBe(
      true,
    );
    expect(mail.sendActivationEmail).not.toHaveBeenCalled();
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: ' ' + email('normal').toUpperCase() + ' ',
        password: 'registration-passphrase',
        privacyAcknowledged: true,
        privacyNoticeVersion: '2026-12-11',
      })
      .expect(201);
    const payload = JSON.parse(
      Buffer.from(login.body.accessToken.split('.')[1], 'base64url').toString(),
    );
    expect(payload.exp - payload.iat).toBe(3600);
    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', 'Bearer ' + login.body.accessToken)
      .expect(200);
    expect(me.body.emailVerified).toBe(false);
    expect(me.body.password).toBeUndefined();
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await signup('normal').expect(409);
    await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({ email: email('short'), password: 'short' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({ email: email('emoji'), password: '😀'.repeat(20) })
      .expect(400);
    for (const path of ['forgot-password', 'reset-password'])
      await request(app.getHttpServer())
        .post('/api/auth/' + path)
        .send({
          email: user.email,
          token: 'legacy',
          newPassword: 'new-password-2026',
        })
        .expect(503);
    await request(app.getHttpServer())
      .get('/api/auth/activate?token=legacy')
      .expect(503);
  });
  it('requires privacy acknowledgement and the current notice version before registration', async () => {
    const before = await db.user.count();
    for (const extra of [
      {},
      { privacyAcknowledged: false, privacyNoticeVersion: '2026-12-11' },
      { privacyAcknowledged: true, privacyNoticeVersion: 'old' },
    ])
      await request(app.getHttpServer())
        .post('/api/auth/signup')
        .send({
          email: email('privacy'),
          password: 'registration-passphrase',
          ...extra,
        })
        .expect(400);
    expect(await db.user.count()).toBe(before);
    const policy = await request(app.getHttpServer())
      .get('/api/auth/registration-info')
      .expect(200);
    expect(policy.body.privacyNoticeVersion).toBe('2026-12-11');
    expect(policy.body.dailyLimit).toBe(3);
    expect(policy.body.password).toBeUndefined();
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: email('normal'), password: 'registration-passphrase' })
      .expect(201);
    const usage = await request(app.getHttpServer())
      .get('/api/ai/usage')
      .set('Authorization', 'Bearer ' + login.body.accessToken)
      .expect(200);
    expect(usage.body.remaining).toBe(3);
    await request(app.getHttpServer()).get('/api/ai/usage').expect(401);
  });
  it('does not exceed account capacity under concurrent signups', async () => {
    const count = await db.user.count();
    process.env.DEMO_MAX_USERS = String(count + 1);
    const results = await Promise.all([
      signup('capacity-a'),
      signup('capacity-b'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 503]);
    expect(await db.user.count()).toBe(count + 1);
    process.env.DEMO_MAX_USERS = '10000';
  });
  it('prevents case-variant duplicate accounts racing to register', async () => {
    const results = await Promise.all([
      signup('race'),
      request(app.getHttpServer())
        .post('/api/auth/signup')
        .send({
          email: email('race').toUpperCase(),
          password: 'registration-passphrase',
          privacyAcknowledged: true,
          privacyNoticeVersion: '2026-12-11',
        }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await db.user.count({ where: { email: email('race') } })).toBe(1);
  });
  it('reserves monthly cost atomically across independent service instances', async () => {
    const month = new Date().toISOString().slice(0, 7);
    const used = await db.demoAiUsage.aggregate({
      where: { month },
      _sum: { reservedMicroUsd: true },
    });
    process.env.AI_MONTHLY_BUDGET_MICRO_USD = String(
      (used._sum.reservedMicroUsd || 0) + 19024,
    );
    const a = await actor(),
      b = await actor();
    const results = await Promise.allSettled([
      budget.reserve(a, 500, 2000),
      new DemoBudgetService(db).reserve(b, 500, 2000),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(
      await db.demoAiUsage.count({ where: { actorId: { in: [a, b] } } }),
    ).toBe(1);
    const winner = (
      results.find(
        (r) => r.status === 'fulfilled',
      ) as PromiseFulfilledResult<any>
    ).value;
    await budget.finish(winner.id, 'complete');
    process.env.AI_MONTHLY_BUDGET_MICRO_USD = '1000000';
  });
  it('preserves failed-call charges, enforces daily quota and resumes the next UTC day', async () => {
    const id = await actor();
    for (let i = 0; i < 3; i++) {
      const reservation = await budget.reserve(id, 100, 10);
      await budget.finish(reservation.id, 'failed');
    }
    await expect(budget.reserve(id, 100, 10)).rejects.toThrow('daily');
    const cost = await db.demoAiUsage.aggregate({
      where: { actorId: id },
      _sum: { reservedMicroUsd: true },
    });
    expect(cost._sum.reservedMicroUsd).toBe(27222);
    await db.demoAiUsage.updateMany({
      where: { actorId: id },
      data: { day: '2000-01-01' },
    });
    const next = await budget.reserve(id, 100, 10);
    await budget.finish(next.id, 'complete', {
      input_tokens: 100,
      output_tokens: 5,
    });
  });
  it('enforces user concurrency and releases the slot after completion', async () => {
    const id = await actor();
    const results = await Promise.allSettled([
      budget.reserve(id, 100, 10),
      budget.reserve(id, 100, 10),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const reservation = (
      results.find(
        (r) => r.status === 'fulfilled',
      ) as PromiseFulfilledResult<any>
    ).value;
    await budget.finish(reservation.id, 'complete');
    const next = await budget.reserve(id, 100, 10);
    await budget.finish(next.id, 'complete');
  });
  it('bounds global concurrency across four independent actors', async () => {
    const ids = await Promise.all([actor(), actor(), actor(), actor()]);
    const results = await Promise.allSettled(
      ids.map((id) => new DemoBudgetService(db).reserve(id, 100, 10)),
    );
    const accepted = results.filter(
      (r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled',
    );
    expect(accepted).toHaveLength(3);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    for (const result of accepted)
      await budget.finish(result.value.id, 'complete');
  });
  it('returns friendly limits over both JSON and SSE without generating', async () => {
    const user = await db.user.findUniqueOrThrow({
      where: { email: email('normal') },
    });
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: user.email,
        password: 'registration-passphrase',
        privacyAcknowledged: true,
        privacyNoticeVersion: '2026-12-11',
      })
      .expect(201);
    const auth = { Authorization: 'Bearer ' + login.body.accessToken };
    const workspace = await db.workspace.create({
      data: {
        name: 'budget endpoint test',
        workspaceUsers: { create: { userId: user.id, role: 'OWNER' } },
      },
    });
    const asset = await db.asset.create({
      data: {
        name: 'test',
        type: 'text',
        workspaceId: workspace.id,
        userId: user.id,
        extractedText: 'A source about learning.',
      },
    });
    const messages = {
      countTokens: jest.fn().mockResolvedValue({ input_tokens: 100 }),
      stream: jest.fn(),
      create: jest.fn(),
    };
    const provider = jest
      .spyOn(app.get(AiService) as any, 'client')
      .mockReturnValue({ messages });
    process.env.AI_MONTHLY_BUDGET_MICRO_USD = '0';
    const body = {
      action: 'summary',
      workspaceId: workspace.id,
      assetId: asset.id,
    };
    try {
      const json = await request(app.getHttpServer())
        .post('/api/ai/process')
        .set(auth)
        .send(body)
        .expect(429);
      expect(json.body.code).toBe('ai_limit_reached');
      const sse = await request(app.getHttpServer())
        .post('/api/ai/stream')
        .set(auth)
        .send(body)
        .expect(200);
      expect(sse.text).toContain('event: error');
      expect(sse.text).toContain('usage limit');
      expect(sse.text).not.toContain('event: done');
      await expect(
        app.get(AiService).preparePublicSummary('Public source text'),
      ).rejects.toThrow('usage limit');
      expect(messages.stream).not.toHaveBeenCalled();
      expect(messages.create).not.toHaveBeenCalled();
    } finally {
      process.env.AI_MONTHLY_BUDGET_MICRO_USD = '1000000';
      provider.mockRestore();
      await db.asset.delete({ where: { id: asset.id } });
      await db.workspaceUser.deleteMany({
        where: { workspaceId: workspace.id },
      });
      await db.workspace.delete({ where: { id: workspace.id } });
    }
  });
  it('prevents generation after global shutdown while preserving cached results', async () => {
    const user = await db.user.findUniqueOrThrow({
      where: { email: email('normal') },
    });
    const workspace = await db.workspace.create({
      data: {
        name: 'cache safety',
        workspaceUsers: { create: { userId: user.id, role: 'OWNER' } },
      },
    });
    const content = 'Safe source text.';
    const asset = await db.asset.create({
      data: {
        name: 'source',
        type: 'text',
        workspaceId: workspace.id,
        userId: user.id,
        extractedText: content,
        summaryCache: 'Saved result',
        summaryCacheKey: studyCacheKey('summary', content, 'claude-haiku-4-5'),
      },
    });
    const ai = app.get(AiService);
    const provider = jest.spyOn(ai as any, 'client').mockImplementation(() => {
      throw new Error('provider must not be used');
    });
    process.env.AI_GENERATION_ENABLED = 'false';
    try {
      const result = await ai.processAiRequest(user.id, {
        action: 'summary',
        workspaceId: workspace.id,
        assetId: asset.id,
      });
      expect(result.data).toBe('Saved result');
      expect(provider).not.toHaveBeenCalled();
      await expect(budget.reserve(user.id, 100, 10)).rejects.toThrow('paused');
    } finally {
      process.env.AI_GENERATION_ENABLED = 'true';
      provider.mockRestore();
      await db.asset.delete({ where: { id: asset.id } });
      await db.workspaceUser.deleteMany({
        where: { workspaceId: workspace.id },
      });
      await db.workspace.delete({ where: { id: workspace.id } });
    }
  });
}, 30000);

describe('Authentication endpoint throttling (real guard)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  it('rejects repeated invalid signup requests without inserting accounts', async () => {
    for (let i = 0; i < 3; i++)
      await request(app.getHttpServer())
        .post('/api/auth/signup')
        .send({ email: 'invalid', password: 'short' })
        .expect(400);
    const response = await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({ email: 'invalid', password: 'short' })
      .expect(429);
    expect(response.body.message).toContain('Too many requests');
  });
});
