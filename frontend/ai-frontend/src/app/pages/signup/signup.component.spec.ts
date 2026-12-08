import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SignupComponent } from './signup.component';
describe('Local signup presentation', () => {
  it('shows the designed form while preserving the registration pause', () => {
    TestBed.configureTestingModule({
      imports: [SignupComponent],
      providers: [provideRouter([])],
    });
    const f = TestBed.createComponent(SignupComponent);
    f.detectChanges();
    expect(f.nativeElement.querySelector('fieldset').disabled).toBeTrue();
    expect(f.nativeElement.querySelector('button').disabled).toBeTrue();
    expect(
      f.nativeElement.querySelector('[role=status]').textContent,
    ).toContain('Registration is paused');
    expect(f.nativeElement.querySelector('a[href="/privacy"]')).not.toBeNull();
    f.destroy();
  });
});
