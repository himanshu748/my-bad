import { cleanFramePath, isOurCode } from "./paths";
import { redact } from "./redact";

/** Reads the two Sentry webhook kinds that work on the free plan. */

type Json = Record<string, unknown>;
const obj = (x: unknown): Json => (typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Json) : {});
const str = (x: unknown): string | undefined => (typeof x === "string" && x !== "" ? x : undefined);
const id = (x: unknown): string | undefined => (typeof x === "number" ? String(x) : str(x));
const num = (x: unknown): number | undefined => (typeof x === "number" && Number.isFinite(x) ? x : undefined);

export interface Crash {
  issueId: string;
  issueUrl?: string;
  title: string;
  errorType: string;
  errorValue: string;
  file?: string;
  line?: number;
  fn?: string;
  codeLine?: string;
  release?: string;
  environment?: string;
  visitorId?: string;
}

export type SentryHook =
  | { kind: "crash"; crash: Crash }
  | { kind: "issue"; issueId: string; action: "resolved" | "unresolved" }
  | { kind: "ignored"; reason: string };

function tag(event: Json, key: string): string | undefined {
  const tags = event.tags;
  if (Array.isArray(tags)) {
    for (const t of tags) {
      if (Array.isArray(t) && t[0] === key) return str(t[1]);
      if (obj(t).key === key) return str(obj(t).value);
    }
    return undefined;
  }
  return str(obj(tags)[key]);
}

function topFrame(event: Json): Json | undefined {
  const values = obj(event.exception).values;
  const list = Array.isArray(values) ? values.map(obj) : [];
  // Sentry puts the exception that was raised last at the end, and the frame
  // where it was thrown at the end of the stack.
  for (const exception of [...list].reverse()) {
    const frames = obj(exception.stacktrace).frames;
    const ours = (Array.isArray(frames) ? frames.map(obj) : []).filter((f) => {
      const path = str(f.filename) ?? str(f.abs_path);
      return path !== undefined && isOurCode(cleanFramePath(path));
    });
    const inApp = ours.filter((f) => f.in_app === true);
    const pick = (inApp.length > 0 ? inApp : ours).at(-1);
    if (pick) return pick;
  }
  return undefined;
}

export function readSentryHook(resource: string | null, payload: unknown): SentryHook {
  const root = obj(payload);
  const data = obj(root.data);

  if (resource === "issue") {
    const action = root.action;
    const issueId = id(obj(data.issue).id);
    if (issueId && (action === "resolved" || action === "unresolved")) return { kind: "issue", issueId, action };
    return { kind: "ignored", reason: `issue ${String(action)}` };
  }
  if (resource !== "event_alert") return { kind: "ignored", reason: `resource ${resource ?? "missing"}` };

  const event = obj(data.event);
  const issueId = id(event.issue_id) ?? id(obj(event.issue).id);
  if (!issueId) return { kind: "ignored", reason: "event has no issue id" };

  const values = obj(event.exception).values;
  const exception = obj(Array.isArray(values) ? values.at(-1) : undefined);
  const meta = obj(event.metadata);
  const frame = topFrame(event);
  const title = str(event.title) ?? str(event.message) ?? "Unnamed crash";
  const framePath = frame ? str(frame.filename) ?? str(frame.abs_path) : undefined;
  const codeLine = frame ? str(frame.context_line)?.trim().slice(0, 300) : undefined;
  const visitorId = tag(event, "mybad.visitor");

  return {
    kind: "crash",
    crash: {
      issueId,
      issueUrl: safeSentryUrl(str(event.web_url)),
      title: redact(title).slice(0, 200),
      errorType: (str(exception.type) ?? str(meta.type) ?? "Error").slice(0, 80),
      errorValue: redact(str(exception.value) ?? str(meta.value) ?? title).slice(0, 400),
      file: framePath ? cleanFramePath(framePath).slice(0, 300) : undefined,
      line: frame ? num(frame.lineno) : undefined,
      fn: frame ? str(frame.function)?.slice(0, 120) : undefined,
      codeLine: codeLine ? redact(codeLine) : undefined,
      release: str(event.release)?.slice(0, 200),
      environment: str(event.environment) ?? tag(event, "environment"),
      visitorId: visitorId && /^[a-z0-9]{8,40}$/.test(visitorId) ? visitorId : undefined,
    },
  };
}

/** The link is shown to people, so only a real Sentry address passes. */
export function safeSentryUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    const ok = u.protocol === "https:" && (u.hostname === "sentry.io" || u.hostname.endsWith(".sentry.io"));
    return ok ? `${u.origin}${u.pathname}` : undefined;
  } catch {
    return undefined;
  }
}
