import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { HeaderComponent } from './header.component';
import { AuthService } from '../../../features/auth/auth.service';
describe('Landing navigation', () => {
  it('uses transparent navigation over the hero and white navigation after it', () => {
    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { isLoggedIn: () => false, status: signal('guest') },
        },
      ],
    });
    const f = TestBed.createComponent(HeaderComponent);
    const p = f.componentInstance;
    const router = TestBed.inject(Router);
    spyOnProperty(router, 'url', 'get').and.returnValue('/');
    p.viewportHeight = 600;
    p.scrollY = 0;
    f.detectChanges();
    expect(f.nativeElement.querySelector('.over-hero')).not.toBeNull();
    p.scrollY = 524;
    f.detectChanges();
    expect(f.nativeElement.querySelector('.over-hero')).toBeNull();
    f.destroy();
  });
});
