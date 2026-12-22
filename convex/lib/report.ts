import { timedFetch } from "./http";

/** Sends My Bad's own backend failures to Sentry, as a plain envelope. */
export async function report(type: string, message: string, extra: Record<string, string> = {}): Promise<void> {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) {
    console.error(`${type}: ${message}`);
    return;
  }
  try {
    const u = new URL(dsn);
    const eventId = crypto.randomUUID().replace(/-/g, "");
    const event = {
      event_id: eventId, timestamp: Date.now() / 1000, platform: "javascript", level: "error",
      server_name: "convex", environment: "production", tags: { service: "backend", ...extra },
      exception: { values: [{ type, value: message }] },
    };
    await timedFetch(`${u.origin}/api/${u.pathname.replace(/\//g, "")}/envelope/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-sentry-envelope", "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=my-bad/1, sentry_key=${u.username}` },
      body: `${JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}\n`,
    }, 5_000);
  } catch (e) {
    console.error(`couldn't report ${type}: ${e instanceof Error ? e.message : "unknown"}`);
  }
}
