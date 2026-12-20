# Wayfinder

A homework tutor for kids that guides with questions and never hands over the final answer.

Parents post each day's homework. Kids chat with the tutor about any of it, in one chat per day. Parents read a short daily summary of what their kid worked on, where they struggled, and what to try next.

![Parent dashboard](docs/screenshots/parent.png)
![Kid chat](docs/screenshots/kid-chat.png)
![Daily summary](docs/screenshots/summary.png)

> The hosted version is invite-only, so screenshots are included above. You can run your own copy with the steps below.

## Features

- **Socratic tutor** built on the Claude API. It sees the kid's age, grade and the day's homework, works out which assignment a question belongs to (and asks if it is unclear), and steers back to homework if the chat drifts.
- **One chat per kid per day** covering all of that day's homework, across subjects. Kids don't have to switch between chats.
- **Daily parent summary**: what they worked on, what went well, where they struggled, a suggested next step, and which assignments weren't touched.
- **Parent accounts** with invite-only sign-up (Clerk plus an approved-emails allowlist). Each parent only ever sees their own kids' data.
- **Kid mode** on the parent's device, locked behind a parent PIN.
- **Kid's own device, no login**: a per-kid access link (with Share and QR code) or a one-time short code (like `ABC-DEF`, valid for 15 minutes) typed at `/join`.
- **Safeguards**: a daily message cap per kid, rate limiting on code attempts, and kid links that can be replaced or turned off at any time.

## How it works

```mermaid
flowchart LR
  B[Browser] --> F[Next.js front end]
  F -->|session token| A[FastAPI backend]
  A --> D[(PostgreSQL)]
  A --> C[Claude API]
  F --> L[Clerk sign-in]
  A -->|verifies token| L
```

## Tech stack

- **Front end:** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Clerk, react-markdown
- **Backend:** Python, FastAPI, SQLAlchemy 2, Alembic, Pydantic, Anthropic SDK
- **Database:** PostgreSQL (pgvector image, vector search not used yet)
- **Hosting:** Vercel (front end), Render (backend, Docker), Neon (database)
- **Local development:** Docker Compose

## Design notes

- **Per-kid access tokens are stored hashed.** The link is shown once; only a SHA-256 hash is saved, so a database leak doesn't expose working links. Creating a new link or redeeming a short code replaces the old one.
- **One chat per kid per day.** Younger kids can't be relied on to pick the right chat, so the tutor works out which assignment a question is about instead.
- **Dates come from the browser's local day**, with a server fallback, and the server refuses chat dates more than a day from its own date so the daily cap can't be bypassed.
- **Migrations run at container start** (`alembic upgrade head`), so deploys apply schema changes automatically.

## Run it locally

You need Docker Desktop, Node.js 20 or later, a free [Clerk](https://clerk.com) application (development instance, invite-only), and an [Anthropic API key](https://console.anthropic.com).

1. Clone the repo and copy the example settings files:
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env.local
   ```
2. Fill in the values: your Clerk keys, your Anthropic key, and a password in the root `.env` (also use it in `DATABASE_URL`, if you run alembic from your own machine).
3. Start the database and backend:
   ```bash
   docker compose up -d db backend
   ```
4. Start the front end:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. Add your email to the allowlist, then sign in at http://localhost:3000:
   ```bash
   docker compose exec db psql -U wayfinder -d wayfinder -c "INSERT INTO approved_emails (email) VALUES ('you@example.com');"
   ```

## Deploying

The same code runs on Vercel, Render and Neon. Set the backend's `DATABASE_URL`, `ANTHROPIC_API_KEY`, `CLERK_SECRET_KEY`, `PORT=8000` and `ALLOWED_ORIGINS` (the front end's address, no trailing slash) on the host, and set `NEXT_PUBLIC_API_URL` plus the Clerk keys on the front end.

## Limitations and next steps

- Uses Clerk development keys; production keys need a custom domain.
- Kid mode on the parent's device is a browser-side lock, not a security boundary.
- No PIN lockout after repeated wrong attempts yet.
- The join-code attempt limit is in memory, per process.
- This is a prototype built for family use. It stores kids' chat messages, so anyone deploying it for other families should review children's privacy rules (such as COPPA) and their AI provider's policy for apps serving minors first.

## License

MIT, see [LICENSE](LICENSE).