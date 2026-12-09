import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
export interface SourceNote {
  id: string;
  title: string;
  body: string;
  color: string;
  pinned: boolean;
  revision: number;
  sourceVersion: number;
  updatedAt: string;
}
export interface NotePage {
  notes: SourceNote[];
  count: number;
  sourceVersion: number;
}
export interface SavedMessage {
  id?: string;
  role: 'user' | 'assistant';
  text: string;
  status?: string;
  turn?: number;
}
export interface ChatPage {
  messages: SavedMessage[];
  sourceVersion: number;
  currentVersion: number;
  versions: number[];
  hasMore: boolean;
  beforeTurn?: number;
}
@Injectable({ providedIn: 'root' })
export class StudyDataService {
  constructor(private http: HttpClient) {}
  notes(id: string, offset = 0) {
    return this.http.get<NotePage>(`/api/sources/${id}/notes`, {
      params: { offset },
    });
  }
  saveNote(
    id: string,
    data: {
      title: string;
      body: string;
      color: string;
      pinned: boolean;
      revision?: number;
    },
    noteId?: string,
  ) {
    return noteId
      ? this.http.patch<SourceNote>(`/api/sources/${id}/notes/${noteId}`, data)
      : this.http.post<SourceNote>(`/api/sources/${id}/notes`, data);
  }
  deleteNote(id: string, noteId: string) {
    return this.http.delete(`/api/sources/${id}/notes/${noteId}`);
  }
  chat(id: string, version?: number, before?: number) {
    let params = new HttpParams();
    if (version) params = params.set('version', version);
    if (before) params = params.set('before', before);
    return this.http.get<ChatPage>(`/api/sources/${id}/chat`, { params });
  }
  clearChat(id: string, version?: number) {
    return this.http.delete(`/api/sources/${id}/chat`, {
      params: version ? { version } : {},
    });
  }
}
