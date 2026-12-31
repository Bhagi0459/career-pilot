import { PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { buildInsights } from '../../shared/utils/pipeline.util';
import { ApplicationsService } from '../applications/applications.service';
import { InterviewsService } from '../interviews/interviews.service';

@Component({
  selector: 'app-insights',
  imports: [PercentPipe, RouterLink, EmptyStateComponent],
  templateUrl: './insights.component.html',
  styleUrl: './insights.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InsightsComponent {
  private readonly applicationsService = inject(ApplicationsService);
  private readonly interviewsService = inject(InterviewsService);

  readonly loading = computed(() => this.applicationsService.allLoading() || this.interviewsService.loading());
  readonly error = computed(() => this.applicationsService.allError() ?? this.interviewsService.error());
  readonly insights = computed(() =>
    buildInsights(this.applicationsService.allApplications(), this.interviewsService.interviews())
  );
  readonly busiestWeek = computed(() => Math.max(1, ...this.insights().weeks.map((week) => week.count)));

  constructor() {
    this.applicationsService.loadAll();
    this.interviewsService.load();
  }
}
