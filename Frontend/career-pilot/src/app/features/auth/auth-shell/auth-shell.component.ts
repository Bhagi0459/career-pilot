import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

interface Scene {
  /** Two rows of the board, at most COLUMNS letters each. */
  board: [string, string];
  line: string;
}

const COLUMNS = 8;
const SIGN_IN: Scene = { board: ['WELCOME', 'BACK'], line: 'Pick up your job search where you left it.' };
const SCENES: Record<string, Scene> = {
  register: { board: ['YOUR', 'NEXT JOB'], line: 'Track every role from applied to offer on one board.' },
  'forgot-password': { board: ['FORGOT', 'PASSWORD'], line: 'We will email you a link to choose a new one.' },
  'reset-password': { board: ['NEW', 'PASSWORD'], line: 'Choose a new password, then sign in with it.' }
};

/** The frame around the signed-out pages. It stays put while they change, so the panel can slide and the board can flip. */
@Component({
  selector: 'app-auth-shell',
  imports: [RouterLink, RouterOutlet],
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
  // The key changes with the letter, so Angular replaces (and so flips) only the tiles that differ.
  readonly tiles = computed(() =>
    this.scene().board.flatMap((word, row) =>
      [...word.padEnd(COLUMNS)].map((letter, column) => ({ letter, key: `${row}-${column}-${letter}`, delay: (row * 3 + column) * 45 }))
    )
  );

  constructor() {
    inject(AuthService).warmUp();
  }
}
