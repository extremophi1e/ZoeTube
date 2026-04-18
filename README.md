# ZoeTube

ZoeTube is a mobile-first Next.js web app that gives a parent a controlled YouTube playlist shell for a child. The parent logs in, unlocks protected actions with a separate 4-digit passcode, curates approved videos, and launches child mode from a selected playlist. The child can only browse within that playlist.

## Stack

- Next.js 16.2
- React 19
- Tailwind CSS 4
- TypeScript 6
- PostgreSQL 17
- Drizzle ORM
- OpenAI SDK
- YouTube Data API + YouTube IFrame Player API

## Environment

Copy `.env.example` to `.env.local` and set:

- `DATABASE_URL`
  or `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DATABASE`, `POSTGRES_USER`, `POSTGRES_PASSWORD`
- `YOUTUBE_API_KEY`
- `OPENAI_API_KEY` if you still want it available for future experiments
- `OPENAI_MODEL` if you do not want the default

## Getting Started

1. Install dependencies: `npm install`
2. Generate or update SQL migrations if needed: `npm run db:generate`
3. Push the schema to Postgres: `npm run db:push`
4. Start the app: `npm run dev`
5. Open `http://localhost:3000`

## Docker Dev Workflow

Use this if you want Docker to replace your local Postgres and local `npm run dev` process.

1. Copy `.env.docker.example` to `.env.docker`.
2. Add your `YOUTUBE_API_KEY` in `.env.docker`.
3. Start the dev stack: `npm run docker:dev:build`
4. Open `http://localhost:3000`

What this gives you:

- Postgres runs in Docker.
- Next.js runs in Docker in development mode.
- Your source files are synced into the app container with Docker Compose watch instead of a raw bind mount.
- Hot reload works when you edit files on the host machine.
- The app container waits for Postgres, runs `npm run db:push`, and then starts `next dev --turbopack`.
- `npm run docker:dev` and `npm run docker:dev:build` both run Compose in watch mode, so file syncing stays active while the dev stack is running.

Useful commands:

- Start existing dev containers: `npm run docker:dev`
- Rebuild and start dev containers: `npm run docker:dev:build`
- Stop dev containers: `npm run docker:dev:down`
- Stop and delete dev volumes: `npm run docker:dev:reset`
- Tail logs: `npm run docker:dev:logs`
- Open a shell in the app container: `npm run docker:dev:shell`
- Show running containers: `npm run docker:dev:ps`

Notes:

- The Docker dev database is not published to the host, so it will not conflict with your native Postgres service on port `5432`.
- The app is still published on `http://localhost:3000`, so stop any local Next.js process already using that port.
- If you change `package.json` or `package-lock.json`, Docker Compose watch will rebuild the app image automatically.

## Docker Production-Style Stack

1. Copy `.env.docker.example` to `.env.docker`.
2. Add your `YOUTUBE_API_KEY` in `.env.docker`.
3. Start the stack: `npm run docker:prod:build`
4. Open `http://localhost:3000`

Notes:

- The Compose stack starts both ZoeTube and Postgres 17.
- The app container waits for Postgres, runs `npm run db:push`, and then starts Next.js.
- The database is persisted in the `postgres-data` Docker volume.
- To stop the stack, use `npm run docker:prod:down`.
- To stop and delete the Postgres volume too, use `npm run docker:prod:reset`.

## VSCode Debugging

1. Open the project folder in VSCode.
2. Make sure `.env.local` exists and your local Postgres instance is running.
3. If this is a fresh checkout, run `npm install`.
4. If the schema is not in Postgres yet, run `npm run db:push`.
5. Open the Run and Debug panel in VSCode.
6. Choose `ZoeTube: debug full stack` and press `F5`.
7. If you already have `npm run dev` running in another terminal, stop it first so VSCode can start the debug session cleanly.

Useful launch options:

- `ZoeTube: debug full stack` runs `npm run dev -- --inspect` in a debug terminal and opens a debuggable browser session automatically.
- `ZoeTube: debug server only` runs `npm run dev -- --inspect` in a debug terminal and opens the app without attaching the browser debugger.
- `ZoeTube: attach browser to localhost:3000` attaches Chrome to an already-running local server.

Breakpoint tips:

- For API routes, server services, auth/session code, and other backend logic, use `ZoeTube: debug full stack` or `ZoeTube: debug server only`.
- For React components, use `ZoeTube: debug full stack` or launch the browser config after the dev server is already running.
- A client-side breakpoint can stay unbound until the page that loads that file is actually open in the browser.

## Core Flows

- First run creates the single household, parent account, and 4-digit passcode.
- Parent login uses email/password.
- The parent dashboard is always directly usable after login.
- The 4-digit passcode is only required when exiting child mode.
- Playlist launch starts on a random approved video, advances sequentially, and loops.
- Child mode supports next, previous, play/pause, seek, volume, and swipe-up playlist browsing.

## Verification

- Type-check: `npx tsc --noEmit`
- Unit/component tests: `npm test`
- Production build: `npm run build`

## Render

If you deploy ZoeTube to Render, the web service must have Postgres connection details available at runtime.

You can configure either:

- `DATABASE_URL`
- or the separate variables `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DATABASE`, `POSTGRES_USER`, `POSTGRES_PASSWORD`

Render Free supports managed Postgres, so the simplest setup is to use the Postgres `DATABASE_URL` that Render provides for that database.

## Notes

- The app constrains browsing inside ZoeTube, not the whole device. If the device itself is unrestricted, a child can still leave the app and open normal YouTube elsewhere.
- PWA support is included for installable web-app behavior, but offline YouTube playback is intentionally not supported.
