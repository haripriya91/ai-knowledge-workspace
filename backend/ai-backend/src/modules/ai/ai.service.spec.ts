import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
import { AiService } from './ai.service';
import { parseGeneratedArray } from './structured-results';
import { studyCacheKey } from './cache-key';
const cards = Array.from({ length: 10 }, (_, index) => ({
  question: `Question ${index}`,
  answer: 'Answer',
}));
const dto = { action: 'summary' as const, assetId: 'a', workspaceId: 'w' };
const makeAsset = () => ({
  id: 'a',
  workspaceId: 'w',
  type: 'pdf',
  filePath: 'file-v1',
  extractedText: 'Document text with enough context.',
  summaryCache: null,
  summaryCacheKey: null,
  summaryCachedAt: null,
});
function setup(raw = 'Generated summary', truncated = false) {
  const asset: any = makeAsset();
  const db = {
    workspace: {
      findUnique: jest.fn().mockResolvedValue({ id: 'w', isPublic: false }),
    },
    workspaceUser: {
      findUnique: jest.fn().mockResolvedValue({ role: 'OWNER' }),
    },
    asset: {
      findUnique: jest.fn(async () => ({ ...asset })),
      updateMany: jest.fn(async ({ data }) => {
        Object.assign(asset, data);
        return { count: 1 };
      }),
    },
  };
  const service = new AiService(
    db as any,
    {} as any,
    new WorkspaceAccessService(db as any),
    {} as any,
  );
  const stream = jest.fn(
    (_params: unknown, options: { signal: AbortSignal }) => ({
      async *[Symbol.asyncIterator]() {
        await new Promise((resolve) => setTimeout(resolve, 10));
        if (options.signal.aborted) throw new Error('aborted');
        yield {
          type: 'content_block_delta',
          delta: { type: 'text_delta', text: raw },
        };
      },
      finalMessage: async () => ({
        stop_reason: truncated ? 'max_tokens' : 'end_turn',
        usage: { input_tokens: 100, output_tokens: 20 },
      }),
    }),
  );
  jest
    .spyOn(service as any, 'client')
    .mockReturnValue({ messages: { stream } });
  return { service, db, asset, stream };
}
describe('Study output contracts', () => {
  it('accepts a complete flashcard set wrapped in a JSON code fence', () => {
    expect(
      parseGeneratedArray(
        '```json\n' + JSON.stringify(cards) + '\n```',
        'flashcards',
      ),
    ).toHaveLength(10);
  });
  it('rejects truncated output', () => {
    expect(() => parseGeneratedArray('[{"question":', 'flashcards')).toThrow(
      'incomplete JSON',
    );
  });
  it('rejects a quiz with invalid answer/options', () => {
    expect(() => parseGeneratedArray(JSON.stringify(cards), 'quiz')).toThrow(
      'invalid study set',
    );
  });
  it('rejects a partial study set', () => {
    expect(() =>
      parseGeneratedArray(JSON.stringify(cards.slice(0, 3)), 'flashcards'),
    ).toThrow('invalid study set');
  });
  it('rejects a stale asset from another workspace', async () => {
    const { service, asset } = setup();
    asset.workspaceId = 'other';
    await expect(service.loadContent('u', dto)).rejects.toThrow(
      'current workspace',
    );
  });
});
describe('Versioned summary caching', () => {
  it('saves a completed summary and returns it without a second provider call', async () => {
    const { service, stream, asset } = setup();
    const first = await service.processAiRequest('u', dto);
    const second = await service.processAiRequest('u', dto);
    expect(first.meta?.source).toBe('generated');
    expect(second.meta?.source).toBe('cache');
    expect(second.meta?.inputTokens).toBe(0);
    expect(stream).toHaveBeenCalledTimes(1);
    expect(asset.summaryCachedAt).toBeInstanceOf(Date);
  });
  it('does not trust an unversioned legacy result', async () => {
    const { service, stream, asset } = setup();
    asset.summaryCache = 'Legacy';
    await service.processAiRequest('u', dto);
    expect(stream).toHaveBeenCalledTimes(1);
  });
  it('invalidates when the document text changes', async () => {
    const { service, stream, asset } = setup();
    await service.processAiRequest('u', dto);
    asset.extractedText = 'Replacement document text.';
    await service.processAiRequest('u', dto);
    expect(stream).toHaveBeenCalledTimes(2);
  });
  it('keys cache by model and action', () => {
    expect(studyCacheKey('summary', 'text', 'model-a')).not.toBe(
      studyCacheKey('summary', 'text', 'model-b'),
    );
    expect(studyCacheKey('summary', 'text', 'model-a')).not.toBe(
      studyCacheKey('quiz', 'text', 'model-a'),
    );
  });
  it('shares one generation for simultaneous requests', async () => {
    const { service, stream } = setup();
    const chunksA: string[] = [],
      chunksB: string[] = [];
    const [a, b] = await Promise.all([
      service.processAiRequest('u', dto),
      service.processAiRequest('u', dto),
    ]);
    expect(stream).toHaveBeenCalledTimes(1);
    expect([a.meta?.source, b.meta?.source].sort()).toEqual([
      'generated',
      'shared',
    ]);
    await service.stream(
      'u',
      dto,
      (text) => chunksA.push(text),
      new AbortController().signal,
    );
    await service.stream(
      'u',
      dto,
      (text) => chunksB.push(text),
      new AbortController().signal,
    );
    expect(chunksA.join('')).toBe('Generated summary');
    expect(chunksB.join('')).toBe('Generated summary');
    expect(stream).toHaveBeenCalledTimes(1);
  });
  it('does not persist a truncated result', async () => {
    const { service, db } = setup('Partial', true);
    await expect(service.processAiRequest('u', dto)).rejects.toThrow(
      'output limit',
    );
    expect(db.asset.updateMany).not.toHaveBeenCalled();
  });
  it('does not persist invalid flashcards', async () => {
    const { service, db } = setup('not valid JSON');
    await expect(
      service.processAiRequest('u', { ...dto, action: 'flashcards' }),
    ).rejects.toThrow('incomplete JSON');
    expect(db.asset.updateMany).not.toHaveBeenCalled();
  });
  it('rejects a stale write after the file changes during generation', async () => {
    const { service, db } = setup();
    db.asset.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.processAiRequest('u', dto)).rejects.toThrow(
      'source changed',
    );
  });
  it('does not cache an aborted generation', async () => {
    const { service, db } = setup();
    const controller = new AbortController();
    const pending = service.stream('u', dto, () => {}, controller.signal);
    setTimeout(() => controller.abort(), 1);
    await expect(pending).rejects.toThrow('cancelled');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(db.asset.updateMany).not.toHaveBeenCalled();
  });
});

