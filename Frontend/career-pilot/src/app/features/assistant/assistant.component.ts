import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { AgentAction, AgentMessage } from '../../shared/models';
import { resolveApiErrorMessage } from '../../shared/utils/api-error.util';
import { AiService, aiErrorMessage } from '../ai/ai.service';
import { ApplicationsService } from '../applications/applications.service';
import { FollowUpsService } from '../follow-ups/follow-ups.service';

interface Suggestion {
  action: AgentAction;
  state: 'waiting' | 'saving' | 'saved' | 'declined';
  error?: string;
}

interface Turn extends AgentMessage {
  suggestions: Suggestion[];
}

// The API accepts at most 12 messages; older turns drop off the front.
const HISTORY_LIMIT = 11;

@Component({
  selector: 'app-assistant',
  imports: [DatePipe],
  templateUrl: './assistant.component.html',
  styleUrl: './assistant.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssistantComponent {
  private readonly applicationsService = inject(ApplicationsService);
  private readonly followUpsService = inject(FollowUpsService);
  readonly ai = inject(AiService);

  readonly starters = ['What should I do this week?', 'Which applications have gone quiet?', 'Help me decide between my offers'];
  readonly turns = signal<Turn[]>([]);
  readonly thinking = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.ai.loadStatus();
  }

  ask(text: string): void {
    const content = text.trim();
    if (!content || this.thinking()) {
      return;
    }

    this.turns.update((turns) => [...turns, { role: 'user', content, suggestions: [] }]);
    this.thinking.set(true);
    this.error.set(null);

    const history = this.turns()
      .filter((turn) => turn.content)
      .slice(-HISTORY_LIMIT)
      .map((turn) => ({ role: turn.role, content: turn.content.slice(0, 4000) }));
    this.ai.askAgent(history).subscribe({
      next: ({ reply, actions }) => {
        this.thinking.set(false);
        this.turns.update((turns) => [
          ...turns,
          { role: 'assistant', content: reply, suggestions: actions.map((action) => ({ action, state: 'waiting' })) }
        ]);
      },
      error: (error: HttpErrorResponse) => {
        this.thinking.set(false);
        this.error.set(aiErrorMessage(error));
      }
    });
  }

  approve(suggestion: Suggestion): void {
    this.patch(suggestion.action, { state: 'saving', error: undefined });
    this.save(suggestion.action).subscribe({
      next: () => this.patch(suggestion.action, { state: 'saved' }),
      error: (error: HttpErrorResponse) =>
        this.patch(suggestion.action, {
          state: 'waiting',
          error: resolveApiErrorMessage(error, { default: 'Could not save this change.' })
        })
    });
  }

  decline(suggestion: Suggestion): void {
    this.patch(suggestion.action, { state: 'declined' });
  }

  // Approved changes go through the same endpoints as the rest of the app, with the same checks.
  private save(action: AgentAction): Observable<unknown> {
    return action.type === 'ChangeStatus'
      ? this.applicationsService.updateStatus(action.applicationId, action.status)
      : this.followUpsService.create({ jobApplicationId: action.applicationId, note: action.note, dueDate: action.dueDate });
  }

  private patch(action: AgentAction, change: Partial<Suggestion>): void {
    this.turns.update((turns) =>
      turns.map((turn) => ({
        ...turn,
        suggestions: turn.suggestions.map((s) => (s.action === action ? { ...s, ...change } : s))
      }))
    );
  }
}
