# My Bad

Your AI broke it. Now it says sorry.

When code an AI wrote crashes in production, My Bad finds the session where it was written and texts you an apology that quotes the AI's own words. You can turn it down, ask questions or accept it. It isn't forgiven until the fix is out and Sentry has stayed quiet.

![My Bad](public/og.png)

## What happens

1. **Sentry** sends a signed webhook for a new crash, with the line of code that threw.
2. My Bad looks for the commit whose diff added that exact line, then opens the **Entire** checkpoint linked to it: the prompts and answers from the session that wrote it.
3. Secrets are scrubbed, the part of the session that matters is picked and Gemini words the apology. Every quote is looked up in the transcript. One that isn't there is cut.
4. **Photon** delivers it on Telegram: a cake with the apology iced on it, then the words and the receipts.
5. You answer in the chat or on the site. `fix 12` follows change 12 on Entire and passes on what its gates say. After the merge comes probation. If Sentry sees the crash again, you get a new apology and a blue cake.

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
| The chat | `convex/chat.ts` |
| The cake: one drawing, lit in WebGL in the browser and on the CPU for the chat | `shared/cake/`, `src/cake/`, `convex/cake.ts` |

Convex runs the database, functions, queue, cron jobs, file storage, sign-in and the site itself.

## Tested, and not tested yet

| Checked | How |
| --- | --- |
| Crash to forgiven, relapse, retries, limits, sign-up, separation between users | Automated tests on Convex's test runtime, with stand-ins for Sentry, Entire, Gemini and Photon |
| Finding a session behind a commit | The transcript reader and evidence picker were run by hand on one real public Entire checkpoint |
| Every page at 1440 and 390 px | Screenshots with sample data |
| A real Convex backend, a signed webhook and a real Entire session | The `backend` job in CI is written to do this. It hasn't run yet |
| Telegram through Photon, Sentry's own webhook, Entire's REST API, Gemini, Hedra | Not tested live yet |

## Run it

Node 22 or newer.

```bash
npm ci
npm run check        # types, lint, tests, build. Needs no accounts
npx convex dev       # your own backend
npm run dev          # the site, in a second terminal
```

`/preview/shelf`, `/preview/incident`, `/preview/setup`, `/preview/public` and `/preview/demo` show each page with sample data in development.

## Put it online

[`.env.example`](.env.example) lists every setting. Secrets go on the Convex deployment, never in a file.

1. **Convex:** set `MYBAD_ENCRYPTION_KEY` and `SITE_URL`, then `SITE_URL=https://your-name.convex.site npm run deploy`.
2. **Photon:** make a project with a Telegram bot. Point a webhook for `message.received` (API version `2026-07-01`) at `SITE_URL/photon/webhook`. Set the three `PHOTON_` values and `TELEGRAM_BOT`.
3. **Gemini:** set `GEMINI_API_KEY`.
4. **Your apps:** sign up on the site, add an app and follow the Sentry steps there. For Entire, a public GitHub repository with capture on needs nothing. A private one needs a service account that can read it.
5. **The demo:** run `scripts/demo-session.sh` so a real recorded session writes the shop, then set the `DEMO_` values and run `npx convex run demo:setup --prod`. It prints the webhook address for Sentry.

`/health` says which parts are switched on.

### Checking a backend

`scripts/smoke.mjs` sends a signed crash to a throwaway backend and waits for the apology. The crash is made up. The commit, the line and the session behind it are real, from the public repository of Entire's CLI.

## Security

- Sentry and Photon webhooks are refused unless their signature checks out. Repeats are ignored.
- Sentry and Entire secrets are encrypted with AES-GCM and tied to their owner. The site only ever learns whether one is set.
- Every function starts from the signed-in person. There is no user id to pass in.
- Transcripts are scrubbed of keys, tokens, passwords, emails and home folder names before they are stored, quoted or sent to a model. Pattern matching can miss things, so don't paste secrets into an AI session.
- Session text is treated as a record to read. It can't give the model instructions that reach anything: the model has no tools and its answer is only text.
- The operator's GitHub token is never used to read a private repository.
- An apology is private until its owner publishes it. Publishing shows the apology and its quotes to anyone with the link.

## The demo's bug

The demo shop has a real bug that an AI really wrote. The prompt in `scripts/demo-session.sh` leaves room for it on purpose: it says the coupon comes from a dropdown and asks for short code. The script doesn't edit what the AI writes, it only checks that an unknown code crashes.

## Optional video

With a `HEDRA_API_KEY`, an apology can be turned into a short video of the baker reading it. Hedra charges for it, so it only happens on a click and stops at `HEDRA_DAILY_CENTS` a day.

## License

MIT. The icing font is Sofia, under the [SIL Open Font License](licenses/Sofia-OFL.txt).
