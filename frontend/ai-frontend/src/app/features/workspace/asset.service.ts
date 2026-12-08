import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class AssetService {

  private baseUrl = '/api/assets';

  constructor(private http: HttpClient) {}

  createAsset(formData: FormData) {
    return this.http.post<any>(
      '/api/assets',
      formData
    );
  }

  getMyAssets(workspaceId: string) {
    return this.http.get<any>(`${this.baseUrl}/${workspaceId}`);
  }

  getPublicAssets(workspaceId: string) {
    return this.http.get<any>(`/api/assets/publicAssets/${workspaceId}`);
  }

  replace(id: string, file: File) {
    const body = new FormData(); body.append('file', file);
    return this.http.patch(`${this.baseUrl}/${id}/file`, body);
  }

  delete(id: string) {
    return this.http.delete(`${this.baseUrl}/${id}`);
  }
}
