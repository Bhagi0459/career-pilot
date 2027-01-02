import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, NgZone, inject, output, signal, viewChild } from '@angular/core';
import { environment } from '../../../../environments/environment';

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

/** Google's own sign-in button. Renders nothing until a client id is configured. */
@Component({
  selector: 'app-google-button',
  template: `
    @if (clientId && !failed()) {
      <div #button class="google"></div>
      <p class="divider">or use your email</p>
    }
  `,
  styles: `
    .google { display: grid; justify-content: center; min-height: 44px; color-scheme: light; }
    .divider { display: flex; align-items: center; gap: 12px; margin: 18px 0; font-size: 13px; color: var(--color-text-muted); }
    .divider::before, .divider::after { content: ''; flex: 1; border-top: 1px solid var(--color-border); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GoogleButtonComponent {
  private readonly zone = inject(NgZone);
  private readonly button = viewChild<ElementRef<HTMLElement>>('button');

  readonly clientId = environment.googleClientId;
  /** The signed token from Google, for the API to check. */
  readonly credential = output<string>();
  readonly failed = signal(false);

  constructor() {
    afterNextRender(() => {
      if (this.clientId) {
        loadScript().then(
          () => this.render(),
          () => this.failed.set(true)
        );
      }
    });
  }

  private render(): void {
    const host = this.button()?.nativeElement;
    const google = window.google?.accounts.id;
    if (!host || !google) {
      return;
    }
    google.initialize({
      client_id: this.clientId,
      callback: ({ credential }) => this.zone.run(() => this.credential.emit(credential))
    });
    google.renderButton(host, {
      theme: document.documentElement.getAttribute('data-theme') === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      text: 'continue_with',
      width: Math.min(host.clientWidth, 400)
    });
  }
}

let script: Promise<void> | null = null;

function loadScript(): Promise<void> {
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = SCRIPT_URL;
    tag.async = true;
    tag.onload = () => resolve();
    tag.onerror = () => {
      script = null;
      tag.remove();
      reject(new Error('Google sign-in could not be loaded.'));
    };
    document.head.append(tag);
  });
  return script;
}
