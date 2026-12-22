import { type ReactNode, useState } from "react";
import { useLocation, useParams } from "react-router";
import type { Status } from "../../convex/lib/states";
import { Recording } from "../pages/DemoPage";
import { DemoView } from "../views/DemoView";
import { Frame } from "../views/Frame";
import { AccountView } from "../views/AccountView";
import { Nav, ToastHost } from "../views/bits";
import { IncidentView } from "../views/IncidentView";
import { PublicView } from "../views/PublicView";
import { SetupView } from "../views/SetupView";
import { ShareView } from "../views/ShareView";
import { ShelfView } from "../views/ShelfView";
import { MISTAKES } from "../../shared/mistakes";
import { About, AllView, CardView, FinishView } from "../views/GameView";
import type { AppRow, IncidentData, Shelf } from "../views/types";

/** Development only: every screen with made-up data, for design work. */

const now = Date.now();
const wait = async () => { await new Promise((r) => setTimeout(r, 400)); };
const id = (s: string) => s as never;
const session = { agent: "Claude Code", model: "example-model", checkpointId: "01KVBJCWYA4YW6J5M9GP655HZN", agentPercentage: 100 };

export function example(status: Status, over: Partial<IncidentData["incident"]> = {}): IncidentData {
  return {
    incident: {
      id: id("example1"), at: now - 3_600_000, practice: false, title: "TypeError", errorType: "TypeError", errorValue: "Cannot read properties of undefined (reading 'percent')",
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

const row = (n: number, status: Status, icing: string | undefined, file: string, over: Partial<Shelf[number]> = {}): Shelf[number] => ({ ...example(status).incident, id: id(`r${n}`), appName: "Crumb & Co", icing, file, ...over });
const SHELF: Shelf = [
  row(1, "apologized", "Sorry I trusted the coupon", "src/checkout.js"),
  row(2, "awaiting", "Sorry about the time zones", "convex/booking.ts", { line: 88, gel: "blue", relapses: 1, lastSeenAt: now - 9e7 }),
  row(3, "probation", "I forgot the empty cart", "src/cart.ts", { line: 12, lastSeenAt: now - 4e7 }),
  row(4, "investigating", undefined, "src/lib/tax.ts", { line: 7, lastSeenAt: now - 9000 }),
  row(6, "apologized", "I skipped the retry", "src/pay.ts", { practice: true }),
  ...Array.from({ length: 14 }, (_, n) => row(10 + n, n % 5 === 0 ? "muted" as const : "forgiven" as const, "Sorry about the empty list", `src/list${n}.ts`, { appName: n % 2 ? "Night Ferry" : "Crumb & Co", lastSeenAt: now - 6e8 - n * 1e8 })),
  row(5, "forgiven", "Sorry I ate the error", "server/mail.ts", { line: 141, lastSeenAt: now - 5e8 }),
];
const APPS: AppRow[] = [
  { id: id("a1"), name: "Crumb & Co", repo: "gh/crumb/shop", branch: "main", sourceRoot: "public", probationMinutes: 1440, webhookUrl: "https://example.convex.site/hooks/sentry/hq3m7xw2k9vbtn4dyc8j5rfz6pgs", hasSentrySecret: true, hasEntireSecret: true, lastHookAt: now - 240_000, lastHookError: undefined, checked: { file: "src/checkout.ts", agent: "Claude Code", at: now }, practicedAt: now - 9e6 },
  { id: id("a2"), name: "Night Ferry", repo: "et/night-ferry/web", branch: "main", sourceRoot: "", probationMinutes: 360, webhookUrl: "https://example.convex.site/hooks/sentry/p4gs", hasSentrySecret: false, hasEntireSecret: true, lastHookAt: undefined, lastHookError: undefined, checked: undefined, practicedAt: undefined },
];
const ask = async () => { await wait(); return { text: "No. I said so at the time, and I should have run it.", receipt: { quote: "I haven't run it with an unknown code, but it should be fine.", role: "agent" as const, at: "2026-12-20T10:01:00Z" } }; };
const NO_ACT = { save: wait, secret: wait, practice: wait, remove: wait, test: async () => ({ ok: false, message: "" }), link: async () => ({ code: "" }), unlink: wait };

export default function Preview() {
  const { "*": page = "" } = useParams();
  const { search } = useLocation();
  const status = (new URLSearchParams(search).get("s") ?? "apologized") as Status;
  const practice = new URLSearchParams(search).has("practice");
  const [data, setData] = useState(() => example(status, status === "in_review" ? { fixNumber: 12, fixState: { title: "Check coupon codes before using them", status: "open", checkedAt: now, gates: [{ key: "findings", outcome: "failed", blocking: true, findings: 2 }, { key: "human_review", outcome: "pending", blocking: true }] } } : { practice }));
  const screens: Record<string, ReactNode> = {
    shelf: <Frame><ShelfView incidents={SHELF} hasApp hasSentry hasChat /></Frame>,
    empty: <Frame><ShelfView incidents={[]} hasApp={false} hasSentry={false} hasChat={false} /></Frame>,
    incident: <Frame><IncidentView data={data} heading="Crumb & Co" canFollowFix onAsk={ask} probationLabel="24 hours" onAnswer={async (a) => { await wait(); setData(example(a === "accept" ? "accepted" : a === "forgive" ? "forgiven" : a === "fixed" ? "probation" : status)); }} aside={<ShareView data={data} problem={null} onPublish={wait} onVideo={wait} onDelete={wait} />} /></Frame>,
    setup: <Frame><SetupView apps={APPS} chats={{ chats: [{ id: id("c1"), platform: "telegram", lastMessageAt: now - 7e6 }], bot: "ExampleBot" }} act={{ save: wait, secret: wait, practice: wait, remove: wait, test: async () => { await wait(); return { ok: true, message: "Works. src/checkout.js was last written in a Claude Code session, in commit a41c09b." }; }, link: async () => { await wait(); return { code: "k7m2xw9qvbtn4dyc8j5r" }; }, unlink: wait }} account={<AccountView username="amara" act={{ signOut: wait, changePassword: async () => "The current password isn't right.", deleteAccount: async () => null }} />} /></Frame>,
    public: <main className="mx-auto max-w-[84rem] px-5 py-12 md:px-8"><PublicView onVote={() => {}} data={{ icing: "Sorry I trusted the coupon", body: data.apologies[0]?.body ?? "", cause: "", receipts: data.apologies[0]?.receipts ?? [], round: 1, agent: "Claude Code", model: "example-model", at: now, where: "checkout.js:23", errorType: "TypeError", crashes: 14, relapses: 0, status, gel: "red", seed: "x", probationStartedAt: undefined, probationEndsAt: undefined, votesYes: 31, votesNo: 9, myVote: null }} /></main>,
    demo: <main className="mx-auto max-w-[84rem] px-5 py-8 md:px-8"><DemoView live bot="ExampleBot" visitorId="x" linked={false} stage="idle" problem={null} shopError={null} onBreak={() => {}} onAnswer={wait} recorded={<Recording />} /></main>,
  };
  if (page.startsWith("game")) return <GamePreview kind={page.split("/")[1] ?? "ask"} />;
  if (page === "new") return <ToastHost><Frame><SetupView apps={[]} chats={{ chats: [], bot: "ExampleBot" }} act={NO_ACT} /></Frame></ToastHost>;
  if (screens[page]) return <ToastHost>{screens[page]}</ToastHost>;
  return <main className="p-8"><ul>{Object.keys(screens).map((k) => <li key={k}><a className="underline" href={`/preview/${k}`}>{k}</a></li>)}</ul></main>;
}

/** The game with made-up votes, so every state can be looked at. Never built into the site. */
function GamePreview({ kind }: { kind: string }) {
  const { search } = useLocation();
  const card = MISTAKES.find((m) => m.id === new URLSearchParams(search).get("id")) ?? MISTAKES[kind.startsWith("first") ? 0 : 1]!;
  const tallies = Object.fromEntries(MISTAKES.map((m, i) => [m.id, { forgave: 40 + i * 7, refused: 90 - i * 3 }]));
  const mine = Object.fromEntries(MISTAKES.slice(0, kind === "all" ? 7 : 27).map((m, i) => [m.id, i % 3 !== 0]));
  // The very first screen, before and after the first tap anyone ever makes.
  const opening = kind === "first" || kind === "firsttap";
  const verdict = kind === "yes" || kind === "firsttap" ? true : kind === "no" ? false : undefined;
  return (
    <ToastHost>
      <Nav><span className="tab px-1 text-soft">{opening ? 1 : 2} of 27</span><a href="/all" className="rounded-[7px] px-3 py-2.5">See all</a></Nav>
      <main id="main" className="mx-auto max-w-[84rem] px-5 pb-2 md:px-8 lg:pt-4">
        {kind === "first" && <p className="mb-3 max-w-[60ch] text-[1.08rem] leading-snug lg:mb-5 lg:text-[1.25rem]"><strong>Real mistakes made by AI.</strong> Read one, then decide if you'd forgive it.</p>}
        {kind === "all" ? <AllView onForget={async () => true} ready cards={MISTAKES} mine={mine} tallies={tallies} />
          : kind === "end" ? <FinishView cards={MISTAKES} mine={mine} tallies={tallies} telegram="https://t.me/ExampleBot" onAgain={() => {}} />
            : <CardView card={card} proof={{ id: card.id, checkedAt: now, agent: "Claude Code", model: "example-model", said: card.said.map(() => "2026-03-30T10:17:14Z") }} verdict={verdict} tally={verdict === undefined ? null : opening ? { forgave: 1, refused: 0 } : tallies[card.id]!} first={kind === "first"} last={false} onJudge={async () => "ok" as const} onNext={() => {}} />}
      </main>
      <About telegram="https://t.me/ExampleBot" />
    </ToastHost>
  );
}
