import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  provideHttpClientTesting,
  HttpTestingController,
} from '@angular/common/http/testing';
import { AuthService } from './auth.service';
describe('Verified session state', () => {
  let api: HttpTestingController;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    api.verify();
    localStorage.clear();
  });
  it('does not treat token presence as proof of login', () => {
    localStorage.setItem('access_token', 'old-token');
    const auth = TestBed.inject(AuthService);
    expect(auth.isLoggedIn()).toBeFalse();
    auth.restore().subscribe();
    api
      .expectOne('/api/auth/me')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.status()).toBe('guest');
    expect(localStorage.getItem('access_token')).toBeNull();
  });
  it('treats a missing profile as a guest session', () => {
    localStorage.setItem('access_token', 'deleted-user');
    const auth = TestBed.inject(AuthService);
    auth.restore().subscribe();
    api.expectOne('/api/auth/me').flush(null);
    expect(auth.status()).toBe('guest');
    expect(auth.getToken()).toBeNull();
  });
  it('restores a valid profile once for concurrent callers', () => {
    localStorage.setItem('access_token', 'valid');
    const auth = TestBed.inject(AuthService);
    auth.restore().subscribe();
    auth.restore().subscribe();
    api
      .expectOne('/api/auth/me')
      .flush({ id: 'u', email: 'dev@example.test', name: 'Hari' });
    expect(auth.isLoggedIn()).toBeTrue();
    expect(auth.user()?.name).toBe('Hari');
  });
  it('keeps the token on a temporary backend error without showing a profile', () => {
    localStorage.setItem('access_token', 'valid');
    const auth = TestBed.inject(AuthService);
    auth.restore().subscribe();
    api
      .expectOne('/api/auth/me')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    expect(auth.status()).toBe('unavailable');
    expect(auth.isLoggedIn()).toBeFalse();
    expect(localStorage.getItem('access_token')).toBe('valid');
  });
  it('does not restore a profile after the user logs out mid-request', () => {
    localStorage.setItem('access_token', 'valid');
    const auth = TestBed.inject(AuthService);
    auth.restore().subscribe();
    auth.logout();
    api.expectOne('/api/auth/me').flush({ id: 'u', email: 'dev@example.test' });
    expect(auth.isLoggedIn()).toBeFalse();
    expect(auth.user()).toBeNull();
  });
});
