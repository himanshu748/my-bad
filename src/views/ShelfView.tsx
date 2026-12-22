import { Link } from "react-router";
import { slicesEaten } from "../../convex/lib/states";
import { Cake } from "../cake/Cake";
import { ago } from "../lib/format";
import { StatusTag, useNow } from "./bits";
import type { Shelf } from "./types";

const NEEDS_YOU = new Set(["apologized", "awaiting"]);

export function ShelfView({ incidents, hasApp, hasChat }: { incidents: Shelf; hasApp: boolean; hasChat: boolean }) {
  const now = useNow();
  if (incidents.length === 0) return <Empty hasApp={hasApp} hasChat={hasChat} />;
  const waiting = incidents.filter((i) => NEEDS_YOU.has(i.status));
  const rest = incidents.filter((i) => !NEEDS_YOU.has(i.status));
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
            <p className="mt-5 text-[1.15rem]"><strong>{first.appName}</strong> broke at {where(first)}, {ago(first.lastSeenAt, now)}. <code className="break-words">{first.errorType}</code></p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link to={`/incidents/${first.id}`} className="btn btn-red">{first.status === "awaiting" ? "Decide" : "Hear it out"}</Link>
            </div>
          </div>
        </section>
      ) : <h1 className="shout text-[clamp(3rem,7vw,6rem)] uppercase">Nothing to forgive right now</h1>}
      {others.length > 0 && <Rows title="Also waiting for you" rows={others} now={now} />}
      {rest.length > 0 && <Rows title="Everything else" rows={rest} now={now} />}
    </div>
  );
}

const where = (i: Shelf[number]) => (i.file ? `${i.file.split("/").at(-1)}${i.line ? ` line ${i.line}` : ""}` : "an unknown file");

function Rows({ title, rows, now }: { title: string; rows: Shelf; now: number }) {
  return (
    <section>
      <h2 className="squeeze text-[1.7rem]">{title}</h2>
      <ul className="label-card mt-3 overflow-hidden">
        {rows.map((i) => (
          <li key={i.id} className="border-t border-rule first:border-t-0">
            <Link to={`/incidents/${i.id}`} className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 p-3 hover:bg-box-pale sm:grid-cols-[6rem_minmax(0,1fr)_auto_8rem] sm:gap-x-6 sm:pr-5">
              <span className="row-span-2 sm:row-span-1" aria-hidden><Cake text={i.icing ?? "One moment"} gel={i.gel} seed={i.id} eaten={slicesEaten(i, now)} width={220} live={false} /></span>
              <span className="min-w-0">
                <span className="block truncate font-bold">{i.icing ?? "Still reading the session"}</span>
                <span className="block truncate text-soft">{i.appName}, {where(i)}, {i.errorType}</span>
              </span>
              <span className="col-start-2 sm:col-start-auto"><StatusTag status={i.status} /></span>
              <span className="tab hidden text-right text-soft sm:block">{ago(i.lastSeenAt, now)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Empty({ hasApp, hasChat }: { hasApp: boolean; hasChat: boolean }) {
  const ready = hasApp && hasChat;
  return (
    <section className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <Cake text={ready ? "Nothing broke yet" : "Set me up first"} gel="green" width={1000} className="drop-shadow-[0_24px_24px_rgba(107,30,58,0.32)]" />
      <div>
        <h1 className="shout text-[clamp(3rem,6vw,5.4rem)] uppercase">{ready ? "No apologies. Yet." : hasApp ? "Where should it say sorry?" : "Which app does it look after?"}</h1>
        <p className="mt-5 max-w-[42ch] text-[1.15rem]">
          {ready ? "It's listening. When something crashes, the apology lands in your chat and the cake lands here."
            : hasApp ? "Your app is connected. Link a chat so the apology can reach you."
              : "Connect one app and one chat. It takes a Sentry secret and the address of your repository."}
        </p>
        <Link to="/setup" className={`btn mt-6 ${ready ? "btn-line" : "btn-red"}`}>{ready ? "Check the setup" : "Set it up"}</Link>
      </div>
    </section>
  );
}
