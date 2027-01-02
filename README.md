# CareerPilot

Full-stack job application tracking platform — a single, secure place to see applications, recruiters, and interview stages at a glance, instead of scattered spreadsheets and notes.

**Live demo:** [career-pilot-brown.vercel.app](https://career-pilot-brown.vercel.app/)

**New to this codebase?** Start with [`docs/README.md`](docs/README.md) — a complete,
beginner-friendly blueprint covering the architecture, the database and every migration, the
backend request pattern, authentication (JWT + refresh tokens) from first principles, Angular
Signals explained in depth, every feature, and how deployment actually works.

## Overview

CareerPilot is a self-directed, production-grade project built end to end: an Angular frontend talking to a secured ASP.NET Core REST API, backed by PostgreSQL. It covers the full slice of a real product — authentication, password reset, automated tests, and a Dockerized deployment pipeline — rather than just CRUD screens.

## Features

- Track job applications, companies, recruiters, interview stages, and follow-up reminders in one
  dashboard
- One-click demo: every visitor gets their own temporary account with sample data
- Drag-and-drop Kanban board (Saved, Applied, Interviewing, Offer, Rejected) with a keyboard and touch
  alternative on every card
- AI toolkit: fill the application form from a pasted job post, compare a resume with a job
  description, prepare interview questions, and draft a follow-up email
- AI assistant: a tool-calling agent that reads your applications, interviews and follow-ups and
  suggests changes. It has no write access; a change is saved only when you approve it
- Dashboard list of what needs attention: offers about to lapse, overdue follow-ups, applications
  with no reply for two weeks
- Insights page: interview and offer rates, applications per week, results by work mode
- Quick search (Ctrl+K) to jump to any application or page
- CSV export of applications and calendar files for interviews
- Offer Comparison view once you have more than one application at the offer stage
- JWT-authenticated accounts (short-lived access token + rotating refresh token) with secure
  password-reset token flow, and rate limiting on every public auth endpoint
- Optional Google sign-in. An email address can only ever have one account
- RxJS-driven search and filtering across applications
- Signals-based reactive UI state with computed derived values
- Light/dark theming, motion that respects the OS "reduce motion" setting

## Tech stack

**Frontend** (`Frontend/career-pilot`)
- Angular 22 — Standalone Components, Signals, computed state, CDK drag and drop
- RxJS-driven search pipeline

**Backend** (`Backend/CareerPilot.Api`)
- ASP.NET Core (.NET 10) REST API
- JWT authentication, BCrypt password hashing
- PostgreSQL via EF Core (Npgsql)
- Scalar for OpenAPI docs
- Any OpenAI-compatible LLM API (Groq by default), called only from the server

**Testing**
- `Backend/CareerPilot.Api.Tests` — automated backend test suite
- GitHub Actions runs both suites on every pull request and push to `main`
  (`.github/workflows/tests.yml`); locally use `dotnet test` and `ng test`

**Deployment**
- Frontend on Vercel, API on Render (Dockerized), database on Neon (PostgreSQL)

## Project structure

```
Frontend/career-pilot/    # Angular app (see its own README for frontend setup)
Backend/
  CareerPilot.Api/        # ASP.NET Core REST API
    Controllers/          # Auth, JobApplications, Companies, Recruiters, Interviews, FollowUps, Profile
    Services/             # Token service, password-reset email senders
    Data/                 # EF Core DbContext
    Migrations/           # EF Core migrations
    Dtos/ Models/ Common/
    Dockerfile
  CareerPilot.Api.Tests/  # Backend test suite
```

## Getting started

### Backend

```bash
cd Backend/CareerPilot.Api
dotnet restore
```

Configure `appsettings.Development.json` (or user-secrets) with:

```json
{
  "ConnectionStrings": { "DefaultConnection": "<postgres-connection-string>" },
  "Jwt": { "Key": "<signing-key>", "Issuer": "CareerPilot.Api", "Audience": "CareerPilot.Client" },
  "Cors": { "AllowedOrigins": ["http://localhost:4200"] }
}
```

```bash
dotnet ef database update
dotnet run
```

The AI features are optional. To switch them on, create a key at
[console.groq.com](https://console.groq.com/keys) and store it outside the repository:

```bash
dotnet user-secrets set "Ai:ApiKey" "<your-key>"
```

In production set the `Ai__ApiKey` environment variable instead. `Ai__Model` and `Ai__BaseUrl`
switch to another model or provider. Without a key the AI endpoints answer 503 and everything
else keeps working.

### Frontend

See [`Frontend/career-pilot/README.md`](Frontend/career-pilot/README.md).

## Testing

```bash
cd Backend/CareerPilot.Api.Tests
dotnet test
```
