import { ForbiddenException } from '@nestjs/common';
import { EventEmitter } from 'events';
import { AiController } from './ai.controller';
describe('Stream protocol', () => {
  function response() {
    const res = new EventEmitter() as any;
    res.status = jest.fn().mockReturnValue(res);
    res.set = jest.fn().mockReturnValue(res);
    res.flushHeaders = jest.fn();
    res.write = jest.fn();
    res.end = jest.fn();
    return res;
  }
  it('cancels a JSON study request when its response connection closes', async () => {
    const res = response();
    const api = {
      assertWorkspaceAccess: jest.fn().mockResolvedValue(undefined),
      processAiRequest: jest.fn(
        (_userId, _dto, signal: AbortSignal) =>
          new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () =>
              reject(new Error('cancelled')),
            ),
          ),
      ),
    };
    const pending = new AiController(api as any).processAi(
      { userId: 'owner' } as any,
      {} as any,
      res,
    );
    res.emit('close');
    await expect(pending).rejects.toThrow('cancelled');
    expect(api.processAiRequest.mock.calls[0][2].aborted).toBe(true);
  });
  it('sends chunks followed by an explicit done event', async () => {
    const res = response();
    const api = {
      assertWorkspaceAccess: jest.fn().mockResolvedValue(undefined),
      stream: jest.fn(async (_userId, _dto, onChunk) => onChunk('A chunk')),
    };
    await new AiController(api as any).stream(
      { userId: 'owner' } as any,
      {} as any,
      res,
    );
    expect(
      res.write.mock.calls.map((call: any[]) => call[0]).join(''),
    ).toContain('event: chunk');
    expect(
      res.write.mock.calls.map((call: any[]) => call[0]).join(''),
    ).toContain('event: done');
    expect(res.end).toHaveBeenCalled();
  });
  it('reports an error without a successful done event', async () => {
    const res = response();
    const api = {
      assertWorkspaceAccess: jest.fn().mockResolvedValue(undefined),
      stream: jest
        .fn()
        .mockRejectedValue(new Error('private provider details')),
    };
    await new AiController(api as any).stream(
      { userId: 'owner' } as any,
      {} as any,
      res,
    );
    const frames = res.write.mock.calls.map((call: any[]) => call[0]).join('');
    expect(frames).toContain('event: error');
    expect(frames).not.toContain('private provider details');
    expect(frames).not.toContain('event: done');
  });
});

describe('Stream access gate', () => {
  it('rejects denied workspace access before opening an SSE response', async () => {
    const res = { status: jest.fn(), flushHeaders: jest.fn() };
    const api = {
      assertWorkspaceAccess: jest
        .fn()
        .mockRejectedValue(new ForbiddenException()),
      stream: jest.fn(),
    };
    await expect(
      new AiController(api as any).stream(
        { userId: 'intruder' } as any,
        { workspaceId: 'private' } as any,
        res as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(api.assertWorkspaceAccess).toHaveBeenCalledWith(
      'intruder',
      'private',
    );
    expect(res.status).not.toHaveBeenCalled();
    expect(res.flushHeaders).not.toHaveBeenCalled();
    expect(api.stream).not.toHaveBeenCalled();
  });
});
