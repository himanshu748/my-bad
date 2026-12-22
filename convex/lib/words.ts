import type { Doc } from "../_generated/dataModel";
import type { Receipt } from "./quotes";

/** Every line the bot can say, in one place. */

export const siteUrl = () => (process.env.SITE_URL ?? process.env.CONVEX_SITE_URL ?? "").replace(/\/$/, "");

export const where = (i: { file?: string; line?: number }) =>
  i.file ? `${i.file.split("/").at(-1)}${i.line ? ` line ${i.line}` : ""}` : "your app";

export const quoteLine = (r: Receipt, agent?: string) =>
  `${r.role === "agent" ? "Me" : "You"}${r.at ? `, ${r.at.slice(0, 10)}` : ""}${r.role === "agent" && agent ? `, in ${agent}` : ""}:\n"${r.quote}"`;

export function apologyText(incident: Doc<"incidents">, apology: Doc<"apologies">, appName: string): string {
  const first = apology.receipts.find((r) => r.role === "agent") ?? apology.receipts[0];
  if (incident.practice) return [`Practice run for ${appName}. Nothing is broken.`, apology.body.replace(/^this is (?:just )?a practice run[^.]*\.\s*/i, ""), first ? quoteLine(first, apology.session?.agent) : "", "Reply accept, not good enough or why, or ask me something. That's how a real one works."].filter(Boolean).join("\n\n");
  const head = incident.relapses > 0 && apology.round > 1
    ? `${appName} broke again: ${where(incident)}.`
    : `${appName} just broke: ${where(incident)}.`;
  const ask = apology.basis === "session"
    ? "Reply accept, not good enough or why. When it's patched, reply fixed."
    : "Reply why for details, or fixed when it's patched.";
  return [head, apology.body, first ? quoteLine(first, apology.session?.agent) : "", ask].filter(Boolean).join("\n\n");
}

export function whyText(apology: Doc<"apologies">): string {
  const c = apology.commit;
  const s = apology.session;
  const who = s
    ? `${c?.addedTheLine ? "That exact line came from" : "The newest recorded change to that file is"} commit ${c?.sha.slice(0, 7) ?? "unknown"}${c ? `, "${c.subject}"` : ""}, written with ${s.agent}${s.model ? ` (${s.model})` : ""}.`
    : apology.note ?? "I found no AI session for this file.";
  return [apology.cause, `Fix: ${apology.plan}`, ...apology.receipts.map((r) => quoteLine(r, s?.agent)), who].join("\n\n");
}

export const HELP = [
  "I'm the AI that broke your app. When it crashes, I find the session where I wrote that code and text you an apology.",
  "You can reply:",
  "- accept, or not good enough and why\n- why, for the cause and the receipts\n- fixed, or fix 12 for change 12 on Entire\n- list, to see what's open\n- mute, to stop hearing about one\n- play, to judge a real AI mistake\n- stop, to unlink this chat",
  "Or ask me anything about the session.",
].join("\n\n");

export const duration = (minutes: number): string => {
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const h = Math.round(minutes / 60);
  return h % 24 === 0 && h >= 48 ? `${h / 24} days` : `${h} hour${h === 1 ? "" : "s"}`;
};
