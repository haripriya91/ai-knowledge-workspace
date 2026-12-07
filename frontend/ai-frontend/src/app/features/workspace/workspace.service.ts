import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class WorkspaceService {

  private baseUrl = '/api/workspaces';

  constructor(private http: HttpClient) {}

  create(name: string) {
    return this.http.post<any>('/api/workspaces', { name });
  }

  getWorkspaceDetails(workspaceId: string) {
    return this.http.get<any>(`/api/workspaces/${workspaceId}`);
  }
  getPublicWorkspace() {
    return this.http.get<any>('/api/workspaces/publicWorkspaces');
  }

  getMyWorkspaces() {
    return this.http.get<any>(`${this.baseUrl}`);
  }

  update(id: string, name: string) {
    return this.http.patch(`${this.baseUrl}/${id}`, { name });
  }

  delete(id: string) {
    return this.http.delete(`${this.baseUrl}/${id}`);
  }
}