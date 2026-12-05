@AGENTS.md

# PIXIQ

An entertainment site of short games in Next.js 16 (App Router, Turbopack; Cache Components off until OpenNext supports them on Cloudflare), React 19, Tailwind 4 and Motion. The site is Guess-only: Guess the Face, Country, Object, Animal, Food and Brand, plus the Pixiq Daily of 6 (`/daily`) and live rooms. Daily Games, Music & TV and Sports were removed in December 2026. Section metadata lives in `src/features/sections.ts`, and each section's games live in `src/features/<section>/`. The README covers scripts, the photo pipeline and the project structure.

## Standing rules

- **Original games only.** You may build games in a known genre or with familiar mechanics. Never recreate a specific existing game or show: not its name, branding, art, fonts, colour scheme or levels.
- **No backend or infrastructure until it's needed.** Keep things browser-side and in static data where possible. The Guess engine's SQLite database (`data/guess.db`) is the exception that already exists.
- **Check AI-drafted facts before launch.** AI-drafted content (for example animal regions and extra names) must be checked. The README lists what's outstanding.
- **Public figures only in photo games.** Never include private individuals, "viral" people or minors.
- **Credentials:** keys go in `.env.local` (git-ignored). Never handle or type in secrets; the user creates accounts and keys themselves.
- **Approval at milestones.** Plan bigger features first, and build only after the user agrees.
- **Git:** commit, merge or push only when the user asks. Work on a feature branch; `main` is fast-forwarded and pushed on request. End commit messages with the Co-Authored-By line.
- **Going live:** nothing goes live and nothing is deployed without the user's explicit yes. The Guess people photos (`public/faces/`) are git-ignored and must reach Cloudflare R2 first.
- **GitHub is the source of truth.** This folder is local and not backed up by OneDrive. At each finished milestone (checks passing), suggest committing and pushing the working branch so nothing important lives only on this laptop.
- **Parallel sessions:** when two sessions write code at the same time, give each its own git worktree and branch, then merge. Two sessions must never edit this folder at the same time.
- **Local-only data:** `public/faces/` (photos), `data/` (the Guess SQLite database and photo-check output) and `.env.local` are git-ignored and exist only on this machine. Photos are backed up by uploading them to R2 (`npm run faces:upload`); the database moves to hosted D1 or Turso at launch.

## Working conventions

- Pure game rules go in `logic.ts` files, with `logic.test.ts` beside them (Node's test runner, relative `.ts` imports). UI goes in `components/`.
- Before calling work done, run `npm run check` (lint, typecheck, tests, build) and test in the browser with the `playground-dev` launch config (port 3000).
- Hosting is Cloudflare Workers on the free plan via OpenNext (README, "Going live on Cloudflare"). Keep each request well under 10 ms of CPU: the Guess library is held in memory, only learning goes to D1. Deploys run from the laptop (`npm run cf:deploy`), because the photo checks live in `data/guess.db`.
- The Pixiq Daily uses `puzzleNumberFor` from `src/lib/daily.ts`. Puzzle #1 is 2026-11-24.
- Self-hosted fonts in `src/app/fonts` (OFL licences included). Don't use `next/font/google`.

## Direction

- The "Guess the X" games are meant to be the site's signature: separate sections for celebrities, athletes, YouTubers, anime, food, objects, countries and brands. Each needs a huge library with many combinable filters so any niche works, rare and varied picks, and a difficulty that depends on the chosen filters rather than one global number.
