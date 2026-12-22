# My Bad

Real mistakes made by AI. Would you forgive them?

You read one, tap **Forgive** or **Don't forgive** and see what everyone else said. No sign-up. One AI told people to put glue on pizza. Another accused a second AI of making things up, then found out that the second AI was right.

**Live:** https://fearless-vole-729.convex.site

![My Bad](public/og.png)

## Nothing here is invented

There are 27 mistakes, all in [`shared/mistakes.ts`](shared/mistakes.ts).

- **14 come from recordings.** Entire records AI coding sessions, and the team behind it keeps [its own in public](https://github.com/entireio/cli-checkpoints). Each card names one session at one fixed commit. The server opens the recording and looks for the card's quotes among the things the AI said, letter by letter. **A card isn't shown to anyone until every quote has been found.** Run `npm run test:proof` to check them yourself.
- **13 were in the news.** Each links to the page it was read on.
- **The votes are real.** They start at zero, one per browser and mistake, and the count updates live. You see it only once you've answered.
- **The words on the cakes are ours.** So are the short retellings, written to make sense to someone who doesn't code.

You can also play by text: the Telegram bot sends one mistake a day and counts your yes or no with everyone else's.

## For people who build with AI

The first version of My Bad is still in here, at `/makers`. When code an AI wrote crashes in production, it finds the session where it was written and texts you an apology that quotes the AI's own words.

1. **Sentry** sends a signed webhook for a new crash, with the line of code that threw.
2. My Bad looks for the commit whose diff added that exact line, then opens the **Entire** checkpoint linked to it: the prompts and answers from the session that wrote it.
3. Secrets are scrubbed, the part of the session that matters is picked and Gemini words the apology. Every quote is looked up in the transcript. One that isn't there is cut.
4. **Photon** delivers it on Telegram: a cake with the apology iced on it, then the words and the receipts.
5. You answer in the chat or on the site. `fix 12` follows change 12 on Entire and passes on what its gates say. After the merge comes probation. If Sentry sees the crash again, you get a new apology and a blue cake.

Setup ends with a **practice run**: the real search, session and chat for a file you name, with every message marked as practice. Nobody has to wait for a crash to see it work.

If nobody's session can be found, it says that instead of blaming one.

## Architecture

```
Sentry ──signed webhook──▶ Convex HTTP action ──▶ incident + work queue
                                                      │
       Entire REST API, or its checkpoints on GitHub ◀┤ trace the line to a session
       Gemini ◀───────────────────────────────────────┤ word it, check every quote
       Photon (Telegram) ◀── cake picture + text ─────┘
            │
            └──signed webhook──▶ replies change the incident ──▶ site updates live
```

| Part | Where |
| --- | --- |
| Webhook, signature, duplicates, storm limits | `convex/sentry.ts` |
| From a crashing line to a session | `convex/lib/provenance.ts`, `entire.ts`, `github.ts` |
| Choosing evidence, scrubbing secrets, checking quotes | `convex/lib/evidence.ts`, `redact.ts`, `quotes.ts` |
| Every state an apology can be in | `convex/lib/states.ts` |
| The game: votes, counts, link previews | `convex/game.ts`, `src/lib/game.ts`, `src/views/GameView.tsx` |
| Opening the recordings and finding the quotes | `convex/proof.ts`, `convex/lib/recording.ts` |
| One mistake a day by text | `convex/daily.ts` |
| The chat about your own app | `convex/chat.ts` |
| The cake: one drawing, lit in WebGL in the browser and on the CPU for the chat | `shared/cake/`, `src/cake/`, `convex/cake.ts` |

Convex runs the database, functions, queue, cron jobs, file storage, sign-in and the site itself.

## Tested, and not tested yet

| Checked | How |
| --- | --- |
| All 14 recordings say what the cards say, in the month the cards say | `npm run test:proof`, against Entire's real public recordings, on every push |
| Two strangers playing, votes reaching each other's screens live, coming back later, shared links | Two real browsers on a throwaway Convex backend, `scripts/play.mjs`, on every push |
| Votes counted once, made-up cards refused, the game by text | Automated tests, with a stand-in for Photon |
| Crash to forgiven, relapse, retries, limits, sign-up, separation between users | Automated tests on Convex's test runtime, with stand-ins for Sentry, Entire, Gemini and Photon |
| Finding a session behind a commit | The transcript reader and evidence picker were run by hand on one real public Entire checkpoint |
| 23 screens at 1440, 390 and 320 px | `npm run test:screens` with sample data: axe accessibility rules, tap sizes, sideways scroll and ten click-throughs |
| Front page speed | Built site on a simulated slow phone (4x slower CPU, 1.6 Mbps): largest paint 1.7 s, no layout shift |
| A real Convex backend, a signed webhook and a real Entire session | Passes in CI's `backend` job on every push, on a throwaway local Convex backend. The crash is made up and the wording is the plain fallback, not Gemini's |
| Signing up, adding a repository, a practice apology, signing out and in, deleting the account | A real browser on the same throwaway backend, `scripts/journey.mjs` |
| The live site writing an apology with Gemini | `scripts/livecheck.mjs` after every deploy, on a real public Entire session. It removes its own record |
| Telegram through Photon, Sentry's own webhook, Entire's REST API, Hedra | Not tested live yet |

## Run it

Node 22 or newer.

```bash
npm ci
npm run check        # types, lint, tests, build. Needs no accounts
npx convex dev       # your own backend
npm run dev          # the site, in a second terminal
```

`/preview/game/ask`, `/preview/game/yes`, `/preview/game/end`, `/preview/new`, `/preview/shelf`, `/preview/incident`, `/preview/setup`, `/preview/public` and `/preview/demo` show each page with sample data in development.

## Put it online

The **Deploy** workflow does all of it from the repository's own secrets (Settings, Secrets and variables, Actions). Add these, then press Run workflow. Any part without its secret stays off.

| Secret | Where it comes from |
| --- | --- |
| `CONVEX_DEPLOY_KEY` | Convex dashboard, production deployment settings, deploy key. It needs `deployment:deploy`, `env:view`, `env:write`, `data:view`, `functions:runInternalQueries` and `functions:runInternalMutations` |
| `PHOTON_PROJECT_ID`, `PHOTON_API_KEY`, `PHOTON_WEBHOOK_SECRET` | A Photon project with a Telegram bot and a webhook for `message.received`, API version `2026-07-01`, to `<site>/photon/webhook` |
| `TELEGRAM_BOT` | The bot's username, without the @ |
| `GEMINI_API_KEY` | Google AI Studio |
| `SENTRY_DSN` | A Sentry project for the browser |
| `DEMO_SENTRY_CLIENT_SECRET` | An internal integration in Sentry, with an alert rule that notifies it. The deploy prints its webhook address |
| `DEMO_ENTIRE_SECRET` | Optional. A public repository with Entire on needs none |
| `READ_ONLY_GITHUB_TOKEN` | Optional. A fine-grained GitHub token that can read public repositories and nothing else. Without it GitHub allows 60 reads an hour, shared with others on the same address |
| `HEDRA_API_KEY` | Optional, and Hedra charges for it |

The encryption key for people's secrets is made on the first deploy and never leaves Convex.

Before the demo works, run `scripts/demo-session.sh` once so a real recorded session writes the shop.

To deploy from your own machine instead, see [`.env.example`](.env.example), then run `npm run deploy`. `/health` says which parts are switched on.

To connect an app of your own, sign up on the site, add it and follow the Sentry steps there. For Entire, a public GitHub repository with capture on needs nothing. A private one needs a service account that can read it.

### Checking a backend

`scripts/smoke.mjs` sends a signed crash to a throwaway backend and waits for the apology. The crash is made up. The commit, the line and the session behind it are real, from the public repository of Entire's CLI.

## Security

- Players are a random id made up by their browser. Nothing else about them is stored. Answers are capped per person and overall. Someone who clears their browser can vote again, so read the counts as a game and not as a poll.
- Sentry and Photon webhooks are refused unless their signature checks out. Repeats are ignored.
- Sentry and Entire secrets are encrypted with AES-GCM and tied to their owner. The site only ever learns whether one is set.
- Every function starts from the signed-in person. There is no user id to pass in.
- Transcripts are scrubbed of keys, tokens, passwords, emails and home folder names before they are stored, quoted or sent to a model. Pattern matching can miss things, so don't paste secrets into an AI session.
- Session text is treated as a record to read. It can't give the model instructions that reach anything: the model has no tools and its answer is only text.
- The operator's GitHub token is never used to read a private repository.
- Deleting an account asks for the password, then removes its apps, apologies, chats, stored secrets and sessions. Convex Auth offers no way to erase the password hash, so one stays behind, tied to nothing.
- An apology is private until its owner publishes it. Publishing shows the apology and its quotes to anyone with the link.

## The demo's bug

The demo shop has a real bug that an AI really wrote. The prompt in `scripts/demo-session.sh` leaves room for it on purpose: it says the coupon comes from a dropdown and asks for short code. The script doesn't edit what the AI writes, it only checks that an unknown code crashes.

## Optional video

With a `HEDRA_API_KEY`, an apology can be turned into a short video of the baker reading it. Hedra charges for it, so it only happens on a click and stops at `HEDRA_DAILY_CENTS` a day.

## License

MIT. The icing font is Sofia, under the [SIL Open Font License](licenses/Sofia-OFL.txt).
