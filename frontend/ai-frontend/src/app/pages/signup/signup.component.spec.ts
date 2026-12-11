import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SignupComponent } from './signup.component';
import { AuthService } from '../../features/auth/auth.service';
describe('Demo registration', () => {
  let signup: jasmine.Spy;
  beforeEach(() => {
    signup = jasmine.createSpy('signup').and.returnValue(of({}));
    TestBed.configureTestingModule({
      imports: [SignupComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { signup } },
      ],
    });
  });
  function fixture() {
    const f = TestBed.createComponent(SignupComponent);
    f.detectChanges();
    f.componentInstance.form.setValue({
      name: ' Hari ',
      email: 'PERSON@EXAMPLE.COM',
      password: 'unique-passphrase',
      confirmPassword: 'unique-passphrase',
    });
    return f;
  }
  it('submits normalised details and shows sign-in success without exposing password', () => {
    const f = fixture();
    f.componentInstance.submit();
    f.detectChanges();
    expect(signup).toHaveBeenCalledWith({
      name: 'Hari',
      email: 'person@example.com',
      password: 'unique-passphrase',
    });
    expect(f.nativeElement.textContent).toContain('Your account is ready');
    expect(f.nativeElement.querySelector('input[type=password]')).toBeNull();
  });
  it('rejects mismatched and oversized multibyte passwords', () => {
    const f = fixture();
    f.componentInstance.form.controls.confirmPassword.setValue('different');
    f.componentInstance.submit();
    expect(signup).not.toHaveBeenCalled();
    f.componentInstance.form.patchValue({
      password: '😀'.repeat(20),
      confirmPassword: '😀'.repeat(20),
    });
    f.componentInstance.submit();
    expect(signup).not.toHaveBeenCalled();
  });
  it('shows backend limit errors and permits retry', () => {
    signup.and.returnValue(
      throwError(() => ({ error: { message: 'Demo account limit reached' } })),
    );
    const f = fixture();
    f.componentInstance.submit();
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role=alert]').textContent).toContain(
      'account limit',
    );
    expect(f.componentInstance.loading).toBeFalse();
  });
  it('discloses missing recovery and links the privacy notice', () => {
    const f = fixture();
    expect(f.nativeElement.textContent).toContain(
      'Password recovery is unavailable',
    );
    expect(f.nativeElement.querySelector('a[href="/privacy"]')).not.toBeNull();
    expect(f.nativeElement.querySelector('fieldset').disabled).toBeFalse();
  });
});
