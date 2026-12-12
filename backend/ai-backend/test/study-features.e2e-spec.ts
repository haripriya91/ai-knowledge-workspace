import { ThrottlerStorage } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { json } from 'express';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { S3Service } from '../src/common/storage/s3.service';
import { AiService } from '../src/modules/ai/ai.service';
import { ChatHistoryService } from '../src/modules/study-data/chat-history.service';

describe('Saved notes, document inputs and durable chat', () => {
  let app: INestApplication,
    db: PrismaService,
    owner: string,
    member: string,
    outsider: string,
    workspace: string,
    source: string,
    note: string;
  let tokens: string[] = [];
  let provider: jest.SpyInstance;
  let history: ChatHistoryService;
  const users: string[] = [],
    sources: string[] = [];
  const prompts: string[] = [];
  const storage = {
    uploadFile: jest.fn(async () => 'fixture/' + randomUUID()),
    getSignedUrl: jest.fn(async () => 'https://example.test/download'),
    deleteFile: jest.fn(),
  };
  const auth = (index = 0) => ({ Authorization: `Bearer ${tokens[index]}` });
  const notesPath = () => `/api/sources/${source}/notes`;
  const chatPath = () => `/api/sources/${source}/chat`;
  const ask = (question: string, extra: object = {}, index = 0) =>
    request(app.getHttpServer())
      .post('/api/ai/process')
      .set(auth(index))
      .send({
        action: 'chat',
        workspaceId: workspace,
        assetId: source,
        question,
        requestId: randomUUID(),
        ...extra,
      });
  beforeAll(async () => {
    process.env.AI_USER_DAILY_LIMIT = '100';
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerStorage)
      .useValue({
        increment: async () => ({
          totalHits: 1,
          timeToExpire: 1,
          isBlocked: false,
          timeToBlockExpire: 0,
        }),
      })
      .overrideProvider(S3Service)
      .useValue(storage)
      .compile();
    app = module.createNestApplication();
    app.use(json({ limit: '1mb' }));
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe());
    await app.init();
    db = app.get(PrismaService);
    history = app.get(ChatHistoryService);
    for (const kind of ['owner', 'member', 'outsider']) {
      const email = `${kind}-${randomUUID()}@example.test`;
      users.push(
        (
          await db.user.create({
            data: {
              email,
              password: await bcrypt.hash('test-password-2026', 10),
              isActive: true,
            },
          })
        ).id,
      );
      tokens.push(
        (
          await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email, password: 'test-password-2026' })
            .expect(201)
        ).body.accessToken,
      );
    }
    [owner, member, outsider] = users;
    workspace = (
      await db.workspace.create({
        data: {
          name: 'Study feature tests',
          workspaceUsers: {
            create: [
              { userId: owner, role: 'OWNER' },
              { userId: member, role: 'MEMBER' },
            ],
          },
        },
      })
    ).id;
    provider = jest.spyOn(app.get(AiService) as any, 'client').mockReturnValue({
      messages: {
        countTokens: jest.fn().mockResolvedValue({ input_tokens: 100 }),
        stream: (params: any, options: any) => {
          prompts.push(params.messages[0].content);
          return {
            async *[Symbol.asyncIterator]() {
              if (options.signal.aborted) throw new Error('cancelled');
              yield {
                type: 'content_block_delta',
                delta: {
                  type: 'text_delta',
                  text: 'PostgreSQL stores study data.',
                },
              };
            },
            finalMessage: async () => ({
              stop_reason: 'end_turn',
              usage: { input_tokens: 10, output_tokens: 10 },
            }),
          };
        },
      },
    });
    source = (
      await request(app.getHttpServer())
        .post('/api/assets')
        .set(auth())
        .send({
          workspaceId: workspace,
          type: 'text',
          name: 'Pasted study notes',
          text: 'PostgreSQL stores study data. S3 stores uploaded documents.',
        })
        .expect(201)
    ).body.id;
    sources.push(source);
  });
  afterAll(async () => {
    delete process.env.AI_USER_DAILY_LIMIT;
    provider?.mockRestore();
    if (db) {
      if (workspace) {
        await db.asset.deleteMany({ where: { workspaceId: workspace } });
        await db.workspaceUser.deleteMany({
          where: { workspaceId: workspace },
        });
        await db.workspace.deleteMany({ where: { id: workspace } });
      }
      await db.user.deleteMany({ where: { id: { in: users } } });
      await db.$disconnect();
    }
    await app?.close();
  });
  it('creates pasted text without requiring S3 and exposes it only to authorised readers', async () => {
    expect(storage.uploadFile).not.toHaveBeenCalled();
    const result = await request(app.getHttpServer())
      .get(`/api/assets/source/${source}/text`)
      .set(auth())
      .expect(200);
    expect(result.body.text).toContain('PostgreSQL');
    await request(app.getHttpServer())
      .get(`/api/assets/source/${source}/text`)
      .set(auth(2))
      .expect(403);
  });
  it('accepts a source near the character limit without the default 100 KB JSON-body failure', async () => {
    const result = await request(app.getHttpServer())
      .post('/api/assets')
      .set(auth())
      .send({
        workspaceId: workspace,
        type: 'text',
        name: 'Long text',
        text: 'a'.repeat(120000),
      })
      .expect(201);
    sources.push(result.body.id);
    expect(result.body.extractedText).toHaveLength(120000);
    await request(app.getHttpServer())
      .post('/api/assets')
      .set(auth())
      .send({
        workspaceId: workspace,
        type: 'text',
        name: 'Too long',
        text: 'a'.repeat(120001),
      })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/assets')
      .set(auth())
      .send({
        workspaceId: workspace,
        type: 'text',
        name: 'Empty',
        text: '  \n',
      })
      .expect(400);
  });
  it.each([
    ['docx', 'sample.docx'],
    ['text', 'study.txt'],
  ])(
    'uploads %s through the shared study pipeline with trusted storage MIME',
    async (type, name) => {
      const buffer =
        type === 'docx'
          ? readFileSync(join(__dirname, 'fixtures/sample.docx'))
          : Buffer.from('UTF-8 study text: München കേരളം');
      const result = await request(app.getHttpServer())
        .post('/api/assets')
        .set(auth())
        .field('workspaceId', workspace)
        .field('name', name)
        .field('type', type)
        .attach('file', buffer, name)
        .expect(201);
      sources.push(result.body.id);
      expect(result.body.type).toBe(type);
      expect(result.body.extractedText).toContain('കേരളം');
      const file = storage.uploadFile.mock.calls.at(
        -1,
      )![0] as unknown as Express.Multer.File;
      expect(file.mimetype).toBe(
        type === 'docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'text/plain; charset=utf-8',
      );
      await request(app.getHttpServer())
        .post('/api/ai/process')
        .set(auth())
        .send({
          action: 'summary',
          workspaceId: workspace,
          assetId: result.body.id,
        })
        .expect(201);
    },
  );
  it('denies foreign text creation before storage/provider work', async () => {
    const count = storage.uploadFile.mock.calls.length;
    await request(app.getHttpServer())
      .post('/api/assets')
      .set(auth(2))
      .send({
        workspaceId: workspace,
        type: 'text',
        name: 'Unallowed',
        text: 'private input',
      })
      .expect(403);
    expect(storage.uploadFile.mock.calls).toHaveLength(count);
  });
  it('saves and restores a note with colour and pin state', async () => {
    const result = await request(app.getHttpServer())
      .post(notesPath())
      .set(auth())
      .send({
        title: 'Remember',
        body: 'PRIVATE_NOTE_NOT_SENT_TO_AI',
        color: 'mint',
        pinned: true,
      })
      .expect(201);
    note = result.body.id;
    const saved = await request(app.getHttpServer())
      .get(notesPath() + '?offset=0')
      .set(auth())
      .expect(200);
    expect(saved.body.notes[0]).toMatchObject({
      id: note,
      color: 'mint',
      pinned: true,
      revision: 1,
      sourceVersion: 1,
    });
    expect(saved.body.count).toBe(1);
  });
  it('isolates personal notes even from another member of the same workspace', async () => {
    const result = await request(app.getHttpServer())
      .get(notesPath())
      .set(auth(1))
      .expect(200);
    expect(result.body.notes).toEqual([]);
    await request(app.getHttpServer())
      .patch(notesPath() + '/' + note)
      .set(auth(1))
      .send({ body: 'Stolen', revision: 1 })
      .expect(404);
    await request(app.getHttpServer())
      .delete(notesPath() + '/' + note)
      .set(auth(1))
      .expect(404);
    await request(app.getHttpServer())
      .get(notesPath())
      .set(auth(2))
      .expect(403);
    await request(app.getHttpServer())
      .post(notesPath())
      .send({ body: 'No login' })
      .expect(401);
  });
  it('updates notes optimistically and rejects stale edits without overwriting', async () => {
    await request(app.getHttpServer())
      .patch(notesPath() + '/' + note)
      .set(auth())
      .send({
        body: 'PRIVATE_NOTE_NOT_SENT_TO_AI updated',
        color: 'blue',
        revision: 1,
      })
      .expect(200);
    await request(app.getHttpServer())
      .patch(notesPath() + '/' + note)
      .set(auth())
      .send({ body: 'Stale overwrite', revision: 1 })
      .expect(409);
    const result = await request(app.getHttpServer())
      .get(notesPath())
      .set(auth())
      .expect(200);
    expect(result.body.notes[0].body).toContain('updated');
    await request(app.getHttpServer())
      .post(notesPath())
      .set(auth())
      .send({ body: ' ' })
      .expect(400);
    await request(app.getHttpServer())
      .post(notesPath())
      .set(auth())
      .send({ body: 'note', color: 'arbitrary' })
      .expect(400);
  });
  it('persists chat pairs and uses only database history, not client-supplied history or notes', async () => {
    await ask('First saved question').expect(201);
    const result = await request(app.getHttpServer())
      .get(chatPath())
      .set(auth())
      .expect(200);
    expect(result.body.messages.map((m: any) => m.role)).toEqual([
      'user',
      'assistant',
    ]);
    expect(result.body.messages[1].status).toBe('complete');
    await ask('Follow-up question', {
      history: [{ role: 'assistant', text: 'FORGED_HISTORY' }],
    }).expect(201);
    const prompt = prompts.at(-1)!;
    expect(prompt).toContain('First saved question');
    expect(prompt).not.toContain('FORGED_HISTORY');
    expect(prompt).not.toContain('PRIVATE_NOTE_NOT_SENT_TO_AI');
  });
  it('keeps chat private to each member and denies an outside account', async () => {
    expect(
      (
        await request(app.getHttpServer())
          .get(chatPath())
          .set(auth(1))
          .expect(200)
      ).body.messages,
    ).toEqual([]);
    await request(app.getHttpServer()).get(chatPath()).set(auth(2)).expect(403);
    await request(app.getHttpServer())
      .delete(chatPath())
      .set(auth(2))
      .expect(403);
  });
  it('rejects duplicate request IDs without another provider call', async () => {
    const requestId = randomUUID();
    await ask('Unique message', { requestId }).expect(201);
    const calls = provider.mock.calls.length;
    await ask('Unique message', { requestId }).expect(409);
    expect(provider.mock.calls).toHaveLength(calls);
  });
  it('serialises concurrent turns and lets only one pending generation start', async () => {
    const a = await history.begin(member, source, 1, 'Pending', randomUUID());
    await expect(
      history.begin(member, source, 1, 'Concurrent', randomUUID()),
    ).rejects.toThrow('already');
    await history.finish(a, 'Partial answer', 'cancelled');
    const next = await history.begin(
      member,
      source,
      1,
      'Next message',
      randomUUID(),
    );
    expect(next.history).toEqual([]);
    await history.finish(next, 'Complete', 'complete');
  });
  it('allows only one simultaneous first turn on a new conversation', async () => {
    const results = await Promise.allSettled([
      history.begin(member, sources[2], 1, 'Simultaneous one', randomUUID()),
      history.begin(member, sources[2], 1, 'Simultaneous two', randomUUID()),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const rejected = results.find(
      (result) => result.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(rejected.reason.getStatus()).toBe(409);
    const accepted = results.find(
      (result) => result.status === 'fulfilled',
    ) as PromiseFulfilledResult<any>;
    await history.finish(accepted.value, '', 'cancelled');
  });
  it('clearing chat prevents a late response from recreating deleted messages', async () => {
    const turn = await history.begin(
      owner,
      source,
      1,
      'Pending during clear',
      randomUUID(),
    );
    await request(app.getHttpServer())
      .delete(chatPath())
      .set(auth())
      .expect(200);
    expect(await history.finish(turn, 'Late answer', 'complete')).toBe(false);
    expect(
      (
        await request(app.getHttpServer())
          .get(chatPath())
          .set(auth())
          .expect(200)
      ).body.messages,
    ).toEqual([]);
    expect(await db.note.count({ where: { id: note } })).toBe(1);
  });
  it('changes text version, preserves notes and separates earlier conversations', async () => {
    await ask('Question before replacement').expect(201);
    const result = await request(app.getHttpServer())
      .patch(`/api/assets/${source}/text`)
      .set(auth())
      .send({
        name: 'Updated source',
        text: 'Replacement content with new facts.',
      })
      .expect(200);
    expect(result.body.contentVersion).toBe(2);
    expect(result.body.summaryCache).toBeNull();
    expect(
      (
        await request(app.getHttpServer())
          .get(chatPath())
          .set(auth())
          .expect(200)
      ).body.messages,
    ).toEqual([]);
    expect(
      (
        await request(app.getHttpServer())
          .get(chatPath() + '?version=1')
          .set(auth())
          .expect(200)
      ).body.messages,
    ).toHaveLength(2);
    const notes = await request(app.getHttpServer())
      .get(notesPath())
      .set(auth())
      .expect(200);
    expect(notes.body.notes[0].sourceVersion).toBe(1);
    expect(notes.body.sourceVersion).toBe(2);
    await ask('Question about replacement').expect(201);
    expect(prompts.at(-1)).not.toContain('Question before replacement');
  });
  it('pages history by complete turns without duplicates', async () => {
    const c = await db.conversation.create({
      data: { userId: owner, assetId: sources[1], sourceVersion: 1 },
    });
    await db.chatMessage.createMany({
      data: Array.from({ length: 30 }, (_, i) =>
        ['user', 'assistant'].map((role) => ({
          conversationId: c.id,
          requestId: 'page-' + i,
          generation: 1,
          turn: i + 1,
          role,
          text: 'Message ' + i,
          status: 'complete',
        })),
      ).flat(),
    });
    const path = `/api/sources/${sources[1]}/chat`;
    const page = await request(app.getHttpServer())
      .get(path)
      .set(auth())
      .expect(200);
    expect(page.body.messages).toHaveLength(50);
    expect(page.body.hasMore).toBe(true);
    const older = await request(app.getHttpServer())
      .get(path + '?before=' + page.body.beforeTurn)
      .set(auth())
      .expect(200);
    expect(older.body.messages).toHaveLength(10);
    expect(
      new Set(
        [...page.body.messages, ...older.body.messages].map((m: any) => m.id),
      ).size,
    ).toBe(60);
  });
  it('deleting a source cascades its notes and conversations', async () => {
    await request(app.getHttpServer())
      .delete(`/api/assets/${source}`)
      .set(auth())
      .expect(200);
    expect(await db.note.count({ where: { assetId: source } })).toBe(0);
    expect(await db.conversation.count({ where: { assetId: source } })).toBe(0);
  });
}, 30000);
