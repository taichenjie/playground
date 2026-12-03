# Pixiq

*Games. Trivia. Challenges.*

An entertainment website with four sections: **Daily Games**, **Music & TV**, **Sports** and **Casino** (virtual chips only, never real money).

This is **milestone 1: the website shell**. It has a branded homepage, shared navigation, a "Today" featured strip, four section cards and a placeholder landing page for each section. No games are playable yet, and there is no backend, database or login.

> The site is called Pixiq; the tagline is a working name. The visual style is "arcade sticker-book": warm paper, thick ink outlines, hard shadows, flat colours and lots of motion. See [Changing the brand and style](#changing-the-brand-and-style).

## Requirements

- Node.js 20.9 or newer (built and tested with Node 26)
- npm (comes with Node)

## Getting started

```bash
npm install      # install dependencies (first time only)
npm run dev      # start the dev server at http://localhost:3000
```

## Scripts

| Command             | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Dev server with hot reload on http://localhost:3000 |
| `npm run phone`     | Dev server plus a private Cloudflare link to open it on a phone from anywhere (see Phone link) |
| `npm run rooms`     | Live rooms server on port 8787 (run beside `dev`; see Live rooms) |
| `npm run lint`      | ESLint (Next.js core-web-vitals + TypeScript rules)  |
| `npm run typecheck` | Generates route types, then runs `tsc --noEmit`      |
| `npm run build`     | Production build                                     |
| `npm run start`     | Serves the production build (run `build` first)      |
| `npm run test`      | Unit tests (Node's built-in test runner)             |
| `npm run words`     | Regenerates the Word Guess dictionary from `answers.ts` + `word-list` |
| `npm run check`     | Lint, type-check, test and build in one go           |
| `npm run faces`     | Builds the people photo set for Guess the Celebrity and Guess the Athlete (see below) |
| `npm run faces:upload` | Copies new people and country photos to Cloudflare R2 |
| `npm run countries` | Builds the Guess the Country photo set (see below)   |
| `npm run objects` | Builds the Guess the Object photo set (see below)   |
| `npm run animals` | Builds the Guess the Animal list and photo set (see below) |
| `npm run foods:import` | Imports the Guess the Food library from Wikidata (see below) |
| `npm run foods`     | Builds the Guess the Food photo set (see below)      |
| `npm run brands:import` | Imports the Guess the Brand list and teams from Wikidata (see below) |
| `npm run brands`    | Builds the Guess the Brand logos and product photos (see below) |

## People photos (Guess the Celebrity, Athlete and YouTuber)

Faces come from Wikidata (each person's own portrait image) and Wikimedia
Commons, keeping only photos whose licence allows reuse with credit. Every
photo's credit is stored in `src/features/whos-that/faces.json` and shown in
the game. People come from two lists:

- `scripts/faces-roster.ts`: hand-picked people (English Wikipedia titles).
- `scripts/people-import.json`: whole niches pulled from Wikidata by
  `npm run people:import`, using the niche list in `scripts/people-niches.ts`
  (everyone who played in a league, members of K-pop groups, singers from a
  country, YouTubers…), ranked by fame (the number of language Wikipedias
  with an article on them).

Both lists get their level from how often their English Wikipedia article
is read (average daily views over 60 days, from `npm run views`): 5,000+ a day
is Easy (2,000+ for someone in 100+ language Wikipedias, since English views
undercount stars known mostly elsewhere), 400+ Medium, the rest Hard. That tracks who is famous now, where the
number of language Wikipedias overrates historical figures. Without views
(no English article, or not fetched yet) it falls back to fame: 100+
language Wikipedias is Easy, 50+ Medium. People in fewer than 40 language
Wikipedias are tagged with their home region instead of Global.

`npm run views` (a few minutes; run it on the laptop, then commit
`src/features/guess/views.json`) fetches the views for faces, animals, foods
and brands, and prints how many faces land on each level so the cut points in
`src/features/guess/levels.ts` can be tuned. Rerun it every month or two. Unfiltered play (Mix and the Daily Ten) uses
Easy and Medium only; any filter shows everyone who matches (see Levels and
regions under Guess engine).

Every import leaves out people under 18, people without a known birth date,
and adult-film performers. Each niche's Wikidata ids are checked against
their labels before anything is pulled.

1. `npm run people:import` runs the niches (5 to 40 minutes: the Wikidata
   query service is slow and rate-limited). Add `-- --only nba,tennis` to
   rerun some niches. Or add hand-picked people to `faces-roster.ts`.
2. `npm run faces` looks everyone up, saves compressed WebP photos to
   `public/faces/` (not committed), works out the filter tags (team, league,
   position, decades played, group, genre, gender) and updates `faces.json`.
   Re-running only fetches new people. `-- --max 50` stops after 50 new
   photos; `-- --repair` downloads any photo missing from `public/faces/`
   again.
3. `npm run photos:check` runs the automatic photo checks (size, blur, one
   clear face). Photos that pass play at once; the rest wait.
4. Open http://localhost:3000/guess/review while `npm run dev` runs to look
   at anything the checks flagged.
5. `npm run faces:upload` copies new photos to Cloudflare R2.

### Setting up Cloudflare R2 (one time)

1. In the Cloudflare dashboard, open **R2** and create a bucket (for example
   `playground-faces`).
2. Give it a public address: **Settings → Custom Domains**, add a subdomain
   you own (for example `faces.yourdomain.com`). The `r2.dev` address works
   for testing but is rate-limited and not meant for production.
3. **R2 → Manage API tokens → Create API token** with *Object Read & Write*,
   limited to that bucket.
4. Create `.env.local` in the project root (it is git-ignored):

   ```
   R2_ACCOUNT_ID=...
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_BUCKET=playground-faces
   NEXT_PUBLIC_FACES_BASE_URL=https://faces.yourdomain.com
   ```

5. Run `npm run faces:upload`, then set `NEXT_PUBLIC_FACES_BASE_URL` in the
   hosting provider's environment variables too. Without it, photos are served
   from `public/faces/`.

Photo keys include a hash of the image, so they can be cached forever; a
replaced photo gets a new key.

## Country photos (Guess the Country)

Each country is played as a ladder of four photos, hardest first: a street
or nature scene, then food or culture, then a landmark, then its flag, map or
banknote. A new photo joins every 6 seconds (or sooner with "Next photo"), and
the earlier you answer the more it scores (250, 190, 140, 100). Mix and the
Daily Ten use the 50 well-known countries in
`src/features/country/countries.ts` (20 of them Easy, the rest Medium);
"Geography nerd" (Hard) plays the other 147, and picking a continent plays all
of its countries. Easy also shows the continent with the last photo.

1. `npm run countries` (or `npm run countries -- JP FR` for some, `-- --known`
   for the 50 well-known, `-- --dry-run` to preview) finds photos through
   Wikidata and Wikimedia Commons: about 35 per well-known country (8 street,
   6 nature, 6 food, 6 culture, 6 landmark, flag, map, money) and about 15 for
   the rest. Things shared by two countries (Niagara Falls, the euro) are
   skipped. Only freely licensed files are kept, with their credit, and each
   photo goes through the automatic checks plus a "no stranger's portrait"
   check. Photos go to `public/countries/` (not committed) and their details
   to `src/features/country/photos.json`. Re-running fills what's missing.
2. Players can report a bad photo; three reports take it out of play.
   Setting a photo's `status` to `"rejected"` in `photos.json` removes it for good.
3. `npm run faces:upload` copies new country photos to R2 as well.

Commons rate-limits cloud machines, so run it on your own computer.

## Object photos (Guess the Object)

Each photo starts 4.5× zoomed in on its most detailed patch and pulls back in
four steps over 20 seconds (or sooner with "Zoom out"); the closer the view you
answer on, the more it scores (250, 190, 140, 100). The 1,275 objects live in
`src/features/object/objects.ts` with their other names, in 36 categories and 6
themes (`categories.ts`). The first 8 everyday things of each category are
Easy, the other everyday things Medium and the odd ones Hard.

1. `npm run objects` (or `npm run objects -- kitchen tools` for some categories,
   `-- --limit 20` for a few, `-- --dry-run` to preview, `-- --titles` to check
   every Wikipedia title) finds 3 photos per object from its Wikipedia article,
   Wikidata item and Commons category. Only freely licensed files at least 600px
   on the short side are kept, with their credit, after the automatic checks and
   a "no person as the subject" check. Photos go to `public/objects/` (not
   committed) and their details to `src/features/object/photos.json`.
   Re-running fills what's missing. A full run takes a few hours.
2. Look through them at `/guess/review/objects` (development only): each photo
   shows the close-up the round starts on. Reject anything that isn't clearly
   the named thing.
3. `npm run faces:upload` copies new object photos to R2 as well.

Commons rate-limits cloud machines, so run it on your own computer.

## Animal photos (Guess the Animal)

Each photo starts 5× zoomed in on its most detailed patch (fur, feathers, an
eye) and pulls back smoothly to the whole photo over 6 seconds; the faster the
answer, the more it scores. The 1,154 animals are listed in
`src/features/animal/roster.ts` in 35 categories under 6 themes, with where
they live and the extra names players may type ("elephant", "penguin"). Dog
and cat breeds only play when their category is picked; "Baby animals" plays
photos of young ones.

1. `npm run animals -- --list` finds every animal on Wikidata (other English
   names, scientific name, and fame, which seeds the difficulty) and writes
   `src/features/animal/animals.json`. This step works anywhere.
2. `npm run animals` then fetches up to 4 photos and 1 baby photo per animal
   from Commons (its Wikidata picture first, then Commons quality and
   featured pictures of it, then any photo of it). Only freely licensed files
   are kept, with their credit, after the automatic checks and a "no person as
   the subject" check. `-- --limit 20` does a few, `-- Lion "Red panda"`
   chosen ones, `-- --dry-run` previews. Photos go to `public/animals/` (not
   committed) and their details to `src/features/animal/photos.json`.
   Re-running fills what's missing.
3. `npm run faces:upload` copies new animal photos to R2 as well.

Commons rate-limits cloud machines, so run step 2 on your own computer.

## Food library and photos (Guess the Food)

One clear photo is shown straight away; the faster the answer, the more it
scores. Answers are typed: the English name, a local name or spelling
(pho or phở), singular or plural, with small typos forgiven.

The game never asks or shows where a food comes from. Cuisine is only a
filter, and only for clearly owned, globally known cuisines (Japanese, Thai,
Italian…); a dish two countries share or dispute only gets the broad region
(Asian, Southeast Asian, European), or nothing if the claims cross regions.
The tag a hint gives and the reveal shows is the food's category alone
("Noodle dish", "Dessert").

Filters: eight type themes (Dishes; Snacks & bites; Desserts & sweets;
Drinks; Fruits; Vegetables & herbs; Spices, sauces & ingredients; Seafood &
meat cuts) that open to 48 categories, plus cuisine. Levels come from fame
(see Levels and regions below); Hard is called "Food nerd".

1. `npm run foods:import` reads `scripts/food-catalog.ts` (which Wikidata
   classes feed each category, how many to keep) and writes
   `src/features/food/foods.json`: each food's name, accepted names, category,
   cuisine tags and fame (Wikidata sitelinks). Brands and products are left
   out. Review the file before launch: drop anything odd or too vague, fix a
   name, and keep the cuisine rule above.
2. `npm run foods` (or `-- --first 20` for a quick sample, `-- --category
   noodles,tea`, `-- Q11425` for one food, `-- --dry-run`) takes each food's
   Wikidata picture and photos from its Commons category, up to four per food.
   Only freely licensed files are kept, with their credit; drawings, maps,
   packaging and menus are skipped by name, and each photo goes through the
   automatic checks plus a "no person as the subject" check. Photos go to
   `public/foods/` (not committed) and their details to
   `src/features/food/photos.json`. Re-running fills what's missing.
3. Players can report a bad photo; three reports take it out of play.
   Setting a photo's `status` to `"rejected"` in `photos.json` removes it for good.
4. `npm run faces:upload` copies new food photos to R2 as well.

Commons sometimes rate-limits cloud machines; if it does, run it on your own
computer.

## Brands and logos (Guess the Brand)

Two kinds of clue: a product photo that zooms out in four steps, or a logo
that's uncovered tile by tile (never stretched, blurred or recoloured). You
type the brand or team; nicknames count. Six themes (Food & drink, Fashion &
beauty, Tech & gadgets, Cars & travel, Shops & services, Sports teams) open to
26 categories, plus region (Japanese, South Korean, American, European,
Southeast Asian), league and "products only / logos only". Levels come from
fame (see Levels and regions below); Hard is called "Brand nerd".

Image rules (cj, 2026-12-02): no alcohol or tobacco brands; logos and crests
only from Wikimedia Commons, which keeps only logos that are freely licensed
or too simple to copyright. A club whose crest isn't on Commons (most Premier
League and La Liga clubs) is left out. Never use photos from brand sites or
Google, and never AI or hand-drawn copies of logos. Before launch the site
needs a footer line ("Brand names and logos belong to their owners. Not
affiliated with or endorsed by any brand.") and a takedown contact.

1. `npm run brands:import` finds every brand in `scripts/brand-catalog.ts` on
   Wikidata by its English Wikipedia title, plus every team with a Commons
   logo in the leagues in `src/features/brand/categories.ts`, and writes
   `src/features/brand/brands.json` (names, categories, region, fame, logo
   files, pictures). It lists titles it couldn't find; fix them in the catalog.
2. `npm run brands` (or `-- --first 30`, `-- --category cars,airlines`,
   `-- --logos-only`, `-- --dry-run`) draws each logo flat on white and takes
   up to three product photos per brand from its Wikidata picture and Commons
   category, keeping only freely licensed files whose name names the brand,
   skipping logos, shops, adverts and buildings by name, and running the photo
   and "no person as the subject" checks. Files go to `public/brands/` (not
   committed), details to `src/features/brand/photos.json`.
3. `npm run faces:upload` copies them to R2 as well.

## Games

### Word Guess — `/daily-games/word-guess`

Find the hidden five-letter word in six guesses. One shared puzzle per day (puzzle #1 = 24 Nov 2026, changes at local midnight).

- Code: `src/features/daily-games/word-guess/`. Rules live in `logic.ts` (pure, unit-tested in `logic.test.ts`); UI in `components/`.
- Answers: hand-written list in `answers.ts`. **Only append** — inserting or removing words changes every future day's answer.
- Valid guesses: generated into `valid-guesses.ts` from the MIT-licensed [`word-list`](https://github.com/sindresorhus/word-list) package. Run `npm run words` after editing answers.
- Progress, stats and streaks are saved in the browser's localStorage (no account needed).

### All games

| Section | Game | Route | Type |
| --- | --- | --- | --- |
| Guess | Guess the Celebrity: name the face as the photo sharpens | `/guess/celebrity` | Daily Ten + free play |
| Guess | Guess the Athlete: filter by sport, league, club, position, decade | `/guess/athlete` | Daily Ten + free play |
| Guess | Guess the YouTuber | `/guess/youtuber` | Daily Ten + free play |
| Guess | Guess the Country: four photos per country, hardest first | `/guess/country` | Daily Ten + free play |
| Guess | Guess the Object: one photo zooming out in four steps | `/guess/object` | Daily Ten + free play |
| Guess | Guess the Animal: one photo zooming out from a close-up | `/guess/animal` | Daily Ten + free play |
| Guess | Guess the Food: one clear photo, name it fast | `/guess/food` | Daily Ten + free play |
| Daily Games | Word Guess | `/daily-games/word-guess` | Daily |
| Daily Games | Sense Check — five perception tests | `/daily-games/sense-check` | Daily |
| Music & TV | Guess the Song — progressive text clues | `/music-tv/guess-the-song` | Daily |
| Music & TV | Four by Four — find four groups of four | `/music-tv/four-by-four` | Daily |
| Sports | Guess the Player | `/sports/guess-the-player` | Daily |
| Sports | Mystery Career — name the player from their clubs | `/sports/mystery-career` | Daily |
| Casino | Blackjack — Resorts World Sentosa rules, skill rating, strategy chart | `/casino/blackjack` | Unlimited |
| Casino | Texas Hold’em — no-limit cash game vs bots (2–9 players, 4 difficulties) | `/casino/poker` | Unlimited |

Shared pieces: `src/lib/daily.ts` (puzzle numbering, seeded shuffles, streaks), `src/features/shared/clue-game/` (engine + screen for the three clue games), `src/features/casino/` (cards, economy, chip stacks). Casino games share one persistent **virtual** bankroll (start 1,000; +100 the day after going broke) and five leagues (Bronze → Diamond) with rising table limits. Chips have no monetary value and are never sold.

### Fact-checked content

These were drafted with AI assistance and checked against public sources on 2026-12-02 (all entries now `verified: true`). New entries start as `verified: false` and must be checked before launch:

- `src/features/music-tv/guess-the-song/songs.ts` — 42 songs, clue facts (no lyrics or audio).
- `src/features/music-tv/four-by-four/puzzles.ts` — 8 puzzles; every item belongs to exactly one group.
- `src/features/sports/players.ts` — 26 players: careers, positions, birth years, facts. Careers of active players (e.g. LeBron James) need rechecking when they move.

Not yet checked (AI-drafted):

- `src/features/animal/roster.ts` — where each animal lives (regions) and the extra accepted names. Names and fame come from Wikidata.

Data files are append-only: inserting or removing entries changes every future day's puzzle.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router) with React 19
- TypeScript (strict)
- Tailwind CSS 4
- [Motion](https://motion.dev) for springs, drag, layout and scroll-linked animation
- Fonts via `next/font`: Archivo (variable weight + width), Bungee (display) and Space Mono

No other runtime dependencies. shadcn/ui isn't installed yet; it can be added once a game needs dialogs, toasts or similar components.

## Project structure

```text
src/
├── app/                      # Routes (App Router)
│   ├── layout.tsx            # Root layout: fonts, header, footer, metadata
│   ├── page.tsx              # Homepage
│   ├── not-found.tsx         # 404 page
│   ├── template.tsx          # Colour-curtain page transition
│   ├── globals.css           # Tailwind import and design tokens
│   ├── daily-games/page.tsx  # Section placeholder pages
│   ├── music-tv/page.tsx
│   ├── sports/page.tsx
│   └── casino/page.tsx
├── components/
│   ├── layout/               # Footer, shared section landing template
│   ├── navigation/           # Site header + mobile menu
│   ├── home/                 # Hero, toy box, tickers, countdown
│   ├── motion/               # Reusable animation building blocks
│   ├── scenes/               # Looping illustration per section
│   └── ui/                   # Logo, cards, section icons
├── config/
│   └── site.ts               # Brand name, tagline, description
└── features/
    ├── sections.ts           # The four sections: copy, planned formats, accent colours
    └── featured.ts           # Games shown in the homepage "Today" strip
```

The header, footer, homepage cards and section pages are all generated from `src/features/sections.ts`, so the four sections stay consistent.

## Changing the brand and style

- **Name / tagline / description:** edit `src/config/site.ts`.
- **Colours and fonts:** the design tokens (`paper`, `ink`, `pop`, and one colour per section) plus the `brut`, `press`, `wide` and `dots` utilities are in `src/app/globals.css`. Fonts are set in `src/app/layout.tsx`.
- **Section accent colours:** each section's `accent` (class names and a hex value for JS animation) is in `src/features/sections.ts`. Keep the hex in sync with `globals.css`.

## Animation

Reusable pieces live in `src/components/motion/`:

| Component | Effect |
| --- | --- |
| `ProximityText` | Headline letters swell (weight + width) as the mouse approaches; words drop in on load |
| `Marquee` | Endless ticker that speeds up with scroll and reverses when you scroll up |
| `Tilt` | 3D tilt toward the mouse with a moving highlight |
| `Magnetic` | Element is pulled toward the mouse |
| `Reveal` / `Stamp` | Spring in on scroll / rubber-stamp slam |
| `FlapText` | Split-flap departure-board characters |
| `BurstLayer` | Confetti on click for any element with `data-burst` |
| `Cursor` | Trailing ring that swells over clickable things (mouse only) |
| `ScrollProgress` | Four-colour reading progress bar |

The homepage also has a draggable toy box (`src/components/home/toy-box.tsx`) and every section has a looping scene (`src/components/scenes/section-scene.tsx`).

All motion respects the operating system "reduce motion" setting.

## Adding the first game

A suggested pattern, to be confirmed when the first game is chosen:

1. Put the game logic and components in `src/features/<section>/<game>/`.
2. Add a route such as `src/app/daily-games/<game>/page.tsx`.
3. Point the matching entry in `src/features/featured.ts` at the new route and remove `comingSoon`.
4. Show the game on its section page alongside, or in place of, the "In the works" list.

## Ground rules

- Original games, names, UI and puzzle content only. No copied branding or proprietary puzzles.
- Casino is simulated play only: virtual chips, no deposits or withdrawals, no real-money bets, no prizes.
- No backend, database, auth or infrastructure until a feature actually needs it.

## Blackjack rules source

The blackjack table implements **"Blackjack (RWS) Game Rules, Version 5"** (effective 11 June 2019), approved by Singapore's Gambling Regulatory Authority and published at gra.gov.sg → Game Rules for Casinos (RWS) → Blackjack and Pontoon Games. Rules live in `src/features/casino/blackjack/rules.ts` as data so other houses (e.g. Resorts World Genting) can be added once their rules are confirmed. Basic strategy is **computed** from those rules in `strategy.ts` (infinite-deck model, no re-split modelling), not copied from a chart.

## Texas Hold'em

`src/features/casino/poker/`:

- `evaluator.ts` — best-5-of-7 hand scoring and names.
- `engine.ts` — pure no-limit cash-game state machine (blinds, heads-up rules, minimum raises, incomplete all-ins, side pots, split pots). No UI or browser code, so it can run on a game server when multiplayer arrives. Fuzz-tested over 2,000 random hands for chip conservation.
- `bots.ts` — Chen-formula preflop + Monte Carlo equity postflop, pot odds, position, personalities; four difficulties (expert reads your tendencies).
- `session.ts` — buy-in from the bankroll; the table stack is saved after every action and returned to the bankroll if the page is closed.

## Guess engine (shared by every "Guess the X" section)

Code lives in `src/lib/guess/`:

- `judge.ts`: typed-answer checking with typo tolerance.
- `scoring.ts`: speed tiers and points.
- `filters.ts`: facet filters (values OR'd within a facet, facets AND'd).
- `levels.ts`: picture levels (Easy, Medium, Hard) and region tags.
- `rating.ts`: per-photo difficulty ratings. They start from fame, then learn from every correct answer and miss.
- `quality.ts`: automatic photo checks.
- `db.ts`: the library database, including per-niche ratings.

**Sections.** A Guess section is a setup in `src/features/guess/setups.ts`: which part of the library it plays, its filters, how a round is spread out (caps such as "at most three singers"), how the photo is revealed, and its wording. Everything else is shared in `src/features/guess/`: the hub at `/guess`, one page per section at `/guess/<slug>` with its Daily Ten (own streak per section) and free play with combinable filters, the play screen, the results page and challenge links. `logic.ts` holds the pure rules (tested in `logic.test.ts`) and `server.ts` the server side behind `/api/guess/*`. Old Who's That? links redirect (see `next.config.ts`).

**Levels and regions.** Every picture in every topic has one level, Easy, Medium or Hard, and one region tag: Global (known around the world) or the region it's mostly known in (Americas, Europe, Asia, Africa, Oceania). The starting rules for every topic are in `src/features/guess/levels.ts`: Wikipedia page views for Faces; fame cut points for Animal, Food and Brand; the photo kind for Country (a flag is the country's own level, a dish one step harder, a street scene two); the order of each category's list for Object. Each picture's tags are stored in the database (`level` and `reach` on `clues`).

- **Play.** The difficulty choice is Mix (the default), Easy, Medium or Hard. Easy, Medium and Hard play only that level. Mix plays Easy and Medium until the player picks any filter, which opens every level. With no filter picked, a round also leans to the player's home region (from the browser's time zone, never stored or put in links): Global pictures plus their own region's. Region themes (Korea, Japanese food…) are ordinary filters. A narrowing that would leave fewer than 30 answers is skipped, so small sections still fill their rounds.
- **Daily.** With no filters and no home region, the Daily Ten is Easy and Medium Global pictures. The site-wide Daily (to come) may use only landmark, flag and map photos from Guess the Country (`DAILY_COUNTRY_KINDS`).
- **Hand checks (optional).** `src/features/guess/levels.json` (committed) holds hand-checked tags by answer id; they win over the rules. While `npm run dev` runs, http://localhost:3000/guess/review/levels shows the Global Faces that start Easy or Medium, one at a time, best known first, sized for a phone (open it from a phone on the same Wi-Fi at the laptop's local address, port 3000). Swipe right for Easy, up for Medium, left for Hard, or tap the buttons; each answer saves at once. Skip keeps the automatic level (skips are remembered on that device), and Undo takes back the last one.
- **Later.** Once there are real plays, how often people get a picture right (its rating, in `rating.ts`) can move it up or down a level.

**Challenge links.** A free-play or challenge result can be sent as a link that carries the filters, the exact clue ids (photo ids, which don't give the answers away) and the sender's score, e.g. `/guess/athlete?sport=Football&vs=id1.id2…&beat=1840`. Nothing is stored on a server.

**Niche ratings.** Every play is logged with its niche: the section and its filters, e.g. `athlete?sport=Football`. Each clue keeps a rating per niche next to its overall one. A niche's rating starts counting after 5 plays in that niche and takes over fully at 20 (`contextualRating` in `rating.ts`), so Easy and Hard inside a niche follow how that niche's players actually do.

**Database.** The library is stored in SQLite at `data/guess.db`, which is git-ignored. Change the location with `GUESS_DB_PATH`. It uses Node's built-in `node:sqlite` driver, so it needs Node 22.5 or later. The people library (`src/features/whos-that/`, which began as Who's That?) copies `faces.json` into it automatically whenever that file changes. At launch the same schema moves to hosted SQLite (Cloudflare D1 or Turso).

**Photo checks.** Run `npm run photos:check` (add `--all` to re-measure everything). It measures size, exposure and sharpness, and for people the face: exactly one, detected clearly, big enough in the square the game shows, eyes and mouth not covered (dark glasses, masks, microphones). Photos that pass go into play with no manual review; only a rejection on the review page overrides them. Run it after `npm run faces` adds photos, because new photos don't play until they're checked. Face detection uses the Human library (dev-only, with its models bundled, so nothing is fetched). To check the checks by eye, `node scripts/lib/contact-sheet.ts failed` makes contact sheets in `data/sheets/`.

**Player reports.** Players can report a photo; three reports take it out of play.

## Pixiq Daily (/daily)

One Daily across every Guess topic, the same six pictures for everyone that
day (rules in `src/features/guess-daily/logic.ts`, server in `server.ts`,
API at `/api/daily`):

- Six pictures at once, shown whole and sharp, each with its topic label: one
  famous face (Easy), four from four other topics, and a wildcard from any
  topic. Global pictures only, exactly one Hard, ordered easy to hard. Country
  plays only its landmark, flag and map photos. Car joins once it exists.
- Within a topic and level, pictures play in a fixed shuffled order, one step
  a day, so nothing repeats until that whole list has played.
- A typed box per picture with letter blanks in the answer's shape; 3 tries,
  each wrong try showing Wordle-style letter colours (green letters fill the
  blanks). Surnames and small typos count (the usual Guess judging).
- Two minutes; auto-submits at 0:00, Done finishes early. Clock and tries are
  kept in the browser (honour system); answers stay on the server until the end.
- Results are a focus rating (Pin sharp, Sharp, Soft focus, Blurry, Lens cap
  on), the six pictures with misses blurred (tap for the answer, your tries
  and the photo credit), a share line with squares, and the player's own
  streak and best. No other players' scores are stored.
- Themed days (Football Friday first) hook in through `THEMED_DAYS` in
  `logic.ts`; none are switched on yet.

## Phone link

`npm run phone` starts the dev server and a free Cloudflare quick tunnel, and
prints a link like `https://some-words.trycloudflare.com/?key=…`. Open it on a
phone anywhere (no shared Wi-Fi needed). The link changes each run and works
only while the command runs and the laptop is awake. The key in the link locks
the site to whoever has it (`src/proxy.ts`); the laptop itself never needs it.
Review saves go into the files on the laptop, as with `npm run dev`.

Needs `cloudflared` once: `winget install --id Cloudflare.cloudflared`, then a
new terminal. No Cloudflare account or login. Live rooms don't work over the
link yet (the rooms server isn't tunnelled).

## Live rooms (Guess: Play with friends)

Up to 8 players, each on their own phone, see the same photos at the same
moment; the fastest correct answer gets the point and the first to the target
wins (default first to 6 of 10). Solo play is unchanged and room games don't
touch solo points or streaks.

- **Rules:** `src/features/guess/room/logic.ts`, a pure state machine with
  tests beside it. The room server is the referee: it holds the answers, runs
  the clock, judges guesses with the same typo rules as solo, and allows up to
  0.3s for a slow connection.
- **Room server:** `workers/rooms`, a Cloudflare Worker with one Durable
  Object per room. Locally it runs under Wrangler with no Cloudflare account.
- **Site:** `/api/guess/room` picks a room's photos (from the Guess database)
  and hands them to the room server; `/guess/room?code=BCDF` is the room page;
  "Play with friends" in any section's free play hosts one.

To try it on the laptop, run both servers:

```bash
npm run dev      # the site, port 3000
npm run rooms    # the room server, port 8787
```

Then open a Guess section, set any filters, tap **Play with friends**, and
open the invite link on phones on the same Wi-Fi (use the laptop's network
address, e.g. `http://192.168.1.20:3000/...`, not `localhost`).

At launch the room server is deployed to Cloudflare with `ROOMS_SECRET` set on
both sides, the site gets `ROOMS_URL` (where its server reaches the rooms
server) and `NEXT_PUBLIC_ROOMS_URL` (the `wss://` address phones use).
