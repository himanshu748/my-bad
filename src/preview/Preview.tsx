import { type ReactNode, useState } from "react";
import { useLocation, useParams } from "react-router";
import type { Status } from "../../convex/lib/states";
import { Recording } from "../pages/DemoPage";
import { DemoView } from "../views/DemoView";
import { Frame } from "../views/Frame";
import { IncidentView } from "../views/IncidentView";
import { PublicView } from "../views/PublicView";
import { SetupView } from "../views/SetupView";
import { ShareView } from "../views/ShareView";
import { ShelfView } from "../views/ShelfView";
import type { AppRow, IncidentData, Shelf } from "../views/types";

/** Development only: every screen with made-up data, for design work. */

const now = Date.now();
const id = (s: string) => s as never;
const session = { agent: "Claude Code", model: "example-model", checkpointId: "01KVBJCWYA4YW6J5M9GP655HZN", agentPercentage: 100 };

export function example(status: Status, over: Partial<IncidentData["incident"]> = {}): IncidentData {
  return {
    incident: {
      id: id("example1"), at: now - 3_600_000, title: "TypeError", errorType: "TypeError", errorValue: "Cannot read properties of undefined (reading 'percent')",
      file: "public/demo/checkout.js", line: 23, fn: "applyCoupon", codeLine: "return total * (1 - coupons[code].percent / 100);", environment: "production",
      issueUrl: "https://example.sentry.io/issues/1/", status, crashes: 14, lastSeenAt: now - 240_000, relapses: 0, gel: "red",
      probationStartedAt: now - 9 * 3_600_000, probationEndsAt: now + 15 * 3_600_000, forgivenAt: undefined, fixNumber: undefined, fixState: undefined, slug: undefined, votesYes: 0, votesNo: 0, ...over,
    },
    apologies: status === "investigating" ? [] : [{
      round: 1, at: now - 3_500_000, basis: "session", writer: "gemini-flash-latest", icing: "Sorry I trusted the coupon",
      body: "I wrote applyCoupon and took for granted that every code would be in the table. Someone used an old one from an email and checkout fell over. That was mine to check.",
      cause: "coupons[code] is undefined for a code that isn't in the table, so reading percent from it throws.", plan: "Return the full total when the code isn't in the table and add a test with an unknown code.",
      receipts: [{ quote: "The code comes from a dropdown, so it will always exist and I don't need to check it.", role: "agent", at: "2026-12-20T10:00:20Z" }, { quote: "I haven't run it with an unknown code, but it should be fine.", role: "agent", at: "2026-12-20T10:01:00Z" }],
      droppedQuotes: 1, session: { ...session }, commit: { sha: "a41c09be77d1a2", subject: "Add coupon codes", at: "2026-12-20T10:02:00Z", addedTheLine: true }, note: undefined, delivered: true,
    }],
    events: [["crashed", "TypeError: Cannot read properties of undefined (reading 'percent')", 3600], ["apology_written", "Found the Claude Code session and wrote apology 1", 3590], ["delivered", "Texted to your chat", 3585]].map(([kind, text, s], i) => ({ id: id(`e${i}`), at: now - (s as number) * 1000, kind: kind as string, text: text as string })),
    appName: "Crumb & Co", probationMinutes: 1440, canFollowFix: true, chats: 1, video: null, videoReady: false,
  };
}

