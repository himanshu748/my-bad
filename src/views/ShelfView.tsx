import { useState } from "react";
import { Link } from "react-router";
import { slicesEaten } from "../../convex/lib/states";
import { Cake } from "../cake/Cake";
import { ago } from "../lib/format";
import { StatusTag, useNow } from "./bits";
import type { Shelf } from "./types";

export const needsYou = (i: Shelf[number]) => i.status === "awaiting" || i.status === "apologized";
interface Ready { hasApp: boolean; hasSentry: boolean; hasChat: boolean }
const PAGE = 12;

export function ShelfView({ incidents, ...ready }: { incidents: Shelf } & Ready) {
  const now = useNow();
  if (incidents.length === 0) return <Empty {...ready} />;
  const waiting = incidents.filter(needsYou);
  const rest = incidents.filter((i) => !needsYou(i));
  const [first, ...others] = waiting;

  return (
    <div className="grid gap-14">
      {first ? (
        <section className="grid items-center gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Link to={`/incidents/${first.id}`} aria-hidden tabIndex={-1}>
            <Cake text={first.icing ?? "One moment"} gel={first.gel} seed={first.id} eaten={slicesEaten(first, now)} width={1000} className="drop-shadow-[0_24px_24px_rgba(107,30,58,0.32)]" />
          </Link>
          <div>
            <h1 className="shout text-[clamp(3rem,6vw,5.4rem)] uppercase">{waiting.length === 1 ? "One apology for you" : `${waiting.length} apologies for you`}</h1>
            <p className="mt-5 text-[1.15rem]">{first.practice
              ? <>A practice run on {where(first)} in <strong>{first.appName}</strong>. Nothing is broken.</>
              : <><strong>{first.appName}</strong> broke at {where(first)}, {ago(first.lastSeenAt, now)}. <code className="break-words">{first.errorType}</code></>}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link to={`/incidents/${first.id}`} className="btn btn-red">{first.status === "awaiting" ? "Decide" : "Hear it out"}</Link>
            </div>
          </div>
        </section>
      ) : <h1 className="shout text-[clamp(3rem,7vw,6rem)] uppercase">Nothing to forgive right now</h1>}
      {others.length > 0 && <Rows title="Also waiting for you" rows={others} now={now} />}
      {rest.length > 0 && <Rows title="Everything else" rows={rest} now={now} sorted />}
      {!ready.hasSentry && <p className="label-card p-5 font-semibold">Only practice so far. <Link to="/setup" className="underline underline-offset-4">Connect Sentry</Link> to hear about real crashes.</p>}
    </div>
  );
}

const where = (i: Shelf[number]) => (i.file ? `${i.file.split("/").at(-1)}${i.line ? ` line ${i.line}` : ""}` : "an unknown file");

const KINDS = [["all", "All"], ["open", "Open"], ["forgiven", "Forgiven"], ["muted", "Muted"]] as const;
type Kind = (typeof KINDS)[number][0];
const is = (i: Shelf[number], kind: Kind) => kind === "all" || (kind === "open" ? i.status !== "forgiven" && i.status !== "muted" : i.status === kind);

function Rows({ title, rows: all, now, sorted = false }: { title: string; rows: Shelf; now: number; sorted?: boolean }) {
  const [kind, setKind] = useState<Kind>("all");
  const [app, setApp] = useState("");
  const [shown, setShown] = useState(PAGE);
  const apps = [...new Set(all.map((i) => i.appName))].sort();
  const matching = all.filter((i) => is(i, kind) && (!app || i.appName === app));
  const rows = matching.slice(0, shown);
  // A handful of rows needs no controls.
  const controls = sorted && all.length > 6;
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="squeeze text-[1.7rem]">{title}</h2>
        {controls && (
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
              {KINDS.filter(([k]) => k === "all" || all.some((i) => is(i, k))).map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setShown(PAGE); }} className={`btn min-h-11 px-3 ${kind === k ? "btn-ink" : "btn-line"}`}>{label}</button>)}
            </div>
            {apps.length > 1 && <select aria-label="App" value={app} onChange={(e) => { setApp(e.target.value); setShown(PAGE); }} className="field w-auto"><option value="">Every app</option>{apps.map((a) => <option key={a}>{a}</option>)}</select>}
          </div>
        )}
      </div>
      {rows.length === 0 && <p role="status" className="label-card mt-3 p-5">Nothing here matches. <button type="button" className="font-bold underline underline-offset-4" onClick={() => { setKind("all"); setApp(""); }}>Show everything</button></p>}
      <ul className="label-card mt-3 overflow-hidden empty:hidden">
        {rows.map((i) => (
          <li key={i.id} className="border-t border-rule first:border-t-0">
            <Link to={`/incidents/${i.id}`} className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 p-3 hover:bg-box-pale sm:grid-cols-[6rem_minmax(0,1fr)_auto_8rem] sm:gap-x-6 sm:pr-5">
              <span className="row-span-2 sm:row-span-1" aria-hidden><Cake text={i.icing ?? "One moment"} gel={i.gel} seed={i.id} eaten={slicesEaten(i, now)} width={220} live={false} /></span>
              <span className="min-w-0">
                <span className="block truncate font-bold">{i.icing ?? "Still reading the session"}</span>
                <span className="block truncate text-soft">{i.appName}, {where(i)}{i.practice ? "" : `, ${i.errorType}`}</span>
              </span>
              <span className="col-start-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 sm:col-start-auto"><StatusTag status={i.status} practice={i.practice} /><span className="text-[0.92rem] whitespace-nowrap text-soft sm:hidden">{ago(i.lastSeenAt, now)}</span></span>
              <span className="tab hidden text-right text-soft sm:block">{ago(i.lastSeenAt, now)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {matching.length > shown && <button type="button" className="btn btn-line mt-4" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, matching.length - shown)} more</button>}
    </section>
  );
}

function Empty({ hasApp, hasSentry, hasChat }: Ready) {
  const ready = hasSentry && hasChat;
  const [title, text, go] = !hasApp ? ["Which app does it look after?", "Add a repository and you'll have a practice apology from it before anything really breaks.", "Add your app"]
    : !hasSentry ? ["Try it before you need it", "Your app is added. Send yourself a practice apology, then connect Sentry for the real ones.", "Continue the setup"]
      : !hasChat ? ["Where should it say sorry?", "Your app is connected. Link a chat so the apology can reach your phone.", "Connect a chat"]
        : ["No apologies. Yet.", "It's listening. When something crashes, the apology lands in your chat and the cake lands here.", "Send a practice one"];
  return (
    <section className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <Cake text={ready ? "Nothing broke yet" : hasApp ? "Nearly ready" : "Set me up first"} gel="green" width={1000} className="drop-shadow-[0_24px_24px_rgba(107,30,58,0.32)]" />
      <div>
        <h1 className="shout text-[clamp(3rem,6vw,5.4rem)] uppercase">{title}</h1>
        <p className="mt-5 max-w-[42ch] text-[1.15rem]">{text}</p>
        <Link to="/setup" className={`btn mt-6 ${ready ? "btn-line" : "btn-red"}`}>{go}</Link>
      </div>
    </section>
  );
}
