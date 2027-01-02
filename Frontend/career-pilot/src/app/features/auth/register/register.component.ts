import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AutofocusDirective } from '../../../shared/directives/autofocus.directive';
import { GoogleButtonComponent } from '../google-button/google-button.component';
import { passwordsMatchValidator } from '../../../shared/validators/passwords-match.validator';
import { resolveApiErrorMessage } from '../../../shared/utils/api-error.util';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AutofocusDirective, GoogleButtonComponent],
  templateUrl: './register.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './register.component.scss'
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
      displayName: ['', [Validators.required, Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]]
    },
    { validators: passwordsMatchValidator('password', 'confirmPassword') }
  );

  google(credential: string): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.authService.signInWithGoogle(credential).subscribe({
      next: () => void this.router.navigateByUrl('/dashboard'),
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        if (error.status === 409 && error.error?.email) {
          // The sign-in page asks for the existing account's password and connects the two.
          void this.router.navigateByUrl('/login', { state: { googleCredential: credential, email: error.error.email } });
          return;
        }
        this.errorMessage.set(resolveApiErrorMessage(error, { default: "Google sign-in didn't work. Please try again." }));
      }
    });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    const { displayName, email, password } = this.form.getRawValue();

    this.authService.register({ displayName, email, password }).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl('/login?registered=true');
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(resolveApiErrorMessage(error, { default: 'Could not create your account.' }));
      }
    });
  }
}
