import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApplicationsService } from '../applications/applications.service';
import { InterviewsService } from '../interviews/interviews.service';
import { FollowUpsService } from '../follow-ups/follow-ups.service';
import { ApplicationStatus } from '../../shared/models';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { attentionItems } from '../../shared/utils/pipeline.util';
import { AuthService } from '../../core/services/auth.service';
import { FlightSceneComponent } from '../../shared/components/flight-scene/flight-scene.component';
import { TimeAgoPipe } from '../../shared/pipes/time-ago.pipe';

const RADIUS = 58; // Must match the <circle r="58"> in the template.
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const STATUS_CHART_COLORS: Record<ApplicationStatus, string> = {
  Saved: 'var(--color-text-muted)',
  Applied: 'var(--color-info)',
  Interviewing: 'var(--color-warning)',
  Offer: 'var(--color-success)',
  Rejected: 'var(--color-danger)'
};

interface ChartSegment {
  status: ApplicationStatus;
  count: number;
  color: string;
  dasharray: string;
  dashoffset: number;
}

const greetingFor = (hour: number) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, FlightSceneComponent, StatCardComponent, StatusBadgeComponent, EmptyStateComponent, TimeAgoPipe],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent {
  private readonly applicationsService = inject(ApplicationsService);
  private readonly interviewsService = inject(InterviewsService);
  private readonly followUpsService = inject(FollowUpsService);

  private readonly auth = inject(AuthService);

  readonly narrow = matchMedia('(max-width: 700px)').matches; // matches the stylesheet
  readonly greeting = greetingFor(new Date().getHours());
  readonly firstName = computed(() => this.auth.currentUserDisplayName()?.trim().split(/\s+/)[0] ?? '');

  readonly applications = this.applicationsService.allApplications;
  readonly interviews = this.interviewsService.interviews;
  readonly followUps = this.followUpsService.followUps;
  readonly loading = computed(
    () => this.applicationsService.allLoading() || this.interviewsService.loading() || this.followUpsService.loading()
  );
  // Combines every source's error rather than `a ?? b ?? c`, which would silently hide the
  // interviews/follow-ups failure behind the applications one whenever more than one load fails
  // at once.
  readonly error = computed(() => {
    const messages = [this.applicationsService.allError(), this.interviewsService.error(), this.followUpsService.error()].filter(
      (message): message is string => message !== null
    );
    return messages.length > 0 ? [...new Set(messages)].join(' ') : null;
  });

  readonly attention = computed(() => attentionItems(this.applications(), this.interviews(), this.followUps()).slice(0, 5));

  readonly totalCount = computed(() => this.applications().length);
  readonly appliedCount = computed(() => this.countByStatus('Applied'));
  readonly interviewingCount = computed(() => this.countByStatus('Interviewing'));
  readonly rejectedCount = computed(() => this.countByStatus('Rejected'));
  readonly offerCount = computed(() => this.countByStatus('Offer'));

  readonly recentApplications = computed(() =>
    [...this.applications()]
      .sort((a, b) => new Date(b.appliedDate).getTime() - new Date(a.appliedDate).getTime())
      .slice(0, 5)
  );

  readonly stages = computed(() => [
    { label: 'Saved', count: this.countByStatus('Saved'), accent: 'purple' as const },
    { label: 'Applied', count: this.appliedCount(), accent: 'blue' as const },
    { label: 'Interviewing', count: this.interviewingCount(), accent: 'amber' as const },
    { label: 'Offers', count: this.offerCount(), accent: 'green' as const },
    { label: 'Rejected', count: this.rejectedCount(), accent: 'red' as const }
  ]);

  // The gates the plane flies through carry the real numbers.
  readonly gateLabels = computed(() =>
    this.loading()
      ? ['Applied', 'Interview', 'Offer']
      : [`Applied ${this.appliedCount()}`, `Interview ${this.interviewingCount()}`, `Offer ${this.offerCount()}`]
  );

  readonly summary = computed(() => {
    const total = this.totalCount();
    if (total === 0) {
      return 'Add your first application and watch it take off.';
    }
    const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
    const offers = this.offerCount();
    return `You are tracking ${count(total, 'application')}${offers ? `, with ${count(offers, 'offer')} on the table` : ''}.`;
  });

  readonly upcomingInterviews = computed(() => {
    const now = Date.now();
    return this.interviews()
      .filter((interview) => interview.status === 'Scheduled' && new Date(interview.scheduledAt).getTime() >= now)
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
      .slice(0, 5);
  });

  readonly chartSegments = computed<ChartSegment[]>(() => {
    const total = this.totalCount();
    if (total === 0) {
      return [];
    }

    const counts: Array<{ status: ApplicationStatus; count: number }> = [
      { status: 'Saved', count: this.countByStatus('Saved') },
      { status: 'Applied', count: this.appliedCount() },
      { status: 'Interviewing', count: this.interviewingCount() },
      { status: 'Offer', count: this.offerCount() },
      { status: 'Rejected', count: this.rejectedCount() }
    ];

    let cumulativeFraction = 0;
    return counts
      .filter((entry) => entry.count > 0)
      .map((entry) => {
        const fraction = entry.count / total;
        const dash = fraction * CIRCUMFERENCE;
        const dashoffset = -(cumulativeFraction * CIRCUMFERENCE);
        cumulativeFraction += fraction;

        return {
          status: entry.status,
          count: entry.count,
          color: STATUS_CHART_COLORS[entry.status],
          dasharray: `${dash} ${CIRCUMFERENCE - dash}`,
          dashoffset
        };
      });
  });

  readonly upcomingFollowUps = computed(() =>
    [...this.followUps()]
      .filter((followUp) => !followUp.isDone)
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
      .slice(0, 5)
  );

  // Segments render fully "closed" (dasharray "0 C") on first paint, then flip to their real
  // computed dasharray a tick later - the existing CSS transition on stroke-dasharray turns that
  // into a sweep-in draw instead of the chart just appearing fully formed.
  readonly chartRevealed = signal(false);
  readonly hiddenDasharray = `0 ${CIRCUMFERENCE}`;

  constructor() {
    this.applicationsService.loadAll();
    this.interviewsService.load();
    this.followUpsService.load();
    setTimeout(() => this.chartRevealed.set(true));
  }

  private countByStatus(status: ApplicationStatus): number {
    return this.applications().filter((application) => application.status === status).length;
  }
}
