import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { FlightSceneComponent } from '../../../shared/components/flight-scene/flight-scene.component';

interface Scene {
  headline: string;
  line: string;
}

const SIGN_IN: Scene = { headline: 'Welcome back', line: 'Pick up your job search where you left it.' };
const SCENES: Record<string, Scene> = {
  register: { headline: 'Your next job', line: 'Track every role from applied to offer on one board.' },
  'forgot-password': { headline: 'Forgot your password?', line: 'We will email you a link to choose a new one.' },
  'reset-password': { headline: 'Almost there', line: 'Choose a new password, then sign in with it.' }
};

/** The frame around the signed-out pages. It stays put while they change, so the plane keeps flying and the card can turn over. */
@Component({
  selector: 'app-auth-shell',
  imports: [RouterLink, RouterOutlet, FlightSceneComponent],
  templateUrl: './auth-shell.component.html',
  styleUrl: './auth-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AuthShellComponent {
  private readonly router = inject(Router);

  readonly page = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.router.url.split(/[?#]/)[0].slice(1))
    ),
    { requireSync: true }
  );
  readonly scene = computed(() => SCENES[this.page()] ?? SIGN_IN);
  readonly narrow = matchMedia('(max-width: 860px)').matches;

  constructor() {
    inject(AuthService).warmUp();
  }
}
