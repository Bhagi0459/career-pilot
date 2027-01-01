import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { resolveApiErrorMessage } from '../../utils/api-error.util';

@Component({
  selector: 'app-demo-button',
  template: `
    <button type="button" class="btn" [class]="variant()" [disabled]="loading()" (click)="start()">
      {{ loading() ? 'Opening the demo…' : 'Try the demo' }}
    </button>
    @if (loading()) {
      <p class="wake-notice">Waking up the server. The first visit can take up to a minute.</p>
    }
    @if (error()) {
      <p class="demo-error" role="alert">{{ error() }}</p>
    }
  `,
  styles: `
    :host { display: block; }
    .btn { width: 100%; }
    .demo-error { margin-top: var(--space-sm); font-size: 13px; color: var(--color-danger); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DemoButtonComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly variant = input<'btn-primary' | 'btn-secondary'>('btn-primary');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  start(): void {
    this.loading.set(true);
    this.error.set(null);

    this.authService.startDemo().subscribe({
      next: () => void this.router.navigateByUrl('/applications/board'),
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(resolveApiErrorMessage(error, { default: 'Could not open the demo. Please try again.' }));
      }
    });
  }
}
