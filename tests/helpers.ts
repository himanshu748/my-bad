/// <reference types="vite/client" />
import authTest from "@convex-dev/auth/test";
import passwordTest from "@convex-dev/auth/components/password/test";
import usernameTest from "@convex-dev/auth/components/username/test";
import rateLimiterTest from "@convex-dev/rate-limiter/test";
import workpoolTest from "@convex-dev/workpool/test";
import photonTest from "@photon-ai/convex/test";
import { convexTest } from "convex-test";
import { vi } from "vitest";
import { hmacSha256Hex } from "../convex/lib/crypto";
import schema from "../convex/schema";

const modules = import.meta.glob(["../convex/**/*.ts", "../convex/_generated/*.js", "!../convex/**/*.d.ts", "!../convex/convex.config.ts", "!../convex/http.ts"]);
const withHttp = { ...modules, "../convex/http.ts": () => import("../convex/http") };

export const SENTRY_SECRET = "sentry-client-secret-for-tests-0001";
export const ENTIRE_SECRET = "ent_svc_us_01KVBJCWYA4YW6J5M9GP655HZN_01KVBJCWYA4YW6J5M9GP655HZP_notarealsecret";
export const PHOTON_SECRET = `whsec_${btoa("photon-webhook-secret-for-tests!")}`;

export function backend() {
  process.env.MYBAD_ENCRYPTION_KEY = "test-key-test-key-test-key-test-key";
  process.env.PHOTON_API_KEY = "photon-key";
  process.env.PHOTON_PROJECT_ID = "proj_1";
  process.env.PHOTON_WEBHOOK_SECRET = PHOTON_SECRET;
  process.env.SITE_URL = "https://mybad.test";
  process.env.CONVEX_CLOUD_URL = "https://test-animal-1.convex.cloud";
  process.env.CONVEX_SITE_URL = "https://test-animal-1.convex.site";
  const t = convexTest(schema, withHttp);
  authTest.registerCore(t);
  passwordTest.registerPassword(t);
  usernameTest.registerUsername(t);
  photonTest.register(t);
  rateLimiterTest.register(t);
  workpoolTest.register(t, "investigations");
  return t;
}
export type Backend = ReturnType<typeof backend>;

/** Runs everything that is scheduled, timers included. */
export const settle = (t: Backend) => t.finishAllScheduledFunctions(() => vi.runAllTimers());

export function crashPayload(over: { issue?: string; release?: string; tags?: [string, string][]; line?: string } = {}) {
  return {
    action: "triggered",
    data: {
      event: {
        issue_id: over.issue ?? "4501",
        web_url: "https://acme.sentry.io/issues/4501/events/abc/?referrer=webhook",
        title: "TypeError: Cannot read properties of undefined (reading 'percent')",
        environment: "production",
        release: over.release,
        tags: over.tags ?? [["browser", "Chrome 143"]],
        metadata: { type: "TypeError", value: "Cannot read properties of undefined (reading 'percent')" },
        exception: { values: [{
          type: "TypeError",
          value: "Cannot read properties of undefined (reading 'percent')",
          stacktrace: { frames: [
            { filename: "https://shop.test/demo/page.js", function: "onClick", lineno: 9, in_app: true, context_line: "total(cart)" },
            { filename: "https://shop.test/demo/checkout.js", function: "applyCoupon", lineno: 23, in_app: true, context_line: over.line ?? "  return total * (1 - coupons[code].percent / 100);" },
            { filename: "node_modules/some-lib/index.js", function: "wrap", lineno: 1, in_app: false },
          ] },
        }] },
      },
    },
  };
}

