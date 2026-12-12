import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, signal } from '@angular/core';
import {
  Observable,
  of,
  catchError,
  finalize,
  map,
  shareReplay,
  switchMap,
  tap,
} from 'rxjs';
import { WorkspaceStore } from '../workspace/workspace.store';
export interface User {
  id: string;
  email: string;
  name?: string;
}
export type SessionState =
  | 'checking'
  | 'authenticated'
  | 'guest'
  | 'unavailable';
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly key = 'access_token';
  private token = signal<string | null>(localStorage.getItem(this.key));
  private epoch = 0;
  private pending?: Observable<SessionState>;
  user = signal<User | null>(null);
  status = signal<SessionState>(this.token() ? 'checking' : 'guest');
  isLoggedIn = computed(
    () => this.status() === 'authenticated' && !!this.user(),
  );
  constructor(
    private http: HttpClient,
    private workspaceStore: WorkspaceStore,
  ) {}
  restore(force = false): Observable<SessionState> {
    if (this.pending && !force) return this.pending;
    if (!this.token()) {
      this.status.set('guest');
      return of('guest');
    }
    if (!force && this.isLoggedIn()) return of('authenticated');
    const epoch = this.epoch;
    this.status.set('checking');
    let request: Observable<SessionState>;
    request = this.http.get<User>('/api/auth/me').pipe(
      map((user) => {
        if (epoch !== this.epoch) return this.status();
        if (!user?.id || !user?.email) {
          this.logout();
          return 'guest' as SessionState;
        }
        this.user.set(user);
        this.status.set('authenticated');
        return 'authenticated' as SessionState;
      }),
      catchError((error: HttpErrorResponse) => {
        if (epoch !== this.epoch) return of(this.status());
        if (error.status === 401 || error.status === 403) this.logout();
        else {
          this.user.set(null);
          this.status.set('unavailable');
        }
        return of(this.status());
      }),
      finalize(() => {
        if (this.pending === request) this.pending = undefined;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.pending = request;
    return request;
  }
  login(email: string, password: string) {
    return this.http
      .post<{ accessToken: string }>('/api/auth/login', { email, password })
      .pipe(
        tap((result) => {
          this.epoch++;
          this.token.set(result.accessToken);
          localStorage.setItem(this.key, result.accessToken);
          this.user.set(null);
        }),
        switchMap(() => this.restore(true)),
        map((state) => {
          if (state !== 'authenticated')
            throw new Error(
              state === 'unavailable'
                ? 'We could not check your session. Please try again.'
                : 'Login session could not be verified.',
            );
          return this.user();
        }),
      );
  }
  signup(data: {
    name: string;
    email: string;
    password: string;
    privacyAcknowledged: true;
    privacyNoticeVersion: string;
  }) {
    return this.http.post('/api/auth/signup', data);
  }
  getProfile() {
    return this.restore();
  }
  logout() {
    this.epoch++;
    localStorage.removeItem(this.key);
    this.token.set(null);
    this.user.set(null);
    this.status.set('guest');
    this.pending = undefined;
    this.workspaceStore.clear();
  }
  getToken() {
    return this.token();
  }
}
