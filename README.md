# ZoeTube

**A parent-curated, safe YouTube experience for kids.**

ZoeTube is a self-hostable, mobile-first web app that turns YouTube into a walled garden you control. A parent signs in, approves specific videos, and hands the device to a child knowing they can only watch what was explicitly allowed — no recommendations, no autoplay rabbit holes, no search into the wider internet.

> ⚠️ ZoeTube constrains browsing **inside the app**, not the whole device. On an unrestricted device a child can still leave ZoeTube and open the real YouTube. Pair it with your OS/device parental controls for a complete setup.

---

## Table of Contents

- [Why ZoeTube](#why-zoetube)
- [Features](#features)
- [How It Works](#how-it-works)
- [Tech Stack](#tech-stack)
- [Quick Start (Local)](#quick-start-local)
- [Run with Docker](#run-with-docker)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [Development](#development)
- [Security & Privacy](#security--privacy)
- [Limitations](#limitations)
- [License](#license)

---

## Why ZoeTube

Mainstream "kids" video apps still optimize for watch time: endless autoplay, an algorithm that surfaces whatever keeps a child glued to the screen, and a search box that opens the whole internet. ZoeTube takes the opposite approach — **nothing plays unless a parent approved it first.** You build the library; your child plays inside it.

## Features

- 👨‍👩‍👧 **Multiple children** — separate profiles, each with their own avatar, theme, playlists, and limits.
- ✅ **Parent-approved playlists** — curate exactly which videos a child can watch. Add videos manually, in bulk, or reorder them freely.
- 🤖 **AI-assisted discovery** — describe what you're looking for and ZoeTube uses the YouTube Data API plus an LLM to surface candidate videos for you to approve. You always have the final say.
- 🔒 **Locked child mode** — launch a playlist and the app enters a constrained player. Exiting requires a separate **4-digit passcode**, so the device stays safe even in little hands.
- ⏱️ **Daily watch-time limits** — set a per-child daily cap with a configurable end-of-time behavior (e.g. a gentle repeating sound).
- 📊 **Watch statistics** — see what was actually watched and for how long, with thumbnail previews.
- 🎬 **Kid-friendly player** — next/previous, play/pause, seek, volume, and swipe-up playlist browsing. Playback starts on a random approved video, advances sequentially, and loops.
- 📱 **Installable PWA** — add it to a phone or tablet home screen for an app-like, full-screen, landscape-locked experience.

## How It Works

1. **First run** creates a single household, the parent account, and a 4-digit passcode.
2. **The parent logs in** with email + password and lands on the dashboard.
3. **The parent curates** one or more playlists per child — adding videos manually or via AI-assisted search.
4. **Child mode launches** from a chosen playlist into the locked player.
5. **Exiting child mode** requires the 4-digit passcode — the only gate the child can't pass.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js (App Router) + React 19 |
| Styling | Tailwind CSS 4 |
| Language | TypeScript |
| Database | PostgreSQL 17 |
| ORM / migrations | Drizzle ORM + drizzle-kit |
| Auth | Email/password with Argon2 hashing (`@node-rs/argon2`) |
| Video | YouTube Data API + YouTube IFrame Player API |
| AI search | OpenAI SDK |
| Testing | Vitest, Testing Library, Playwright |

## Quick Start (Local)

**Prerequisites:** Node.js, npm, and a running PostgreSQL 17 instance.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
# then edit .env.local — at minimum set DATABASE_URL (or the POSTGRES_* vars) and YOUTUBE_API_KEY

# 3. Apply the database schema
npm run db:push

# 4. Start the dev server
npm run dev
```

Open **http://localhost:3000** and follow the first-run setup to create your household, parent account, and passcode.

## Run with Docker

Docker Compose can run both PostgreSQL and the app for you — no local Postgres needed.

```bash
# 1. Configure environment
cp .env.docker.example .env.docker
# then edit .env.docker — set YOUTUBE_API_KEY and change POSTGRES_PASSWORD

# 2a. Development (hot reload via Compose watch)
npm run docker:dev:build

# 2b. Or a production-style stack
npm run docker:prod:build
```

Open **http://localhost:3000**. The app container waits for Postgres, applies the schema, and then starts.

Handy dev commands:

| Command | Action |
| --- | --- |
| `npm run docker:dev` | Start existing dev containers |
| `npm run docker:dev:build` | Rebuild and start dev containers |
| `npm run docker:dev:down` | Stop dev containers |
| `npm run docker:dev:reset` | Stop and delete dev volumes |
| `npm run docker:dev:logs` | Tail logs |
| `npm run docker:dev:shell` | Open a shell in the app container |

> The Docker dev database is **not** published to the host, so it won't collide with a native Postgres on port `5432`. The app is still served on `http://localhost:3000`, so stop any other process using that port first.

## Configuration

Copy `.env.example` to `.env.local` (or `.env.docker.example` to `.env.docker` for Docker) and set:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | ✅ * | — | Full Postgres connection string. |
| `POSTGRES_HOST` / `POSTGRES_PORT` / `POSTGRES_DATABASE` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | ✅ * | — | Alternative to `DATABASE_URL` — set these individually instead. |
| `YOUTUBE_API_KEY` | ✅ | — | YouTube Data API v3 key, used for search and video metadata. |
| `OPENAI_API_KEY` | optional | — | Enables AI-assisted video discovery. |
| `OPENAI_MODEL` | optional | `gpt-5-nano` | Model used for AI search. |
| `SESSION_TTL_DAYS` | optional | `30` | Parent login session lifetime. |
| `PASSCODE_SESSION_MINUTES` | optional | `15` | How long a passcode unlock stays valid. |

\* Provide **either** `DATABASE_URL` **or** the separate `POSTGRES_*` variables.

> 🔐 The example files ship with a placeholder Postgres password (`zoetube_write_password`). **Change it** before any non-local deployment.

## Deployment

ZoeTube runs anywhere that can host a Next.js app plus PostgreSQL.

**Render** (or similar): the web service needs Postgres connection details at runtime — set either `DATABASE_URL` or the separate `POSTGRES_*` variables. Render's managed Postgres provides a `DATABASE_URL` you can use directly. The schema is applied on startup via `npm run db:push`.

## Development

```bash
npm run dev          # Start the dev server
npm test             # Unit + component tests (Vitest)
npm run e2e          # End-to-end tests (Playwright)
npm run lint         # ESLint
npx tsc --noEmit     # Type-check
npm run build        # Production build
```

**Database tooling:**

```bash
npm run db:generate  # Generate SQL migrations from the Drizzle schema
npm run db:push      # Apply the schema to Postgres
npm run db:studio    # Open Drizzle Studio
```

**VS Code:** launch configs are included (`ZoeTube: debug full stack`, `debug server only`, and `attach browser to localhost:3000`). Make sure `.env.local` exists and Postgres is running, then start a config from the Run and Debug panel.

## Security & Privacy

- **Passwords are hashed** with Argon2; passcodes gate exit from child mode.
- **Self-hosted by design** — your data lives in your own PostgreSQL database. ZoeTube doesn't phone home.
- **Bring your own keys** — YouTube and OpenAI API keys are read from environment variables and are never committed to the repo. Configure them locally or in your host's secret manager.
- **Never commit `.env*` files** with real credentials — they're already gitignored.

## Limitations

- ZoeTube restricts browsing **within the app**, not across the device. Combine it with OS-level parental controls for full coverage.
- PWA support is for installable, app-like behavior — **offline YouTube playback is intentionally not supported.**
- Designed around a single household per deployment.

## License

Released under the [MIT License](LICENSE).