describe('AI source isolation', () => {
  it('rejects a non-member before reading text, looking at caches, or calling the provider', async () => {
    const { service, db, stream } = setup();
    db.workspaceUser.findUnique.mockResolvedValue(null);
    await expect(service.processAiRequest('intruder', dto)).rejects.toThrow(
      'permission',
    );
    expect(db.asset.findUnique).not.toHaveBeenCalled();
    expect(stream).not.toHaveBeenCalled();
  });
  it('does not attach an intruder to an in-flight generation', async () => {
    const { service, db, stream } = setup();
    db.workspaceUser.findUnique.mockImplementation(async ({ where }) =>
      where.userId_workspaceId.userId === 'owner' ? { role: 'OWNER' } : null,
    );
    const legitimate = service.processAiRequest('owner', dto);
    await expect(service.processAiRequest('intruder', dto)).rejects.toThrow(
      'permission',
    );
    await legitimate;
    expect(stream).toHaveBeenCalledTimes(1);
  });
  it('blocks public-workspace generation even for legacy members', async () => {
    const { service, db, stream } = setup();
    db.workspace.findUnique.mockResolvedValue({ id: 'w', isPublic: true });
    await expect(service.processAiRequest('u', dto)).rejects.toThrow(
      'read-only',
    );
    expect(db.asset.findUnique).not.toHaveBeenCalled();
    expect(stream).not.toHaveBeenCalled();
  });
});