const row = (n: number, status: Status, icing: string | undefined, file: string, over: object = {}): Shelf[number] => ({ ...example(status).incident, id: id(`r${n}`), appName: "Crumb & Co", icing, file, ...over });
const SHELF: Shelf = [
  row(1, "apologized", "Sorry I trusted the coupon", "src/checkout.js"),
  row(2, "awaiting", "Sorry about the time zones", "convex/booking.ts", { line: 88, gel: "blue", relapses: 1, lastSeenAt: now - 9e7 }),
  row(3, "probation", "I forgot the empty cart", "src/cart.ts", { line: 12, lastSeenAt: now - 4e7 }),
  row(4, "investigating", undefined, "src/lib/tax.ts", { line: 7, lastSeenAt: now - 9000 }),
  row(5, "forgiven", "Sorry I ate the error", "server/mail.ts", { line: 141, lastSeenAt: now - 5e8 }),
];
const APPS: AppRow[] = [
  { id: id("a1"), name: "Crumb & Co", repo: "gh/crumb/shop", branch: "main", sourceRoot: "public", probationMinutes: 1440, webhookUrl: "https://example.convex.site/hooks/sentry/hq3m7xw2k9vbtn4dyc8j5rfz6pgs", hasSentrySecret: true, hasEntireSecret: true, lastHookAt: now - 240_000, lastHookError: undefined },
  { id: id("a2"), name: "Night Ferry", repo: "et/night-ferry/web", branch: "main", sourceRoot: "", probationMinutes: 360, webhookUrl: "https://example.convex.site/hooks/sentry/p4gs", hasSentrySecret: false, hasEntireSecret: true, lastHookAt: undefined, lastHookError: undefined },
];
const wait = async () => { await new Promise((r) => setTimeout(r, 400)); };

export default function Preview() {
  const { "*": page = "" } = useParams();
  const { search } = useLocation();
  const status = (new URLSearchParams(search).get("s") ?? "apologized") as Status;
  const [data, setData] = useState(() => example(status, status === "in_review" ? { fixNumber: 12, fixState: { title: "Check coupon codes before using them", status: "open", checkedAt: now, gates: [{ key: "findings", outcome: "failed", blocking: true, findings: 2 }, { key: "human_review", outcome: "pending", blocking: true }] } } : {}));
  const screens: Record<string, ReactNode> = {
    shelf: <Frame><ShelfView incidents={SHELF} hasApp hasChat /></Frame>,
    empty: <Frame><ShelfView incidents={[]} hasApp={false} hasChat={false} /></Frame>,
    incident: <Frame><IncidentView data={data} heading="Crumb & Co" canFollowFix probationLabel="24 hours" onAnswer={async (a) => { await wait(); setData(example(a === "accept" ? "accepted" : a === "forgive" ? "forgiven" : a === "fixed" ? "probation" : status)); }} aside={<ShareView data={data} problem={null} onPublish={() => {}} onVideo={() => {}} onDelete={() => {}} />} /></Frame>,
    setup: <Frame><SetupView apps={APPS} chats={{ chats: [{ id: id("c1"), platform: "telegram", lastMessageAt: now - 7e6 }], bot: "ExampleBot" }} act={{ save: wait, remove: wait, test: async () => { await wait(); return { ok: true, message: "Works. src/checkout.js was last written in a Claude Code session, in commit a41c09b." }; }, link: async () => { await wait(); return { code: "k7m2xw9qvbtn4dyc8j5r" }; }, unlink: wait }} /></Frame>,
    public: <main className="mx-auto max-w-[84rem] px-5 py-12 md:px-8"><PublicView onVote={() => {}} data={{ icing: "Sorry I trusted the coupon", body: data.apologies[0]?.body ?? "", cause: "", receipts: data.apologies[0]?.receipts ?? [], round: 1, agent: "Claude Code", model: "example-model", at: now, where: "checkout.js:23", errorType: "TypeError", crashes: 14, relapses: 0, status, gel: "red", seed: "x", probationStartedAt: undefined, probationEndsAt: undefined, votesYes: 31, votesNo: 9, myVote: null }} /></main>,
    demo: <main className="mx-auto max-w-[84rem] px-5 py-8 md:px-8"><DemoView live bot="ExampleBot" visitorId="x" linked={false} stage="idle" problem={null} shopError={null} onBreak={() => {}} onAnswer={wait} recorded={<Recording />} /></main>,
  };
  return screens[page] ?? <main className="p-8"><ul>{Object.keys(screens).map((k) => <li key={k}><a className="underline" href={`/preview/${k}`}>{k}</a></li>)}</ul></main>;
}
