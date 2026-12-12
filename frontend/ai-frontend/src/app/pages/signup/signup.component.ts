import { Component, ElementRef, ViewChild, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ReactiveFormsModule,
  NonNullableFormBuilder,
  Validators,
} from '@angular/forms';
import { AuthService } from '../../features/auth/auth.service';
import { InfoTipComponent } from '../../shared/components/info-tip/info-tip.component';
import {
  AiAllowanceComponent,
  AccountAllowance,
} from '../../shared/components/ai-allowance/ai-allowance.component';
@Component({
  selector: 'app-signup',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    InfoTipComponent,
    AiAllowanceComponent,
  ],
  templateUrl: './signup.component.html',
  styleUrl: './signup.component.css',
})
export class SignupComponent {
  private fb = inject(NonNullableFormBuilder);
  private auth = inject(AuthService);
  @ViewChild('privacyDialog') privacyDialog?: ElementRef<HTMLDialogElement>;
  loading = false;
  created = false;
  error = '';
  reviewOpen = false;
  privacyAcknowledged = false;
  policy: AccountAllowance | null = null;
  form = this.fb.group({
    name: ['', [Validators.maxLength(80)]],
    email: [
      '',
      [Validators.required, Validators.email, Validators.maxLength(254)],
    ],
    password: [
      '',
      [Validators.required, Validators.minLength(12), Validators.maxLength(72)],
    ],
    confirmPassword: ['', Validators.required],
  });
  policyLoaded(info: AccountAllowance) {
    this.policy = info;
  }
  submit() {
    if (this.loading || this.created) return;
    this.error = '';
    this.form.markAllAsTouched();
    const { password, confirmPassword } = this.form.getRawValue();
    if (this.form.invalid) return;
    if (password !== confirmPassword) {
      this.error = 'Passwords do not match.';
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      this.error =
        'Password must be at most 72 UTF-8 bytes. Some characters use more than one byte.';
      return;
    }
    if (
      !this.policy?.privacyNoticeVersion ||
      !this.policy.registrationEnabled
    ) {
      this.error =
        'Registration information is unavailable. Please try again shortly.';
      return;
    }
    this.privacyAcknowledged = false;
    this.reviewOpen = true;
    this.privacyDialog?.nativeElement.showModal();
  }
  cancelReview() {
    if (this.loading) return;
    this.privacyDialog?.nativeElement.close();
    this.reviewOpen = false;
    this.privacyAcknowledged = false;
  }
  dialogCancel(event: Event) {
    if (this.loading) event.preventDefault();
    else this.cancelReview();
  }
  confirmRegistration() {
    if (
      !this.reviewOpen ||
      !this.privacyAcknowledged ||
      this.loading ||
      this.form.invalid ||
      !this.policy?.privacyNoticeVersion
    )
      return;
    const { name, email, password } = this.form.getRawValue();
    this.loading = true;
    this.error = '';
    this.auth
      .signup({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        privacyAcknowledged: true,
        privacyNoticeVersion: this.policy.privacyNoticeVersion,
      })
      .subscribe({
        next: () => {
          this.loading = false;
          this.privacyDialog?.nativeElement.close();
          this.reviewOpen = false;
          this.created = true;
          this.form.reset();
        },
        error: (err) => {
          const message = err.error?.message;
          this.error = Array.isArray(message)
            ? message.join(' ')
            : typeof message === 'string'
              ? message
              : 'Unable to create your account. Please try again.';
          this.loading = false;
        },
      });
  }
}
