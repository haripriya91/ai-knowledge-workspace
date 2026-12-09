import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import {
  AiAction,
  AiResult,
  ChatMessage,
  AiMetadata,
} from '../../shared/models/ai-feature.model';
import { Asset } from '../../shared/models/asset.model';
@Injectable({ providedIn: 'root' })
export class AiService {
  constructor(
    private http: HttpClient,
    private auth: AuthService,
  ) {}
  processAsset(
    action: AiAction,
    workspaceId: string,
    asset: Asset,
    question?: string,
    history?: ChatMessage[],
  ): Observable<AiResult> {
    return this.http.post<AiResult>('/api/ai/process', {
      action,
      workspaceId,
      assetId: asset.id,
      question,
      requestId: action === 'chat' ? crypto.randomUUID() : undefined,
    });
  }
  async stream(
    action: 'summary' | 'chat',
    workspaceId: string,
    assetId: string,
    question: string | undefined,
    history: ChatMessage[],
    signal: AbortSignal,
    onChunk: (text: string) => void,
    onMeta?: (meta: AiMetadata) => void,
  ): Promise<void> {
    const response = await fetch('/api/ai/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.auth.getToken() || ''}`,
      },
      body: JSON.stringify({
        action,
        workspaceId,
        assetId,
        question,
        requestId: action === 'chat' ? crypto.randomUUID() : undefined,
      }),
      signal,
    });
    if (response.status === 401) this.auth.logout();
    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => ({}));
      throw new Error(
        Array.isArray(body.message)
          ? body.message.join(', ')
          : body.message || `Request failed (${response.status}).`,
      );
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        let boundary: number;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const lines = frame.split('\n');
          const event = lines
            .find((line) => line.startsWith('event:'))
            ?.slice(6)
            .trim();
          const data = lines
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trimStart())
            .join('\n');
          if (!data) continue;
          const payload = JSON.parse(data);
          if (event === 'meta') onMeta?.(payload);
          if (event === 'error')
            throw new Error(payload.message || 'AI request failed.');
          if (event === 'chunk') onChunk(payload.text);
          if (event === 'done') return;
        }
        if (done)
          throw new Error('Connection ended before completion. Please retry.');
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
}