export async function sentrySends(t: Backend, hookKey: string, payload: unknown, opts: { resource?: string; requestId?: string; secret?: string } = {}) {
  const body = JSON.stringify(payload);
  return await t.fetch(`/hooks/sentry/${hookKey}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sentry-Hook-Resource": opts.resource ?? "event_alert",
      "Request-ID": opts.requestId ?? crypto.randomUUID(),
      "Sentry-Hook-Signature": await hmacSha256Hex(opts.secret ?? SENTRY_SECRET, body),
    },
    body,
  });
}

let n = 0;
/** A signed Photon webhook, as Telegram would cause it. */
export async function personTexts(t: Backend, spaceId: string, text: string | object, kind = "direct") {
  const { Webhook } = await import("standardwebhooks");
  const id = `msg_${++n}`;
  const body = JSON.stringify({
    id: `evt_${n}`, apiVersion: "2026-07-01", type: "message.received", createdAt: new Date().toISOString(),
    data: { object: { id, object: "message", platform: "telegram", direction: "inbound", space: { id: spaceId, kind }, receivedBy: { id: "agent_1" }, content: typeof text === "string" ? { type: "text", format: "plain", text } : text } },
  });
  const at = new Date();
  return await t.fetch("/photon/webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json", "webhook-id": id, "webhook-timestamp": String(Math.floor(at.getTime() / 1000)),
      "webhook-signature": new Webhook(PHOTON_SECRET).sign(id, at, body),
    },
    body,
  });
}

export interface World {
  sent: { spaceId: string; text?: string; attachment?: string }[];
  prompts: string[];
  uploads: number;
  entireCalls: string[];
  model: Record<string, unknown> | null;
  entireDown: number;
  change: Record<string, unknown> | null;
  noSession: boolean;
  /** What a public recording says, by its path. Missing means GitHub has no such file. */
  recordings: Record<string, string>;
}

export const SESSION = [
  { id: "1", role: "user", timestamp: "2026-12-20T10:00:00Z", content: "Add coupon codes to checkout. My key is sk-live_abcdefghijklmnop1234" },
  { id: "2", role: "assistant", timestamp: "2026-12-20T10:00:20Z", content: "I'll add applyCoupon to checkout.js. The coupon field is a dropdown, so the code will always exist in the table and I don't need to check it.",
    toolCalls: [{ id: "t1", name: "Edit", timestamp: "2026-12-20T10:00:21Z", input: { file_path: "/Users/someone/shop/public/demo/checkout.js" } }] },
  { id: "3", role: "assistant", timestamp: "2026-12-20T10:01:00Z", content: "Done. I haven't run it with an unknown code, but it should be fine." },
];

/** Stands in for Entire, Gemini and Photon at the network edge. */
export function world(over: Partial<World> = {}): World {
  const w: World = {
    sent: [], prompts: [], uploads: 0, entireCalls: [], entireDown: 0, change: null, noSession: false, recordings: {},
    model: {
      icing: "Sorry I trusted the coupon",
      apology: "I wrote applyCoupon and assumed every code would be in the table. Someone typed one that wasn't, and checkout fell over. That was mine to check.",
      cause: "coupons[code] is undefined for an unknown code, so reading percent throws.",
      plan: "Return the full total when the code isn't in the table, with a test for it.",
      quotes: ["the code will always exist in the table and I don't need to check it", "I promise this was reviewed by three people"],
    },
    ...over,
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input));
    const method = init?.method ?? req?.method ?? "GET";
    const at = url.pathname;
    if (url.hostname.endsWith(".entire.io")) {
      w.entireCalls.push(`${method} ${at}`);
      if (w.entireDown > 0) { w.entireDown--; return json({ error: "busy" }, 503); }
      if (at === "/oauth/token") return json({ access_token: "short-lived" });
      if (at === "/api/v1/repos") return json({ repos: [{ id: "DIR1", name: "shop", primaries: { processing: "REG1" }, placements: [{ id: "REG1", apiBaseUrl: "https://aws-us-east-2.api.entire.io" }] }] });
      if (at.includes("/DIR1/")) return json({ error: "elsewhere" }, 404);
      if (at.endsWith("/commits")) {
        if (url.searchParams.get("path") !== "public/demo/checkout.js") return json({ commits: [] });
        return json({ commits: [
          { sha: "b".repeat(40), message: "Tidy names", committer: { date: "2026-12-21T09:00:00Z" }, trailers: [] },
          { sha: "a".repeat(40), message: "Add coupon codes\n\nEntire-Checkpoint: 01KVBJCWYA4YW6J5M9GP655HZN", committer: { date: "2026-12-20T10:02:00Z" }, trailers: [{ key: "Entire-Checkpoint", value: "01KVBJCWYA4YW6J5M9GP655HZN" }] },
        ] });
      }
      if (at.endsWith("/diff")) {
        return new Response(url.searchParams.get("head")?.startsWith("a") ? "@@ -0,0 +1 @@\n+  return total * (1 - coupons[code].percent / 100);\n" : "@@ -1 +1 @@\n-const a\n+const b\n");
      }
      if (at.endsWith("/checkpoints")) {
        return json({ checkpoints: w.noSession || !at.includes("a".repeat(40)) ? [] : [{
          checkpointId: "01KVBJCWYA4YW6J5M9GP655HZN", filesTouched: ["public/demo/checkout.js"], attribution: { agentPercentage: 100 }, createdAt: "2026-12-20T10:02:00Z",
          sessions: [{ agent: "Claude Code", model: "claude-test", sessionId: "s1", prompt: "Add coupon codes to checkout. My key is sk-live_abcdefghijklmnop1234" }],
        }] });
      }
      if (at.endsWith("/transcript")) return json({ status: "ready", checkpointId: "x", sessions: [{ sessionId: "s1", agent: "Claude Code", messages: SESSION }] });
      if (/\/changes\/\d+$/.test(at)) return w.change ? json(w.change) : json({ error: "no" }, 404);
    }
    if (url.hostname === "raw.githubusercontent.com") {
      const said = w.recordings[at.split("/").slice(4).join("/")];
      return said === undefined ? new Response("404: Not Found", { status: 404 }) : new Response(said);
    }
    if (url.hostname === "generativelanguage.googleapis.com") {
      w.prompts.push(String(init?.body));
      return w.model ? json({ candidates: [{ content: { parts: [{ text: JSON.stringify(w.model) }] } }] }) : json({}, 503);
    }
    if (url.hostname === "api.photon.codes") {
      if (at.endsWith("/attachments")) { w.uploads++; return json({ id: `att_${w.uploads}`, contentType: "image/png", createdAt: "2026-12-22T00:00:00Z", updatedAt: "2026-12-22T00:00:00Z", projectId: "proj_1", sizeBytes: 1 }, 201); }
      const body = JSON.parse(req ? await req.clone().text() : String(init?.body ?? "{}")) as { spaceId?: string; content?: { type: string; text?: string; attachmentId?: string } };
      if (body.content?.type === "text") w.sent.push({ spaceId: body.spaceId!, text: body.content.text! });
      if (body.content?.type === "attachment") w.sent.push({ spaceId: body.spaceId!, attachment: body.content.attachmentId! });
      return json({ id: `out_${w.sent.length}`, object: "message", platform: "telegram" }, 202);
    }
    throw new Error(`unexpected request to ${url.hostname}${at}`);
  });
  return w;
}
