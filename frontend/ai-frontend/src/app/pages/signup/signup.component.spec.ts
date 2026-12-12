import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import {
  provideHttpClientTesting,
  HttpTestingController,
} from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { SignupComponent } from './signup.component';
import { AuthService } from '../../features/auth/auth.service';
describe('Registration privacy review', () => {
  let signup: jasmine.Spy;
  beforeEach(() => {
    signup = jasmine.createSpy('signup').and.returnValue(of({}));
    TestBed.configureTestingModule({
      imports: [SignupComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { signup } },
      ],
    });
  });
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  function fixture() {
    const f = TestBed.createComponent(SignupComponent);
    f.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/registration-info')
      .flush({
        dailyLimit: 3,
        resetAt: '2026-12-12T00:00:00.000Z',
        inputTokenLimit: 8000,
        registrationEnabled: true,
        privacyNoticeVersion: '2026-12-11',
      });
    f.componentInstance.form.setValue({
      name: ' Hari ',
      email: 'PERSON@EXAMPLE.COM',
      password: 'unique-passphrase',
      confirmPassword: 'unique-passphrase',
    });
    f.detectChanges();
    return f;
  }
  it('does not create an account before privacy acknowledgement', () => {
    const f = fixture();
    f.componentInstance.submit();
    f.detectChanges();
    expect(f.nativeElement.querySelector('dialog').open).toBeTrue();
    expect(signup).not.toHaveBeenCalled();
    f.componentInstance.confirmRegistration();
    expect(signup).not.toHaveBeenCalled();
    f.componentInstance.privacyAcknowledged = true;
    f.componentInstance.confirmRegistration();
    f.detectChanges();
    expect(signup).toHaveBeenCalledWith({
      name: 'Hari',
      email: 'person@example.com',
      password: 'unique-passphrase',
      privacyAcknowledged: true,
      privacyNoticeVersion: '2026-12-11',
    });
    expect(f.nativeElement.textContent).toContain('Your account is ready');
  });
  it('cancels without submitting or clearing entered details', () => {
    const f = fixture();
    f.componentInstance.submit();
    f.componentInstance.cancelReview();
    expect(signup).not.toHaveBeenCalled();
    expect(f.componentInstance.form.controls.email.value).toBe(
      'PERSON@EXAMPLE.COM',
    );
  });
  it('rejects mismatched and oversized multibyte passwords before review', () => {
    const f = fixture();
    f.componentInstance.form.controls.confirmPassword.setValue('different');
    f.componentInstance.submit();
    expect(f.componentInstance.reviewOpen).toBeFalse();
    f.componentInstance.form.patchValue({
      password: '😀'.repeat(20),
      confirmPassword: '😀'.repeat(20),
    });
    f.componentInstance.submit();
    expect(signup).not.toHaveBeenCalled();
  });
  it('shows backend errors inside the review dialog and permits retry', () => {
    signup.and.returnValue(
      throwError(() => ({
        error: { message: 'Registration has reached its current capacity' },
      })),
    );
    const f = fixture();
    f.componentInstance.submit();
    f.componentInstance.privacyAcknowledged = true;
    f.componentInstance.confirmRegistration();
    f.detectChanges();
    expect(
      f.nativeElement.querySelector('dialog [role=alert]').textContent,
    ).toContain('capacity');
    expect(f.componentInstance.loading).toBeFalse();
  });
  it('shows API allowance before registration and keeps privacy review available', () => {
    const f = fixture();
    expect(f.nativeElement.textContent).toContain('3 times a day');
    expect(
      f.nativeElement.querySelector('button[aria-label="Account information"]'),
    ).not.toBeNull();
    f.componentInstance.submit();
    f.detectChanges();
    expect(
      f.nativeElement.querySelector('dialog a[href="/privacy"]').target,
    ).toBe('_blank');
  });
});
