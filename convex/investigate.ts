import { type Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { plainApology, writeApology } from "./lib/apology";
import { open } from "./lib/crypto";
import { EntireClient } from "./lib/entire";
import { pickEvidence } from "./lib/evidence";
import { GitHubCheckpoints } from "./lib/github";
import { repoPathCandidates } from "./lib/paths";
import { redact } from "./lib/redact";
import { type Found, type Provenance, SetupProblem, trace } from "./lib/provenance";
import { report } from "./lib/report";
import { apologyText } from "./lib/words";
import { happen, latestApology, listeners, log, vOnCompleteArgs } from "./model";
import { say } from "./photon";
import schema, { receipt } from "./schema";

/** Opens the place an app's history lives. Entire first, public GitHub second. */
export async function historyOf(app: Doc<"apps">): Promise<Provenance> {
  if (app.entireSecret && app.entireAccountId) {
    return await EntireClient.connect({ secret: await open(app.entireSecret, app.ownerId), accountId: app.entireAccountId }, app.repo);
  }
  if (app.repo.startsWith("gh/")) return new GitHubCheckpoints(app.repo.slice(3), process.env.GITHUB_TOKEN);
  throw new SetupProblem("Repositories hosted on Entire need a service account secret.");
}

/** A release named after a commit (SHA-1 or SHA-256) pins the search to the code that crashed. */
export const refFor = (app: Doc<"apps">, release?: string): string =>
  /(?:^|@|\b)([0-9a-f]{64}|[0-9a-f]{40})$/.exec(release ?? "")?.[1] ?? app.branch;

export const run = internalAction({
  args: { incidentId: v.id("incidents"), round: v.number() },
  returns: v.null(),
  handler: async (ctx, { incidentId, round }) => {
    const input = await ctx.runQuery(internal.investigate.load, { incidentId });
    if (!input || input.incident.round >= round) return null;
    const { incident, app, previous } = input;

    let found: Found | null = null;
    let note: string | undefined;
    try {
      const paths = incident.file ? repoPathCandidates(incident.file, app.sourceRoot) : [];
      if (paths.length === 0) note = "Sentry sent no file from your own code, so there was nothing to look up. Source maps usually fix that.";
      else {
        const history = await historyOf(app);
        const target = { paths, ...(incident.codeLine ? { codeLine: incident.codeLine } : {}) };
        found = await trace(history, { ...target, ref: refFor(app, incident.release) });
        // A release can name a commit that was never pushed.
        if (!found && refFor(app, incident.release) !== app.branch) found = await trace(history, { ...target, ref: app.branch });
        if (!found) note = `I looked for ${incident.file} in ${app.repo.replace(/^(gh|et)\//, "")} and couldn't find it. If the code lives in a folder, set the source folder.`;
        else if (!found.session) note = `The last commit to ${found.path} has no recorded AI session. Entire has to be on when the code is written.`;
      }
    } catch (e) {
      // Busy services are retried by the queue. A wrong key won't fix itself.
      if (!(e instanceof SetupProblem)) throw e;
      note = e.message;
    }

    const evidence = found ? pickEvidence(found.turns, incident) : [];
    const written = await writeApology({
      crash: incident,
      round,
      relapse: incident.relapses > 0,
      ...(incident.practice ? { practice: true } : {}),
      ...(incident.complaint ? { complaint: incident.complaint } : {}),
      ...(previous ? { previous: previous.body } : {}),
      evidence,
      ...(found?.session ? { session: found.session } : {}),
      ...(found ? { commit: found.commit } : {}),
      addedTheLine: found?.addedTheLine ?? false,
    });

    await ctx.runMutation(internal.investigate.save, {
      incidentId, round, evidence,
      apology: {
        ...written,
        ...(found?.session ? { session: { ...found.session, ...(found.session.prompt ? { prompt: redact(found.session.prompt).slice(0, 500) } : {}) } } : {}),
        ...(found ? { commit: { sha: found.commit.sha, subject: redact(found.commit.subject), at: found.commit.at, addedTheLine: found.addedTheLine } } : {}),
        ...(note ? { note } : {}),
      },
    });
    return null;
  },
});

export const load = internalQuery({
  args: { incidentId: v.id("incidents") },
  handler: async (ctx, { incidentId }) => {
    const incident = await ctx.db.get(incidentId);
    const app = incident && (await ctx.db.get(incident.appId));
    return incident && app ? { incident, app, previous: await latestApology(ctx, incidentId) } : null;
  },
});

const a = schema.tables.apologies.validator.fields;
const toSave = v.object({
  incidentId: v.id("incidents"),
  round: v.number(),
  evidence: schema.tables.evidence.validator.fields.turns,
  apology: v.object({
    basis: a.basis, writer: v.string(), icing: v.string(), body: v.string(), cause: v.string(), plan: v.string(),
    receipts: v.array(receipt), droppedQuotes: v.number(), session: a.session, commit: a.commit, note: a.note,
  }),
});

async function keep(ctx: MutationCtx, { incidentId, round, evidence, apology }: Infer<typeof toSave>): Promise<void> {
  const incident = await ctx.db.get(incidentId);
  // A retried action may finish twice. The first one wins.
  if (!incident || incident.round >= round) return;
  await ctx.db.patch(incidentId, { round });
  const apologyId = await ctx.db.insert("apologies", { incidentId, round, ...apology });

  const old = await ctx.db.query("evidence").withIndex("by_incident", (q) => q.eq("incidentId", incidentId)).unique();
  if (old) await ctx.db.replace(old._id, { incidentId, turns: evidence });
  else await ctx.db.insert("evidence", { incidentId, turns: evidence });

  await happen(ctx, incidentId, "apology_written", {
    note: apology.session ? `Found the ${apology.session.agent} session and wrote apology ${round}` : `Wrote apology ${round} without a session`,
  });
  if ((await listeners(ctx, incident)).length > 0) {
    // The cake goes first. If it isn't baked in 25 s, the words go alone.
    await ctx.scheduler.runAfter(0, internal.cake.deliver, { apologyId });
    await ctx.scheduler.runAfter(25_000, internal.investigate.deliverWords, { apologyId });
  }
}

export const save = internalMutation({
  args: toSave.fields,
  returns: v.null(),
  handler: async (ctx, args) => {
    await keep(ctx, args);
    return null;
  },
});

export const deliverWords = internalMutation({
  args: { apologyId: v.id("apologies") },
  returns: v.null(),
  handler: async (ctx, { apologyId }) => {
    const apology = await ctx.db.get(apologyId);
    if (!apology || apology.deliveredAt) return null;
    const incident = await ctx.db.get(apology.incidentId);
    const app = incident && (await ctx.db.get(incident.appId));
    if (!incident || !app || incident.status === "muted") return null;
    await ctx.db.patch(apologyId, { deliveredAt: Date.now() });
    const chats = await listeners(ctx, incident);
    for (const chat of chats) {
      await ctx.db.patch(chat._id, { currentIncidentId: incident._id });
      await say(ctx, chat.spaceId, apologyText(incident, apology, app.name));
    }
    if (chats.length > 0) await log(ctx, incident._id, "delivered", `Texted to ${chats.length === 1 ? "your chat" : `${chats.length} chats`}`);
    return null;
  },
});

/** Runs after the queue gives up or succeeds. */
export const finished = internalMutation({
  args: vOnCompleteArgs(v.object({ incidentId: v.id("incidents"), round: v.number() })),
  returns: v.null(),
  handler: async (ctx, { context, result }) => {
    if (result.kind === "success") return null;
    const incident = await ctx.db.get(context.incidentId);
    if (!incident || incident.round >= context.round) return null;
    const error = result.kind === "failed" ? result.error : "cancelled";
    await ctx.scheduler.runAfter(0, internal.investigate.reportFailure, { message: error.slice(0, 300) });
    // Someone still deserves to hear about the crash. Written right here, in
    // the same transaction, so an apology can't get stuck half way.
    await keep(ctx, {
      ...context,
      evidence: [],
      apology: {
        ...plainApology({ crash: incident, round: context.round, relapse: incident.relapses > 0, evidence: [], addedTheLine: false, unreachable: true, ...(incident.practice ? { practice: true } : {}) }),
        note: /rate limiting/.test(error)
          ? "GitHub only lets me look things up so many times an hour, and I've used them up. Reply not good enough in an hour and I'll look again."
          : "I tried five times and couldn't reach your code history. Reply not good enough and I'll look again.",
      },
    });
    return null;
  },
});

export const reportFailure = internalAction({
  args: { message: v.string() },
  returns: v.null(),
  handler: async (_ctx, { message }) => {
    await report("InvestigationFailed", message);
    return null;
  },
});
