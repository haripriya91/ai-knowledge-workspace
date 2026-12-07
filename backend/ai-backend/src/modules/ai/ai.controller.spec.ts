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
      processAiRequest: jest.fn(
        (_dto, signal: AbortSignal) =>
          new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () =>
              reject(new Error('cancelled')),
            ),
          ),
      ),
    };
    const pending = new AiController(api as any).processAi({} as any, res);
    res.emit('close');
    await expect(pending).rejects.toThrow('cancelled');
    expect(api.processAiRequest.mock.calls[0][1].aborted).toBe(true);
  });
  it('sends chunks followed by an explicit done event', async () => {
    const res = response();
    const api = {
      stream: jest.fn(async (_dto, onChunk) => onChunk('A chunk')),
    };
    await new AiController(api as any).stream({} as any, res);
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
      stream: jest
        .fn()
        .mockRejectedValue(new Error('private provider details')),
    };
    await new AiController(api as any).stream({} as any, res);
    const frames = res.write.mock.calls.map((call: any[]) => call[0]).join('');
    expect(frames).toContain('event: error');
    expect(frames).not.toContain('private provider details');
    expect(frames).not.toContain('event: done');
  });
});
