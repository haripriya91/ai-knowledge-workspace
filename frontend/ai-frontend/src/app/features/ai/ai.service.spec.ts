import { AiService } from './ai.service';
import { AuthService } from '../auth/auth.service';
import { HttpClient } from '@angular/common/http';
describe('AI stream client', () => {
  const service = new AiService({} as HttpClient, { getToken: () => 'local-token' } as AuthService);
  function respond(frames: string[]) {
    spyOn(window, 'fetch').and.resolveTo(new Response(new ReadableStream({ start(controller) { for (const frame of frames) controller.enqueue(new TextEncoder().encode(frame)); controller.close(); } }), { status: 200 }));
  }
  it('reassembles fragmented events and completes only on done', async () => {
    respond(['event: chu', 'nk\ndata: {"text":"Hello"}\n\nevent: done\ndata: {}\n\n']);
    let answer = ''; await service.stream('chat', 'w', 'a', 'Hi', [], new AbortController().signal, chunk => answer += chunk);
    expect(answer).toBe('Hello');
    const options = (window.fetch as jasmine.Spy).calls.mostRecent().args[1]; expect(options.headers.Authorization).toBe('Bearer local-token');
  });
  it('reports unexpected connection closure', async () => { respond(['event: chunk\ndata: {"text":"Partial"}\n\n']); await expectAsync(service.stream('summary', 'w', 'a', undefined, [], new AbortController().signal, () => {})).toBeRejectedWithError('Connection ended before completion. Please retry.'); });
  it('surfaces explicit stream errors', async () => { respond(['event: error\ndata: {"message":"Try again"}\n\n']); await expectAsync(service.stream('summary', 'w', 'a', undefined, [], new AbortController().signal, () => {})).toBeRejectedWithError('Try again'); });
});
