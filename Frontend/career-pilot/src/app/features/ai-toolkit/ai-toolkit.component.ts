import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { RESUME_KEY } from '../../core/services/auth.service';
import { FollowUpEmail, InterviewQuestion, ResumeMatch } from '../../shared/models';
import { AiService, aiErrorMessage } from '../ai/ai.service';
import { ApplicationsService } from '../applications/applications.service';

// Must match ResumeMatchRequest on the API.
const MIN_RESUME = 100;
const MIN_JOB = 40;

@Component({
  selector: 'app-ai-toolkit',
  templateUrl: './ai-toolkit.component.html',
  styleUrl: './ai-toolkit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiToolkitComponent {
  private readonly applicationsService = inject(ApplicationsService);
  readonly ai = inject(AiService);

  readonly applications = this.applicationsService.allApplications;
  readonly savedResume = localStorage.getItem(RESUME_KEY) ?? '';

  readonly match = signal<ResumeMatch | null>(null);
  readonly questions = signal<InterviewQuestion[] | null>(null);
  readonly email = signal<FollowUpEmail | null>(null);
  readonly copied = signal(false);

  /** Which tool is waiting for the AI, so only its own button shows progress. */
  readonly busy = signal<'match' | 'questions' | 'email' | null>(null);
  readonly error = signal<{ tool: 'match' | 'application'; message: string } | null>(null);

  constructor() {
    this.ai.loadStatus();
    this.applicationsService.loadAll();
  }

  checkMatch(resume: string, jobDescription: string): void {
    if (resume.trim().length < MIN_RESUME || jobDescription.trim().length < MIN_JOB) {
      this.error.set({ tool: 'match', message: 'Paste your full resume and the job description first.' });
      return;
    }
    localStorage.setItem(RESUME_KEY, resume);
    this.match.set(null);
    this.run('match', this.ai.match(resume, jobDescription), (match) => this.match.set(match));
  }

  prepare(applicationId: string): void {
    this.questions.set(null);
    this.run('questions', this.ai.interviewQuestions(Number(applicationId)), (questions) => this.questions.set(questions));
  }

  draftEmail(applicationId: string): void {
    this.email.set(null);
    this.copied.set(false);
    this.run('email', this.ai.followUpEmail(Number(applicationId)), (email) => this.email.set(email));
  }

  clearResults(): void {
    this.questions.set(null);
    this.email.set(null);
  }

  copy(email: FollowUpEmail): void {
    void navigator.clipboard.writeText(`${email.subject}\n\n${email.body}`).then(() => this.copied.set(true));
  }

  private run<T>(tool: 'match' | 'questions' | 'email', request: Observable<T>, done: (result: T) => void): void {
    this.busy.set(tool);
    this.error.set(null);
    request.subscribe({
      next: (result) => {
        this.busy.set(null);
        done(result);
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(null);
        this.error.set({ tool: tool === 'match' ? 'match' : 'application', message: aiErrorMessage(error) });
      }
    });
  }
}
