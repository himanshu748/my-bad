import type { Status } from "../../convex/lib/states";

export const STATUS: Record<Status, { label: string; tone: "red" | "blue" | "leaf" | "ink" | "sun" }> = {
  investigating: { label: "Reading the session", tone: "sun" },
  apologized: { label: "Waiting for your answer", tone: "red" },
  accepted: { label: "Accepted, needs a fix", tone: "blue" },
  in_review: { label: "Fix in review", tone: "blue" },
  probation: { label: "On probation", tone: "ink" },
  awaiting: { label: "Asking to be forgiven", tone: "red" },
  forgiven: { label: "Forgiven", tone: "leaf" },
  muted: { label: "Muted", tone: "ink" },
};

const rel = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
export function ago(at: number, now = Date.now()): string {
  const s = Math.round((at - now) / 1000);
  const a = Math.abs(s);
  if (a < 45) return "just now";
  if (a < 3600) return rel.format(Math.round(s / 60), "minute");
  if (a < 86_400) return rel.format(Math.round(s / 3600), "hour");
  return rel.format(Math.round(s / 86_400), "day");
}
export function left(until: number, now = Date.now()): string {
  const m = Math.max(0, Math.ceil((until - now) / 60_000));
  if (m < 1) return "any moment now";
  if (m < 60) return `${m} min left`;
  const h = Math.round(m / 60);
  return h === 1 ? "1 hour left" : h < 48 ? `${h} hours left` : `${Math.round(h / 24)} days left`;
}
export const day = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en", { month: "short", day: "numeric" });
};
export const clock = (at: number) => new Date(at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
/** "Today", "Yesterday" or a date, so a list over several days stays readable. */
export function dayOf(at: number, now = Date.now()): string {
  const key = (t: number) => new Date(t).toDateString();
  if (key(at) === key(now)) return "Today";
  if (key(at) === key(now - 86_400_000)) return "Yesterday";
  return new Date(at).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
}

/** Convex wraps thrown messages; this finds the one written for people. */
export function errorText(e: unknown): string {
  const data = (e as { data?: { message?: string } } | null)?.data;
  return data?.message ?? "That didn't work. Check your connection and try again.";
}
