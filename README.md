# ZoeTube

ZoeTube is a mobile-first Next.js web app that gives a parent a controlled YouTube playlist shell for a child. The parent logs in, unlocks protected actions with a separate 4-digit passcode, curates approved videos, and launches child mode from a selected playlist. The child can only browse within that playlist.

## Stack

- Next.js 16.2
- React 19
- Tailwind CSS 4
- TypeScript 6
- MySQL 8.4 LTS
- Drizzle ORM
- OpenAI SDK
- YouTube Data API + YouTube IFrame Player API

## Environment

Copy `.env.example` to `.env.local` and set:

- `DATABASE_URL`
- `YOUTUBE_API_KEY`
- `OPENAI_API_KEY`
- `OPENAI_MODEL` if you do not want the default

## Getting Started

1. Install dependencies: `npm install`
2. Generate or update SQL migrations if needed: `npm run db:generate`
3. Push the schema to MySQL: `npm run db:push`
4. Start the app: `npm run dev`
5. Open `http://localhost:3000`

## Core Flows

- First run creates the single household, parent account, and 4-digit passcode.
- Parent login uses email/password.
- Passcode unlock gates playlist changes, AI search, video approval, and exiting child mode.
- Playlist launch starts on a random approved video, advances sequentially, and loops.
- Child mode supports next, previous, play/pause, seek, volume, and swipe-up playlist browsing.

## Verification

- Type-check: `npx tsc --noEmit`
- Unit/component tests: `npm test`
- Production build: `npm run build`

## Notes

- The app constrains browsing inside ZoeTube, not the whole device. If the device itself is unrestricted, a child can still leave the app and open normal YouTube elsewhere.
- PWA support is included for installable web-app behavior, but offline YouTube playback is intentionally not supported.
