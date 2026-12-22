import { type ReactNode, useEffect, useState } from "react";
import { Link, NavLink } from "react-router";
import type { Status } from "../../convex/lib/states";
import { STATUS } from "../lib/format";

const TONE = { red: "bg-red text-white", blue: "bg-blue text-white", leaf: "bg-leaf text-white", ink: "bg-ink text-white", sun: "bg-sun text-ink" };

export const StatusTag = ({ status }: { status: Status }) => (
  <span className={`inline-block rounded-[5px] px-2 py-1 text-[0.8125rem] leading-none font-bold whitespace-nowrap ${TONE[STATUS[status].tone]}`}>{STATUS[status].label}</span>
);

export const Wordmark = () => (
  <Link to="/" aria-label="My Bad, home" className="shout inline-block -rotate-2 rounded-[6px] bg-red px-2.5 pt-1.5 pb-1 text-[1.6rem] text-white transition-transform hover:rotate-0">My Bad</Link>
);

export function Nav({ children }: { children?: ReactNode }) {
  return (
    <header className="mx-auto flex w-full max-w-[84rem] items-center justify-between gap-4 px-5 py-4 md:px-8">
      <Wordmark />
      <nav className="flex items-center gap-1 text-[0.98rem] font-semibold sm:gap-3">{children}</nav>
    </header>
  );
}

export const Tab = ({ to, children }: { to: string; children: ReactNode }) => (
  <NavLink to={to} className={({ isActive }) => `rounded-[7px] px-3 py-2.5 ${isActive ? "bg-ink text-white" : "hover:bg-white/60"}`}>{children}</NavLink>
);

export function Working({ what }: { what: string }) {
  return (
    <p role="status" className="flex items-center gap-2 font-semibold">
      {what}
      <span aria-hidden className="flex gap-1">{[0, 1, 2].map((i) => <i key={i} className="size-1.5 rounded-full bg-ink" style={{ animation: `dots 1.2s ${i * 0.16}s infinite` }} />)}</span>
    </p>
  );
}

export const Problem = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rise rounded-[8px] border-l-[6px] border-red bg-white px-4 py-3 font-semibold">{children}</p>
);

/** Keeps "5 minutes ago" honest without a fetch. */
export function useNow(every = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

export function useTitle(title: string) {
  useEffect(() => { document.title = title; }, [title]);
}
