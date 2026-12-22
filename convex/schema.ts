import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const status = v.union(
  v.literal("investigating"),
  v.literal("apologized"),
  v.literal("accepted"),
  v.literal("in_review"),
  v.literal("probation"),
  v.literal("awaiting"),
  v.literal("forgiven"),
  v.literal("muted"),
);

export const receipt = v.object({
  quote: v.string(),
  role: v.union(v.literal("person"), v.literal("agent")),
  at: v.optional(v.string()),
});

export const gate = v.object({
  key: v.string(),
  outcome: v.string(),
  blocking: v.boolean(),
  findings: v.optional(v.number()),
});

export default defineSchema({
  users: defineTable({}),

  /** One product being watched. Secrets are AES-GCM sealed, see lib/crypto. */
  apps: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    /** Unguessable part of the Sentry webhook address. */
    hookKey: v.string(),
    /** `gh/owner/repo` for GitHub, `et/project/repo` for Entire. */
    repo: v.string(),
    branch: v.string(),
    /** Folder the deployed code lives in, e.g. `public` or `apps/web`. */
    sourceRoot: v.optional(v.string()),
    sentrySecret: v.optional(v.string()),
    entireSecret: v.optional(v.string()),
    entireAccountId: v.optional(v.string()),
    probationMinutes: v.number(),
    isDemo: v.boolean(),
    lastHookAt: v.optional(v.number()),
    lastHookError: v.optional(v.string()),
    /** The last file whose AI session was found, so setup can show it worked. */
    practicedAt: v.optional(v.number()),
    checked: v.optional(v.object({ file: v.string(), agent: v.string(), at: v.number() })),
  })
    .index("by_owner", ["ownerId"])
    .index("by_hookKey", ["hookKey"])
    .index("by_demo", ["isDemo"]),

  incidents: defineTable({
    appId: v.id("apps"),
    ownerId: v.id("users"),
    sentryIssueId: v.string(),
    issueUrl: v.optional(v.string()),
    title: v.string(),
    errorType: v.string(),
    errorValue: v.string(),
    file: v.optional(v.string()),
    line: v.optional(v.number()),
    fn: v.optional(v.string()),
    codeLine: v.optional(v.string()),
    release: v.optional(v.string()),
    environment: v.optional(v.string()),
    status,
    /** Restored when a muted incident is unmuted. */
    statusBeforeMute: v.optional(status),
    crashes: v.number(),
    lastSeenAt: v.number(),
    /** How many apologies have been written. */
    round: v.number(),
    relapses: v.number(),
    /** What the person said was wrong with the last apology. */
    complaint: v.optional(v.string()),
    /** Set while a public demo visitor owns this crash. */
    visitorId: v.optional(v.string()),
    /** Asked for from the setup page. Nothing crashed. */
    practice: v.optional(v.boolean()),
    fixNumber: v.optional(v.number()),
    fixState: v.optional(v.object({
      title: v.optional(v.string()),
      status: v.string(),
      mergeable: v.optional(v.boolean()),
      gates: v.array(gate),
      checkedAt: v.number(),
      error: v.optional(v.string()),
    })),
    /** When the follow-up job should look at this next. */
    dueAt: v.optional(v.number()),
    probationStartedAt: v.optional(v.number()),
    probationEndsAt: v.optional(v.number()),
    forgivenAt: v.optional(v.number()),
    /** Set only when the owner publishes the apology. */
    slug: v.optional(v.string()),
    votesYes: v.number(),
    votesNo: v.number(),
    video: v.optional(v.object({
      status: v.union(v.literal("voice"), v.literal("face"), v.literal("ready"), v.literal("failed")),
      storageId: v.optional(v.id("_storage")),
      costCents: v.number(),
      error: v.optional(v.string()),
    })),
  })
    .index("by_app", ["appId"])
    .index("by_app_issue", ["appId", "sentryIssueId"])
    .index("by_owner", ["ownerId"])
    .index("by_due", ["dueAt"])
    .index("by_visitor", ["visitorId"])
    .index("by_slug", ["slug"]),

  apologies: defineTable({
    incidentId: v.id("incidents"),
    round: v.number(),
    /** Whose words this rests on. `none` means no AI session was found. */
    basis: v.union(v.literal("session"), v.literal("commit"), v.literal("none")),
    writer: v.string(),
    icing: v.string(),
    body: v.string(),
    cause: v.string(),
    plan: v.string(),
    receipts: v.array(receipt),
    droppedQuotes: v.number(),
    session: v.optional(v.object({
      agent: v.string(),
      model: v.optional(v.string()),
      sessionId: v.optional(v.string()),
      checkpointId: v.string(),
      prompt: v.optional(v.string()),
      at: v.optional(v.string()),
      agentPercentage: v.optional(v.number()),
    })),
    commit: v.optional(v.object({
      sha: v.string(),
      subject: v.string(),
      at: v.string(),
      /** True when this commit's diff adds the exact line that crashed. */
      addedTheLine: v.boolean(),
    })),
    note: v.optional(v.string()),
    deliveredAt: v.optional(v.number()),
    /** The rendered cake, once it has been baked. */
    cakeId: v.optional(v.id("_storage")),
  }).index("by_incident", ["incidentId", "round"]),

  /** Redacted transcript turns kept so follow-up questions stay grounded. */
  evidence: defineTable({
    incidentId: v.id("incidents"),
    turns: v.array(v.object({
      role: v.union(v.literal("person"), v.literal("agent")),
      text: v.string(),
      at: v.optional(v.string()),
    })),
  }).index("by_incident", ["incidentId"]),

  /** What happened to an incident, in order. */
  events: defineTable({
    incidentId: v.id("incidents"),
    kind: v.string(),
    text: v.string(),
  }).index("by_incident", ["incidentId"]),

  /** Photon conversations we may write to. */
  chats: defineTable({
    spaceId: v.string(),
    platform: v.string(),
    userId: v.optional(v.id("users")),
    visitorId: v.optional(v.string()),
    currentIncidentId: v.optional(v.id("incidents")),
    lastMessageAt: v.number(),
  })
    .index("by_space", ["spaceId"])
    .index("by_user", ["userId"])
    .index("by_visitor", ["visitorId"]),

  linkCodes: defineTable({
    code: v.string(),
    userId: v.id("users"),
    expiresAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_user", ["userId"]),

  /** Sentry retries deliveries, so each Request-ID is handled once. */
  deliveries: defineTable({
    appId: v.id("apps"),
    requestId: v.string(),
  }).index("by_request", ["appId", "requestId"]),

  votes: defineTable({
    incidentId: v.id("incidents"),
    voterId: v.string(),
    forgive: v.boolean(),
  }).index("by_incident_voter", ["incidentId", "voterId"]),

  /** Forgive or not: one answer per person per mistake (shared/mistakes.ts). */
  verdicts: defineTable({
    mistakeId: v.string(),
    voterId: v.string(),
    forgive: v.boolean(),
  }).index("by_voter", ["voterId", "mistakeId"]),

  /** What everyone said, added up. Only `judge` in game.ts writes here. */
  tallies: defineTable({
    mistakeId: v.string(),
    forgave: v.number(),
    refused: v.number(),
  }).index("by_mistake", ["mistakeId"]),

  /** What the server found when it opened a recording. No proof, no card. */
  proofs: defineTable({
    mistakeId: v.string(),
    /** Changes when the card's quotes or its recording do. */
    fingerprint: v.string(),
    ok: v.boolean(),
    checkedAt: v.number(),
    agent: v.optional(v.string()),
    model: v.optional(v.string()),
    /** The quotes as found, with the moment each was said. */
    found: v.array(v.object({ quote: v.string(), at: v.optional(v.string()) })),
    problem: v.optional(v.string()),
  }).index("by_mistake", ["mistakeId"]),

  /** Chats that play by text. */
  players: defineTable({
    spaceId: v.string(),
    voterId: v.string(),
    /** The mistake waiting for an answer, and when it was sent. */
    asking: v.optional(v.string()),
    askedAt: v.number(),
    /** When the next daily one goes out. Missing if they didn't ask for it. */
    nextAt: v.optional(v.number()),
    /** Days in a row without an answer. */
    missed: v.optional(v.number()),
  })
    .index("by_space", ["spaceId"])
    .index("by_next", ["nextAt"]),

  /** What optional paid video has cost, per UTC day. */
  spend: defineTable({ day: v.string(), cents: v.number() }).index("by_day", ["day"]),
});
