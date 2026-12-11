import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class AssetService {
  private baseUrl = '/api/assets';

  constructor(private http: HttpClient) {}

  createAsset(formData: FormData) {
    return this.http.post<any>('/api/assets', formData);
  }

  getMyAssets(workspaceId: string) {
    return this.http.get<any>(`${this.baseUrl}/${workspaceId}`);
  }

  getPublicAssets(workspaceId: string) {
    return this.http.get<any>(`/api/assets/publicAssets/${workspaceId}`);
  }

  importUrl(workspaceId: string, name: string, url: string) {
    return this.http.post<any>('/api/url-sources', { workspaceId, name, url });
  }
  refreshUrl(id: string) { return this.http.patch<{changed:boolean}>(`/api/url-sources/${id}/refresh`, {}); }
  replace(id: string, file: File) {
    const body = new FormData();
    body.append('file', file);
    return this.http.patch(`${this.baseUrl}/${id}/file`, body);
  }

  text(id: string) {
    return this.http.get<{ text: string }>(`${this.baseUrl}/source/${id}/text`);
  }
  updateText(id: string, name: string, text: string) {
    return this.http.patch(`${this.baseUrl}/${id}/text`, { name, text });
  }

  delete(id: string) {
    return this.http.delete(`${this.baseUrl}/${id}`);
  }
}
