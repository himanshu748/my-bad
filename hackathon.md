# Build log

- **Project:** My Bad
- **Event:** Build Break
- **What it does:** Shows you real mistakes made by AI, one at a time. You forgive it or you don't, then you see what everyone else said. Half come from public recordings of AIs at work, and the server finds the quote in the recording before a card is shown.
- **Live app:** https://fearless-vole-729.convex.site
- **Repo:** https://github.com/himanshu748/my-bad
- **Frontend:** React 19, Vite, Tailwind CSS 4, WebGL
- **Convex deployment:** https://fearless-vole-729.convex.cloud (production)
- **Components:** @convex-dev/auth (core, password, username), @photon-ai/convex, @convex-dev/rate-limiter, @convex-dev/workpool, @convex-dev/static-hosting
- **Partner stack:** convex, photon, entire, sentry, hedra (optional, off by default)
- **Convex features:** queries, mutations, actions, Node actions, HTTP actions, scheduler, cron jobs, file storage, realtime subscriptions, components
- **Auth:** Convex Auth
- **AI models:** gemini-flash-latest, gemini-flash-lite-latest as backup
- **Started:** 2026-12-22
- **Last updated:** 2026-12-23

## Partner evidence

- **Sentry:** `convex/sentry.ts` checks the signature and turns an issue alert into an incident. Resolving or reopening the issue in Sentry starts or ends probation. `src/lib/sentry.ts` and `convex/lib/report.ts` send My Bad's own errors. Not tested live yet.
- **Entire:** `convex/proof.ts` opens 14 sessions in Entire's public checkpoint store and looks for each quote. No match, no card. `convex/lib/entire.ts` reads commits, checkpoints, transcripts and Changes with a service account. `convex/lib/github.ts` reads the checkpoints Entire keeps in public repositories. CI runs this against a real public checkpoint from Entire's own repository on every push. The REST client is not tested live yet.
- **Photon:** `convex/daily.ts` plays the game by text, one mistake a day. `convex/photon.ts` and `convex/chat.ts` hold the Telegram conversation through the Photon component. `convex/cake.ts` sends the picture. Not tested live yet.
- **Hedra:** `convex/video.ts` makes a video of the apology on request, under a daily spending cap. Not tested live yet.

## Log

### 2026-12-22 - working tree

- Built the path from a signed Sentry webhook to a quoted apology in a chat, with retries, duplicate handling and storm limits.
- The search follows the text of the crashing line, since line numbers drift between a build and the repository.
- Every quote is looked up in the transcript before it is shown. Invented ones are cut and counted.
- Drew the cake once as two layers, colour and height. The browser lights it in WebGL and the server lights the same drawing for Telegram.
- Added accounts, the apology shelf, public pages with a vote and a demo that visitors can crash.

### 2026-12-22 - working tree

- Reviewed the code for security. A shared GitHub token could have opened private repositories to anyone who typed their name, so it now reads public ones only.
- The first prompt of a session was stored without scrubbing. It is scrubbed now and has a test.
- An investigation that fails five times now ends in one transaction, so an apology can't get stuck.
- 101 automated tests pass against stand-ins for the partners. Nothing has run against live partner accounts yet.

### 2026-12-22 - working tree

- Walked every flow as a new user. Setup sent people from the app to Sentry and back, so it became one field and three steps that open in order.
- Added a practice run: a real apology from a real session in your repository, marked as practice.
- On phones the answer buttons came before the apology. They come after it now.
- Added questions on the site, account settings, shelf filters, an offline notice and loading shapes.
- 16 screens pass the axe accessibility rules at three sizes and seven click-throughs pass. The tests number 112. Live partner accounts are still to come.

### 2026-12-22 - `8b80cb6`

- Published the repository. The first CI run on a real Convex backend caught a bug the stand-ins had hidden: Convex's bundler inlines `.wasm` files with a function Node 22 lacks, so the first deploy would have failed. Fixed, with a test that bundles the baker the way Convex does.
- CI now sends a signed crash to that backend and gets back an apology that names the real commit and the real AI session behind the line.
- The repository uses SHA-256 commit ids. The app only knew 40-character ones in a Sentry release, so it learned both.
- 112 tests pass. Telegram, Sentry's own webhook, Entire's REST API and Gemini are still to be tested live.

### 2026-12-23 - `41494d5`

- Deployed to production from GitHub Actions. The first try stopped before it changed anything: the deploy key couldn't read settings. The README now lists what the key must be allowed to do.
- Opened the live site as a visitor: the front page on desktop and at phone width, the demo, sign-up and the not-found page all load. The demo shop stays closed until its recorded session and Sentry webhook exist.
- Telegram, Sentry's own webhook, Entire's REST API and Gemini are still to be tested live.

### 2026-12-23 - `ae29337`

- Telegram is switched on. No real chat has used it yet.
- Every deploy now ends with one real apology on the live backend, from a public Entire session, and then removes it. The first one took 32 seconds: Gemini wrote it, both quotes were found in the session and the commit that added the line was named.
- CI walks a new person through a real browser: sign up, add a repository, get a practice apology, accept it, sign out and in, delete the account.
- Still to be tested live: a Telegram chat, Sentry's own webhook and Entire's REST API.

### 2026-12-23 - the game

- Looked at the live site as a stranger. You needed your own app, a Sentry account and a recorded session before anything happened. Nobody would get that far, so the front page is now a game that takes one tap.
- Searched about 3,600 public Entire recordings for moments when an AI admits a mistake. Kept 14 that make sense to someone who doesn't code, and added 13 from the news with a link to each source.
- The server opens each recording and looks for the quotes before a card is shown. A check on every push does the same against the real store.
- Votes are live Convex counts that start at zero. You only see them after you've answered.
- The Telegram bot plays too: say hello and it sends a mistake. It stops by itself after three days without an answer.
- Anyone can take their votes back, and the counts go down with them.
- The old version moved to `/makers`.

### 2026-12-23 - `ab918a2`

- The game is live. The deploy ended by checking the live backend: 14 of 14 recordings hold the quotes on the cards.
- Played it as a visitor at phone width: one tap votes, the count shows, a news source and a recording open, and shared links land on the right mistake.
- Took the test votes back afterwards and checked that the count had returned to zero, so every vote on the site is a visitor's.
- Still to be tested live: a Telegram chat, Sentry's own webhook and Entire's REST API.

### 2026-12-23 - correction

- The entry above first said that Gemini wrote an apology in that deploy's check. It didn't. GitHub's hourly limit on anonymous reads was used up, so the check got the plain fallback wording. The deploy before it did get one from Gemini, with both quotes found in the session.
- The game isn't affected. It reads the recordings as plain files at one fixed commit and keeps what it found.
- For the version at `/makers`, the message no longer blames your settings when GitHub is the one that's busy.

### 2026-12-23 - the silent bot

- First real Telegram chat, and the bot said nothing. Messages arrived and the game wrote its answers, but Photon refused every reply with a 401: the API key saved for the deploy isn't one it accepts. The status page only knew that a key was there.
- The deploy now asks Photon about the key first and stops if it's refused.
- Saying hello while a question is open now repeats the question, in case the first one never arrived.
- Still to be tested live: a reply in Telegram, Sentry's own webhook and Entire's REST API.
