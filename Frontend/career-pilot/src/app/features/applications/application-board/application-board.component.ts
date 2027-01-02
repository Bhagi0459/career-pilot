import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApplicationsService } from '../applications.service';
import { ApplicationStatus, JobApplication } from '../../../shared/models';
import { TimeAgoPipe } from '../../../shared/pipes/time-ago.pipe';
import { resolveApiErrorMessage } from '../../../shared/utils/api-error.util';

// Pipeline order, unlike APPLICATION_STATUSES which follows the API's enum.
const BOARD_ORDER: ApplicationStatus[] = ['Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected'];

@Component({
  selector: 'app-application-board',
  imports: [CdkDrag, CdkDropList, CdkDropListGroup, DatePipe, RouterLink, TimeAgoPipe],
  templateUrl: './application-board.component.html',
  styleUrl: './application-board.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApplicationBoardComponent {
  private readonly applicationsService = inject(ApplicationsService);
  private readonly announcer = inject(LiveAnnouncer);

  readonly statuses = BOARD_ORDER;
  readonly loading = this.applicationsService.allLoading;
  readonly loadError = this.applicationsService.allError;
  readonly moveError = signal<string | null>(null);

  readonly columns = computed(() =>
    BOARD_ORDER.map((status) => ({
      status,
      cards: this.applicationsService.allApplications().filter((application) => application.status === status)
    }))
  );

  // Holding briefly before a touch drag starts leaves normal scrolling alone.
  readonly dragDelay = { touch: 200, mouse: 0 };

  constructor() {
    this.applicationsService.loadAll();
  }

  onDrop(event: CdkDragDrop<ApplicationStatus, ApplicationStatus, JobApplication>): void {
    this.move(event.item.data, event.container.data);
  }

  move(application: JobApplication, status: ApplicationStatus): void {
    if (application.status === status) {
      return;
    }
    this.moveError.set(null);

    this.applicationsService.updateStatus(application.id, status).subscribe({
      next: () => void this.announcer.announce(`${application.roleTitle} moved to ${status}`),
      error: (error: HttpErrorResponse) =>
        this.moveError.set(
          resolveApiErrorMessage(error, { default: `Could not move ${application.roleTitle}. It is back in ${application.status}.` })
        )
    });
  }
}
