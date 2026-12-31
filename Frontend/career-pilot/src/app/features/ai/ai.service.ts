import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AgentMessage, AgentReply, FollowUpEmail, InterviewQuestion, ParsedJob, ResumeMatch } from '../../shared/models';
import { resolveApiErrorMessage } from '../../shared/utils/api-error.util';

@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/ai`;

  // Null until the server has answered, so pages don't flash "not set up" while loading.
  private readonly enabledSignal = signal<boolean | null>(null);
  readonly enabled = this.enabledSignal.asReadonly();

  loadStatus(): void {
    if (this.enabledSignal() !== null) {
      return;
    }
    this.http.get<{ enabled: boolean }>(`${this.baseUrl}/status`).subscribe({
      next: ({ enabled }) => this.enabledSignal.set(enabled),
      error: () => undefined
    });
  }

  parseJob(text: string): Observable<ParsedJob> {
    return this.http.post<ParsedJob>(`${this.baseUrl}/parse-job`, { text });
  }

  match(resume: string, jobDescription: string): Observable<ResumeMatch> {
    return this.http.post<ResumeMatch>(`${this.baseUrl}/match`, { resume, jobDescription });
  }

  interviewQuestions(applicationId: number): Observable<InterviewQuestion[]> {
    return this.http
      .post<{ questions: InterviewQuestion[] }>(`${this.baseUrl}/interview-questions`, { applicationId })
      .pipe(map((response) => response.questions));
  }

  followUpEmail(applicationId: number): Observable<FollowUpEmail> {
    return this.http.post<FollowUpEmail>(`${this.baseUrl}/follow-up-email`, { applicationId });
  }

  askAgent(messages: AgentMessage[]): Observable<AgentReply> {
    return this.http.post<AgentReply>(`${this.baseUrl}/agent`, { messages });
  }
}

/** The AI endpoints send a readable reason with their 502/503, which the shared helper would hide. */
export function aiErrorMessage(error: HttpErrorResponse): string {
  const fallback = resolveApiErrorMessage(error, { default: 'The AI request failed. Please try again.' });
  return (error.error?.message as string | undefined) ?? fallback;
}
