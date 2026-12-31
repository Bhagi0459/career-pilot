import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { DemoButtonComponent } from '../../shared/components/demo-button/demo-button.component';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, DemoButtonComponent],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingComponent {
  // A sample departures board, the same idea as the real Board page.
  readonly departures = [
    { role: 'Senior Angular Developer', company: 'Northwind Health', status: 'Interviewing', next: 'Technical round, Thu' },
    { role: 'AI Full Stack Developer', company: 'BrightPay', status: 'Offer', next: 'Decide in 6 days' },
    { role: 'AI Engineer', company: 'Fernway', status: 'Applied', next: 'Follow up tomorrow' },
    { role: 'UI Engineer', company: 'Cobalt Systems', status: 'Rejected', next: 'Closed' }
  ];

  constructor() {
    inject(AuthService).warmUp();
  }
}
