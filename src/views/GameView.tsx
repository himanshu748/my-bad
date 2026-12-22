import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Tally } from "../../convex/game";
import { recordingUrl, type Mistake } from "../../shared/mistakes";
import { Cake } from "../cake/Cake";
import type { Proof, Verdicts } from "../lib/game";
import { Sure, useCopy, useToast, Working } from "./bits";

const moment = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString("en", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const onDay = (at: number) => new Date(at).toLocaleDateString("en", { month: "long", day: "numeric" });

export function useShare() {
  const copy = useCopy();
  return async (title: string, url: string) => {
    if ("share" in navigator && matchMedia("(pointer: coarse)").matches) await navigator.share({ title, url }).catch(() => { /* closed the sheet */ });
    else await copy(`${title} ${url}`, "Copied. Paste it to a friend");
  };
}

interface CardProps {
  card: Mistake;
  proof?: Proof;
  verdict: boolean | undefined;
  tally: Tally | null;
  first: boolean;
  last: boolean;
  onJudge: (forgive: boolean) => Promise<"ok" | "slow" | "failed">;
  onNext: () => void;
}

/** One mistake: what happened, two buttons, then what everyone else said. */
export function CardView({ card, proof, verdict, tally, first, last, onJudge, onNext }: CardProps) {
  const toast = useToast();
  const share = useShare();
  const next = useRef<HTMLButtonElement>(null);
  const judged = verdict !== undefined;

  const judge = async (forgive: boolean) => {
    const r = await onJudge(forgive);
    if (r !== "ok") toast(r === "slow" ? "That was quick. Give it a minute" : "Your answer didn't go through. Try again");
  };
  // The buttons that had focus are gone, so the keyboard goes to what's next.
  const was = useRef({ id: card.id, judged });
  useEffect(() => {
    if (judged && was.current.id === card.id && !was.current.judged) next.current?.focus({ preventScroll: true });
    was.current = { id: card.id, judged };
  }, [card.id, judged]);

  return (
    <article aria-labelledby="what" className="grid items-center gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:gap-y-0">
      <div className="relative mx-auto w-full max-w-[25rem] sm:max-w-[32rem] lg:max-w-none">
        <div className={`transition-[transform,filter] duration-500 ${verdict === false ? "-rotate-3 saturate-[0.35]" : ""}`}>
          <Cake text={card.icing} seed={card.id} eaten={verdict ? 2 : 0} write width={1100} className="drop-shadow-[0_26px_24px_rgba(107,30,58,0.36)]" />
        </div>
        {judged && <p aria-hidden className={`stamp shout absolute top-[73%] left-1/2 rounded-[10px] border-[6px] bg-white/92 px-4 pt-2 pb-1 text-[clamp(2rem,9vw,3.6rem)] whitespace-nowrap uppercase ${verdict ? "border-leaf text-leaf" : "border-red text-red"}`}>{verdict ? "Forgiven" : "Not forgiven"}</p>}
      </div>
      <div>
        <p className="font-semibold text-soft">{card.who}, {card.source.when}</p>
        <h1 id="what" className="shout mt-1.5 text-[clamp(2.35rem,10.4vw,3.2rem)] lg:text-[clamp(3rem,4.6vw,4.4rem)]">{card.title}</h1>
        <p className="mt-3 max-w-[46ch] text-[1.12rem] leading-snug lg:mt-4 lg:text-[1.25rem]">{card.story}</p>
        {card.said.length > 0 && (
          <figure className="mt-3 border-l-[5px] border-red bg-white/70 py-2 pr-3 pl-4 lg:mt-5">
            {card.said.map((q) => <blockquote key={q} className="font-semibold">“{q}”</blockquote>)}
            <figcaption className="text-[0.92rem] text-soft">{card.who}, word for word</figcaption>
          </figure>
        )}
        {judged ? (
          <div className="rise mt-5 lg:mt-7">
            <Crowd tally={tally} verdict={verdict} />
            <p className="mt-4 max-w-[46ch] text-[1.08rem]"><strong>What happened next.</strong> {card.after}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button ref={next} type="button" className="btn btn-red min-h-[3.5rem] grow px-7 text-[1.2rem] sm:grow-0" onClick={onNext}>{last ? "See how you did" : "Next mistake"}</button>
              <button type="button" className="btn btn-quiet" onClick={() => void share(`${card.title}. Would you forgive it?`, `${location.origin}/s/${card.id}`)}>Ask a friend</button>
              <button type="button" className="btn btn-quiet" onClick={() => void judge(!verdict)}>Change my mind</button>
            </div>
            <Source card={card} proof={proof} />
          </div>
        ) : (
          <div className="mt-5 lg:mt-7">
            <h2 className={first ? "squeeze text-[1.35rem]" : "sr-only"}>Do you forgive it?</h2>
            <div className="mt-2 grid max-w-[32rem] grid-cols-2 gap-3">
              <button type="button" className="btn min-h-[3.75rem] bg-leaf text-[1.2rem] text-white hover:bg-[#095528]" onClick={() => void judge(true)}>Forgive</button>
              <button type="button" className="btn btn-red min-h-[3.75rem] text-[1.2rem]" onClick={() => void judge(false)}>Don't forgive</button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

/** Only ever counts real answers, and says so when there are hardly any. */
export function Crowd({ tally, verdict }: { tally: Tally | null; verdict: boolean }) {
  const all = tally ? tally.forgave + tally.refused : 0;
  if (!tally) return <p role="status" className="squeeze min-h-[4.6rem] text-[1.6rem]">Counting the votes</p>;
  const yes = all > 0 ? Math.round((tally.forgave / all) * 100) : 0;
  const same = verdict ? tally.forgave : tally.refused;
  return (
    <div className="max-w-[32rem]">
      <p role="status" className="squeeze text-[1.6rem]">
        {all <= 1 ? "You're the first to judge this one" : same === 1 ? `You're the only one of ${all} who ${verdict ? "forgave" : "didn't forgive"} it` : `${Math.round((same / all) * 100)}% of ${all.toLocaleString("en")} people agree with you`}
      </p>
      <div aria-hidden className="mt-2 flex h-9 overflow-hidden rounded-[8px] bg-red text-[0.95rem] font-bold text-white">
        <span className="grid place-items-center bg-leaf transition-[width] duration-700" style={{ width: `${yes}%` }}>{yes >= 14 && `${yes}%`}</span>
        <span className="grid grow place-items-center">{yes <= 86 && `${100 - yes}%`}</span>
      </div>
      <p className="tab mt-1.5 flex justify-between font-semibold"><span>{tally.forgave.toLocaleString("en")} forgave</span><span>{tally.refused.toLocaleString("en")} didn't</span></p>
    </div>
  );
}

function Source({ card, proof }: { card: Mistake; proof?: Proof }) {
  const s = card.source;
  if (s.kind === "news") return <p className="mt-4 text-soft">This one is from the news. <a className="font-semibold text-ink underline underline-offset-4" href={s.url} target="_blank" rel="noreferrer">Read it at {s.name}</a></p>;
  return (
    <details className="mt-3 max-w-[34rem]">
      <summary className="font-semibold">How do you know it said that?</summary>
      <div className="rise rounded-[10px] bg-white p-4">
        <p>The AI's work was recorded with Entire, and the team made the recording public. Our server opened it{proof ? ` on ${onDay(proof.checkedAt)}` : ""} and found these words, letter by letter.</p>
        <ol className="mt-3 grid gap-2.5">
          {card.said.map((q, i) => (
            <li key={q} className="border-l-[5px] border-red pl-3"><q className="font-semibold">{q}</q><span className="block text-[0.92rem] text-soft">{[moment(proof?.said[i]), proof?.agent, proof?.model].filter(Boolean).join(", ")}</span></li>
          ))}
        </ol>
        <a className="mt-3 inline-block font-semibold underline underline-offset-4" href={recordingUrl(s)} target="_blank" rel="noreferrer">Open the recording</a>
      </div>
    </details>
  );
}

/** The end: how this person judged, next to everyone else. */
export function FinishView({ cards, mine, tallies, telegram, onAgain }: { cards: Mistake[]; mine: Verdicts; tallies: Record<string, Tally> | null; telegram: string | null; onAgain: () => void }) {
  const share = useShare();
  const judged = cards.filter((c) => c.id in mine);
  const forgave = judged.filter((c) => mine[c.id]).length;
  // Everyone else means everyone but you.
  let yes = 0, all = 0;
  for (const c of judged) {
    const t = tallies?.[c.id];
    if (!t) continue;
    yes += t.forgave - (mine[c.id] ? 1 : 0);
    all += t.forgave + t.refused - 1;
  }
  const rate = judged.length > 0 ? forgave / judged.length : 0;
  const kind = rate >= 0.67 ? "You're a soft touch" : rate <= 0.33 ? "You're a tough judge" : "You're a fair judge";
  return (
    <article aria-labelledby="end" className="grid items-center gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
      <Cake text={rate >= 0.67 ? "Thank you, really" : rate <= 0.33 ? "We'll do better" : "Fair enough"} seed="end" gel="green" eaten={forgave > 0 ? 2 : 0} width={1100} className="drop-shadow-[0_26px_24px_rgba(107,30,58,0.36)]" />
      <div>
        <h1 id="end" className="shout text-[clamp(2.8rem,12vw,4rem)] lg:text-[clamp(3.4rem,5.4vw,5.2rem)]">{kind}</h1>
        <p className="mt-4 text-[1.3rem] leading-snug">You forgave {forgave} of {judged.length} mistakes.{all > 0 && ` Everyone else forgave ${Math.round((yes / all) * 100)}% of the time.`}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="btn btn-red min-h-[3.25rem] px-6" onClick={() => void share(`I forgave AI for ${forgave} of ${judged.length} real mistakes. How many would you?`, `${location.origin}/`)}>Challenge a friend</button>
          <Link to="/all" className="btn btn-line min-h-[3.25rem]">See all the mistakes</Link>
          <button type="button" className="btn btn-quiet" onClick={onAgain}>Go round again</button>
        </div>
        {telegram && <p className="mt-6"><a className="font-semibold underline underline-offset-4" href={telegram} target="_blank" rel="noreferrer">Get one a day on Telegram</a></p>}
      </div>
    </article>
  );
}

const Item = ({ q, children }: { q: string; children: ReactNode }) => <div><h3 className="squeeze text-[1.3rem]">{q}</h3><p className="mt-1.5">{children}</p></div>;
export function About({ telegram }: { telegram: string | null }) {
  return (
    <footer className="mt-14 bg-box-pale lg:mt-20">
      <div className="mx-auto max-w-[84rem] px-5 py-12 md:px-8 lg:py-16">
        <h2 className="shout text-[clamp(2.4rem,7vw,4rem)]">Every one of these happened</h2>
        <div className="mt-6 grid gap-7 md:grid-cols-3 md:gap-10">
          <Item q="Where they come from">Half were in the news, and each links to its source. The rest come from public recordings of AIs at work, made with Entire. A card only shows up once our server has found the AI's words in the recording.</Item>
          <Item q="Who votes">People like you, one vote each. No sign-up. The counts are live and start at zero.</Item>
          <Item q="What we made up">Only the words on the cakes. Everything in quote marks is real.</Item>
        </div>
        <p className="mt-9 flex flex-wrap gap-x-6 gap-y-1 border-t-2 border-ink pt-3 font-semibold">
          <Link className="py-2.5 underline underline-offset-4" to="/all">All the mistakes</Link>
          {telegram && <a className="py-2.5 underline underline-offset-4" href={telegram} target="_blank" rel="noreferrer">One a day on Telegram</a>}
          <Link className="py-2.5 underline underline-offset-4" to="/makers">For people who build with AI</Link>
          <span className="py-2.5 font-normal">Made for Build Break with Convex, Entire, Photon and Sentry</span>
        </p>
      </div>
    </footer>
  );
}

/** Everything on one page, for people who'd rather browse. */
export function AllView({ cards, ready, mine, tallies, onForget }: { onForget: () => Promise<boolean>; cards: Mistake[]; ready: boolean; mine: Verdicts; tallies: Record<string, Tally> | null }) {
  const [show, setShow] = useState<"all" | "news" | "recording">("all");
  const toast = useToast();
  const rows = cards.filter((c) => show === "all" || c.source.kind === show);
  return (
    <>
      <h1 className="shout text-[clamp(3rem,13vw,6rem)]">All the mistakes</h1>
      <p className="mt-3 max-w-[52ch] text-[1.15rem]">All real, all with where they came from. You see how others voted once you've voted.</p>
      <div role="group" aria-label="Show" className="mt-5 flex flex-wrap gap-2">
        {([["all", "All"], ["news", "From the news"], ["recording", "From recordings"]] as const).map(([k, label]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`btn ${show === k ? "btn-ink" : "btn-line"}`}>{label}</button>)}
      </div>
      {/* Shown together, so the list doesn't shuffle while someone reads it. */}
      {!ready && <div className="mt-8"><Working what="Opening the recordings" /></div>}
      <ul hidden={!ready} className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => {
          const t = tallies?.[c.id], all = t ? t.forgave + t.refused : 0;
          return (
            <li key={c.id} className="label-card relative flex flex-col p-5">
              <p className="text-[0.95rem] font-semibold text-soft">{c.who}, {c.source.when}</p>
              <h2 className="squeeze mt-1 text-[1.5rem]"><Link to={`/m/${c.id}`} className="after:absolute after:inset-0 after:rounded-[10px]">{c.title}</Link></h2>
              <p className="mt-auto flex flex-wrap items-baseline justify-between gap-x-4 pt-4">
                {c.id in mine ? <span className={`font-bold ${mine[c.id] ? "text-leaf" : "text-red"}`}>{mine[c.id] ? "You forgave it" : "You didn't forgive it"}{all > 1 && <span className="font-normal text-ink">, {Math.round((t!.forgave / all) * 100)}% of {all} did</span>}</span> : <span className="font-bold">Judge it</span>}
                <a className="relative py-1 text-[0.95rem] underline underline-offset-4" href={c.source.kind === "news" ? c.source.url : recordingUrl(c.source)} target="_blank" rel="noreferrer">{c.source.kind === "news" ? c.source.name : "Recording"}<span className="sr-only"> about: {c.title}</span></a>
              </p>
            </li>
          );
        })}
      </ul>
      {ready && Object.keys(mine).length > 0 && (
        <div className="mt-8"><Sure ask="Take back every vote you've cast?" yes="Take them back" no="Keep them" onYes={async () => { toast((await onForget()) ? "Done. Your votes no longer count" : "That didn't go through. Try again"); }}>Take back my votes</Sure></div>
      )}
    </>
  );
}
