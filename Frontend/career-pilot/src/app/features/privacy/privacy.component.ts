import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Google requires a public privacy policy before its sign-in opens to everyone. Keep it true to the code. */
@Component({
  selector: 'app-privacy',
  imports: [RouterLink],
  template: `
    <main>
      <a routerLink="/welcome" class="brand">CareerPilot</a>
      <h1>Privacy policy</h1>
      <p>Last updated 2 January 2027</p>

      <h2>What CareerPilot stores</h2>
      <ul>
        <li>Your name, your email address and a scrambled (hashed) copy of your password.</li>
        <li>What you add yourself: applications, companies, recruiters, interviews, follow-ups and notes.</li>
        <li>In your browser only: your sign-in, your light or dark theme, and the last resume you pasted into the AI toolkit.</li>
      </ul>

      <h2>If you sign in with Google</h2>
      <p>
        Google sends us your name, your email address and an ID for your Google account. We use them only to create your
        account and sign you in. We can't see your Google password, Gmail, contacts or files.
      </p>

      <h2>When you use the AI features</h2>
      <p>
        The text needed to answer you is sent to our AI provider, Groq. That can include your question, a job post, your
        resume, or details of your applications. Nothing is sent to Groq unless you use an AI feature.
      </p>

      <h2>Who else handles your data</h2>
      <p>
        Vercel hosts the website, Render runs the server and Neon stores the database. Google's sign-in button loads from
        Google on the sign-in and sign-up pages. We don't sell your data or show ads.
      </p>

      <h2>Deleting your data</h2>
      <p>
        You can delete your records in the app at any time. To delete your whole account,
        <a href="https://bhagyasankar.vercel.app/#contact">contact the developer</a> from the email address you signed up
        with. Demo accounts are temporary: once they are 24 hours old, they are removed the next time someone starts a demo.
      </p>
    </main>
  `,
  styles: `
    main { max-width: 680px; margin: 0 auto; padding: 32px 20px 72px; line-height: 1.6; }
    .brand { font-size: 20px; font-weight: 700; font-stretch: 120%; color: inherit; text-decoration: none; }
    h1 { margin: 40px 0 4px; font-size: 34px; line-height: 1.15; }
    h2 { margin: 32px 0 8px; font-size: 19px; }
    ul { padding-left: 20px; }
    li + li { margin-top: 6px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PrivacyComponent {}
