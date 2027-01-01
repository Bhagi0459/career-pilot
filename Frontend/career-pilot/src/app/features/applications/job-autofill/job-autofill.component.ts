import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { AiService, aiErrorMessage } from '../../ai/ai.service';
import { ParsedJob } from '../../../shared/models';

// Must match ParseJobRequest on the API.
const MIN_LENGTH = 40;

@Component({
  selector: 'app-job-autofill',
  template: `
    @if (ai.enabled()) {
      <div class="card form-card autofill">
        <div class="form-field">
          <label for="jobPost">Paste the job post to fill this form with AI</label>
          <textarea #post id="jobPost" rows="4" maxlength="12000" placeholder="Paste the full job description here"></textarea>
        </div>
        <button type="button" class="btn btn-secondary" [disabled]="loading()" (click)="fill(post.value)">
          {{ loading() ? 'Reading the post…' : 'Fill the form' }}
        </button>
        @if (error()) {
          <p class="autofill-error" role="alert">{{ error() }}</p>
        }
      </div>
    }
  `,
  styles: `
    .autofill { margin-bottom: var(--space-md); }
    .autofill-error { margin-top: var(--space-sm); font-size: 13px; color: var(--color-danger); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class JobAutofillComponent {
  readonly ai = inject(AiService);
  readonly parsed = output<ParsedJob>();
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.ai.loadStatus();
  }

  fill(text: string): void {
    if (text.trim().length < MIN_LENGTH) {
      this.error.set('Paste a little more of the job post first.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.ai.parseJob(text).subscribe({
      next: (job) => {
        this.loading.set(false);
        this.parsed.emit(job);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(aiErrorMessage(error));
      }
    });
  }
}
