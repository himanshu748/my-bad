import { type ComponentProps, createContext, type ReactNode, use, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, NavLink } from "react-router";
import type { Status } from "../../convex/lib/states";
import { STATUS } from "../lib/format";

const TONE = { red: "bg-red text-white", blue: "bg-blue text-white", leaf: "bg-leaf text-white", ink: "bg-ink text-white", sun: "bg-sun text-ink" };
const Tag = ({ tone, children }: { tone: keyof typeof TONE; children: ReactNode }) => (
  <span className={`inline-block rounded-[5px] px-2 py-1 text-[0.8125rem] leading-none font-bold whitespace-nowrap ${TONE[tone]}`}>{children}</span>
);
export const StatusTag = ({ status, practice = false }: { status: Status; practice?: boolean }) => (
  <span className="inline-flex flex-wrap gap-1.5">
    {practice && <Tag tone="sun">Practice run</Tag>}
    {!(practice && status === "forgiven") && <Tag tone={STATUS[status].tone}>{STATUS[status].label}</Tag>}
  </span>
);

export const Wordmark = () => (
  <Link to="/" aria-label="My Bad, home" className="shout inline-block -rotate-2 rounded-[6px] bg-red px-2.5 pt-1.5 pb-1 text-[1.6rem] text-white transition-transform hover:rotate-0">My Bad</Link>
);

export function Nav({ children }: { children?: ReactNode }) {
  return (
    <header className="mx-auto flex w-full max-w-[84rem] items-center justify-between gap-3 px-5 py-4 md:px-8">
      <a href="#main" className="btn btn-ink sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50">Skip to the page</a>
      <Wordmark />
      <nav aria-label="Main" className="flex items-center gap-1 text-[0.98rem] font-semibold sm:gap-3">{children}</nav>
    </header>
  );
}

export const Tab = ({ to, children }: { to: string; children: ReactNode }) => (
  <NavLink to={to} className={({ isActive }) => `rounded-[7px] px-3 py-2.5 ${isActive ? "bg-ink text-white" : "hover:bg-white/60"}`}>{children}</NavLink>
);

const Dots = () => <span aria-hidden className="flex gap-1">{[0, 1, 2].map((i) => <i key={i} className="size-1.5 rounded-full bg-current" style={{ animation: `dots 1.2s ${i * 0.16}s infinite` }} />)}</span>;
export function Working({ what }: { what: string }) {
  return <p role="status" className="flex items-center gap-2 font-semibold">{what}<Dots /></p>;
}

/** The shape of what's coming, so nothing jumps when it lands. */
export const Bone = ({ className = "" }: { className?: string }) => <div aria-hidden className={`bone rounded-[10px] ${className}`} />;

export const Problem = ({ children, id }: { children: ReactNode; id?: string }) => (
  <p role="alert" id={id} className="rise rounded-[8px] border-l-[6px] border-red bg-white px-4 py-3 font-semibold">{children}</p>
);

/** A button that says what it's doing and can't be pressed twice. */
export function Do({ work, busy: busyWord, className = "btn-line", children, ...rest }: { work: () => Promise<unknown> | void; busy?: string } & Omit<ComponentProps<"button">, "onClick">) {
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async () => {
    setBusy(true);
    try { await work(); } finally { if (alive.current) setBusy(false); }
  };
  return <button type="button" {...rest} disabled={busy || rest.disabled} aria-busy={busy} className={`btn ${className}`} onClick={() => void run()}>{busy ? <>{busyWord ?? children}<Dots /></> : children}</button>;
}

/** Asks once more before something that can't be undone. */
export function Sure({ ask, yes, no = "Keep it", onYes, children }: { ask: string; yes: string; no?: string; onYes: () => Promise<unknown> | void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const label = useId();
  if (!open) return <button ref={back} type="button" className="btn btn-quiet" onClick={() => setOpen(true)}>{children}</button>;
  const close = () => { setOpen(false); setTimeout(() => back.current?.focus(), 0); };
  return (
    <div role="group" aria-labelledby={label} className="rise flex flex-wrap items-center gap-3" onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <span id={label} className="font-semibold">{ask}</span>
      <Do work={onYes} className="btn-red">{yes}</Do>
      <button type="button" autoFocus className="btn btn-quiet" onClick={close}>{no}</button>
    </div>
  );
}

const Toasts = createContext<(text: string) => void>(() => {});
export const useToast = () => use(Toasts);
export function ToastHost({ children }: { children: ReactNode }) {
  const [note, setNote] = useState<{ text: string; n: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((text: string) => {
    clearTimeout(timer.current);
    setNote((old) => ({ text, n: (old?.n ?? 0) + 1 }));
    timer.current = setTimeout(() => setNote(null), 4200);
  }, []);
  return (
    <Toasts value={say}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-5">
        {note && <p key={note.n} className="rise rounded-[8px] bg-ink px-4 py-3 font-semibold text-white shadow-[0_14px_30px_-10px_#000000a0]">{note.text}</p>}
      </div>
    </Toasts>
  );
}

/** Copies, says so, and falls back when the browser won't let it. */
export function useCopy(): (text: string, done?: string) => Promise<void> {
  const toast = useToast();
  return useCallback(async (text, done = "Copied") => {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      toast("Your browser blocked copying. Select the text and copy it yourself.");
    }
  }, [toast]);
}

export function CopyLine({ text, label }: { text: string; label: string }) {
  const copy = useCopy();
  return (
    <div className="mt-2 flex items-stretch gap-2">
      <input readOnly value={text} aria-label={label} className="field min-w-0 flex-1 text-[0.95rem]" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn btn-ink shrink-0" onClick={() => void copy(text, `${label} copied`)}>Copy<span className="sr-only"> {label}</span></button>
    </div>
  );
}

/** A password box you can look into. */
export function Secret({ className = "", ...rest }: ComponentProps<"input">) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input {...rest} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`field pr-[4.6rem] ${className}`} />
      <button type="button" aria-pressed={shown} aria-label={shown ? "Hide what I typed" : "Show what I typed"} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 min-w-[4.2rem] rounded-r-[8px] px-3 text-[0.92rem] font-bold underline underline-offset-4">{shown ? "Hide" : "Show"}</button>
    </span>
  );
}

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

/** True while the media query matches. Same breakpoint as the `lg:` classes. */
export function useWide(): boolean {
  const query = useMemo(() => matchMedia("(min-width: 68rem)"), []);
  const [wide, setWide] = useState(query.matches);
  useEffect(() => {
    const read = () => setWide(query.matches);
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, [query]);
  return wide;
}
