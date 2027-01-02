import { Component, ElementRef, inject, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { DemoButtonComponent } from '../../../shared/components/demo-button/demo-button.component';
import { AutofocusDirective } from '../../../shared/directives/autofocus.directive';
import { GoogleButtonComponent } from '../google-button/google-button.component';
import { resolveApiErrorMessage } from '../../../shared/utils/api-error.util';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AutofocusDirective, DemoButtonComponent, GoogleButtonComponent],
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly passwordInput = viewChild.required<ElementRef<HTMLInputElement>>('password');

  readonly loading = signal(false);
  /** A Google sign-in waiting for this account's password before it is connected. */
  readonly linking = signal<string | null>(history.state?.googleCredential ?? null);
  readonly errorMessage = signal<string | null>(null);
  readonly passwordChanged = signal(this.route.snapshot.queryParamMap.get('passwordChanged') === 'true');
  readonly registered = signal(this.route.snapshot.queryParamMap.get('registered') === 'true');

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]]
  });

  constructor() {
    if (this.linking()) {
      this.form.controls.email.setValue(history.state.email);
    }
  }

  google(credential: string): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.authService.signInWithGoogle(credential).subscribe({
      next: () => void this.router.navigateByUrl('/dashboard'),
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        if (error.status === 409 && error.error?.email) {
          this.linking.set(credential);
          this.form.setValue({ email: error.error.email, password: '' });
          this.passwordInput().nativeElement.focus();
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

    this.authService.login({ ...this.form.getRawValue(), googleCredential: this.linking() ?? undefined }).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl('/dashboard');
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        if (error.status === 400) {
          // The Google sign-in expired while waiting for the password; offer the button again.
          this.linking.set(null);
        }
        this.errorMessage.set(resolveApiErrorMessage(error, { default: 'Invalid email or password.' }));
      }
    });
  }
}
