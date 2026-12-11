import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ReactiveFormsModule,
  NonNullableFormBuilder,
  Validators,
} from '@angular/forms';
import { AuthService } from '../../features/auth/auth.service';
@Component({
  selector: 'app-signup',
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './signup.component.html',
  styleUrl: './signup.component.css',
})
export class SignupComponent {
  private fb = inject(NonNullableFormBuilder);
  private auth = inject(AuthService);
  loading = false;
  created = false;
  error = '';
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
  submit() {
    if (this.loading || this.created) return;
    this.error = '';
    this.form.markAllAsTouched();
    const { name, email, password, confirmPassword } = this.form.getRawValue();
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
    this.loading = true;
    this.auth
      .signup({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      })
      .subscribe({
        next: () => {
          this.created = true;
          this.loading = false;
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
