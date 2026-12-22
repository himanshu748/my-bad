import { type FormEvent, type ReactNode, useState } from "react";
import { slicesEaten } from "../../convex/lib/states";
import { Cake } from "../cake/Cake";
import { ago, clock, day, dayOf, errorText, left } from "../lib/format";
import { AskBox, type Said } from "./AskBox";
import { Problem, StatusTag, useNow, useToast, useWide, Working } from "./bits";
import type { Apology, CrashDetail, OnAnswer } from "./types";

interface Props {
  data: CrashDetail;
  onAnswer: OnAnswer;
  onAsk?: (question: string) => Promise<Said>;
  canFollowFix: boolean;
  probationLabel: string;
  aside?: ReactNode;
  heading: string;
}

export function IncidentView({ data, onAnswer, onAsk, canFollowFix, probationLabel, aside, heading }: Props) {
  const { incident: i, apologies, events } = data;
  const now = useNow();
  const wide = useWide();
  const a = apologies[0];
  const place = i.file ? `${i.file.split("/").at(-1)}${i.line ? ` line ${i.line}` : ""}` : "an unknown file";
  // On a phone the question comes after the apology, not before it.
  const answers = <Answers practice={i.practice} status={i.status} basis={a?.basis} onAnswer={onAnswer} canFollowFix={canFollowFix} probationLabel={probationLabel} endsAt={i.probationEndsAt} now={now} />;

  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="min-w-0 lg:sticky lg:top-6 lg:self-start">
        <Cake text={a?.icing ?? "One moment"} gel={i.gel} seed={i.id} eaten={slicesEaten(i, now)} write width={1100} className="drop-shadow-[0_24px_24px_rgba(107,30,58,0.32)]" />
        {wide && <div className="mt-6">{answers}</div>}
      </div>

      <div className="min-w-0">
        <StatusTag status={i.status} practice={i.practice} />
        <h1 className="squeeze mt-3 text-[clamp(2rem,3.6vw,3rem)]">{i.practice ? `Practising on ${place}` : `${heading} broke at ${place}`}</h1>
        {i.practice ? <p className="mt-2 text-[1.1rem]">Nothing is broken in {heading}. This is what a real one looks like.</p> : <p className="mt-2 break-words"><code>{i.errorType}: {i.errorValue}</code></p>}
        {i.codeLine && <pre tabIndex={0} aria-label="The line that crashed" className="mt-3 overflow-x-auto rounded-[8px] bg-ink px-4 py-3 text-[0.92rem] text-white"><code><span className="text-box select-none">{i.line ? `${i.line}  ` : ""}</span>{i.codeLine}</code></pre>}
        {!i.practice && <p className="tab mt-3 text-soft">
          {i.crashes === 1 ? "1 crash" : `${i.crashes} crashes`}, last {ago(i.lastSeenAt, now)}{i.environment ? ` in ${i.environment}` : ""}.{" "}
          {i.issueUrl && <a href={i.issueUrl} target="_blank" rel="noreferrer" className="font-semibold text-ink underline underline-offset-4">Open in Sentry</a>}
        </p>}

        {i.status === "investigating" && <div className="mt-6"><Working what={i.relapses > 0 ? "It broke again. Reading that session once more" : "Reading the session that wrote this"} /></div>}
        {a && <Letter apology={a} practice={i.practice}>{!wide && <div className="mt-6 border-t-2 border-ink pt-5">{answers}</div>}</Letter>}
        {!a && !wide && <div className="mt-6">{answers}</div>}
        {onAsk && a?.basis === "session" && <AskBox onAsk={onAsk} />}
        {i.fixState && <Fix number={i.fixNumber} state={i.fixState} now={now} />}
        {apologies.length > 1 && (
          <details className="mt-8">
            <summary className="cursor-pointer font-bold">Earlier apologies ({apologies.length - 1})</summary>
            {apologies.slice(1).map((old) => <blockquote key={old.round} className="mt-3 border-l-4 border-box-deep pl-4">{old.body}</blockquote>)}
          </details>
        )}
        {aside}
        <section className="mt-10">
          <h2 className="squeeze text-[1.5rem]">What happened</h2>
          <ol className="mt-3">
            {events.map((e, n) => (
              <li key={e.id}>
                {dayOf(e.at, now) !== dayOf(events[n - 1]?.at ?? now, now) && <p className="border-t border-rule pt-3 pb-1 font-bold">{dayOf(e.at, now)}</p>}
                <div className="flex gap-4 border-t border-rule py-2.5">
                <time className="tab w-[4.6rem] shrink-0 text-soft" dateTime={new Date(e.at).toISOString()}>{clock(e.at)}</time>
                <span className="min-w-0 break-words">{e.text}</span></div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function Letter({ apology: a, practice, children }: { apology: Apology; practice: boolean; children?: ReactNode }) {
  return (
    <article className="label-card mt-6 p-5 sm:p-6">
      <p className="text-[1.2rem] leading-relaxed">{a.body}</p>
      {a.receipts.length > 0 && (
        <div className="mt-5 grid gap-3">
          {a.receipts.map((r) => (
            <blockquote key={r.quote} className={`border-l-[5px] pl-4 ${r.role === "agent" ? "border-red" : "border-blue"}`}>
              <p className="font-semibold">“{r.quote}”</p>
              <footer className="mt-0.5 text-[0.92rem] text-soft">{r.role === "agent" ? `The AI${a.session ? `, in ${a.session.agent}` : ""}` : "You"}{r.at ? `, ${day(r.at)}` : ""}</footer>
            </blockquote>
          ))}
        </div>
      )}
      {children}
      <dl className="mt-6 grid gap-3 border-t-2 border-ink pt-4">
        {!(practice && a.writer === "template") && <>
          <div><dt className="font-bold">{practice ? "What could go wrong" : "Why it broke"}</dt><dd>{a.cause}</dd></div>
          <div><dt className="font-bold">{practice ? "What would prevent it" : "What would fix it"}</dt><dd>{a.plan}</dd></div>
        </>}
        {a.commit && (
          <div>
            <dt className="font-bold">Where it came from</dt>
            <dd>
              Commit <code>{a.commit.sha.slice(0, 7)}</code>, “{a.commit.subject}”, {day(a.commit.at)}.{" "}
              {a.commit.addedTheLine ? "Its diff added this exact line." : "It's the newest change to this file with a record, so it may not have added this exact line."}
              {a.session && ` Written with ${a.session.agent}${a.session.model ? ` (${a.session.model})` : ""}${a.session.agentPercentage !== undefined ? `, ${Math.round(a.session.agentPercentage)}% by the AI` : ""}.`}
            </dd>
          </div>
        )}
        {a.note && <div><dt className="font-bold">What I couldn't find</dt><dd>{a.note}</dd></div>}
      </dl>
      <p className="mt-4 text-[0.92rem] text-soft">
        {a.writer === "template" ? "Written without a model." : `Worded by ${a.writer}.`}
        {a.droppedQuotes > 0 && ` ${a.droppedQuotes === 1 ? "1 quote was" : `${a.droppedQuotes} quotes were`} cut because ${a.droppedQuotes === 1 ? "it isn't" : "they aren't"} in the session.`}
      </p>
    </article>
  );
}

function Fix({ number, state, now }: { number?: number; state: NonNullable<CrashDetail["incident"]["fixState"]>; now: number }) {
  return (
    <section className="mt-8">
      <h2 className="squeeze text-[1.5rem]">Change {number} on Entire</h2>
      <p className="mt-1">{state.error ?? `${state.title ? `“${state.title}”. ` : ""}${state.status === "merged" ? "Merged" : state.status === "open" ? "Open" : state.status}, checked ${ago(state.checkedAt, now)}.`}</p>
      {state.gates.length > 0 && (
        <ul className="mt-3">
          {state.gates.map((g) => (
            <li key={g.key} className="flex justify-between gap-4 border-t border-rule py-2">
              <span>{g.key.replace(/_/g, " ")}{g.blocking ? "" : " (optional)"}</span>
              <span className="font-bold">{g.outcome.replace(/_/g, " ")}{g.findings ? `, ${g.findings} findings` : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const SAID: Record<Parameters<OnAnswer>[0], string> = {
  accept: "Apology accepted", reject: "It's trying again", fixed: "Marked as fixed", forgive: "Forgiven", mute: "Muted. Unmute it here any time", unmute: "Listening again",
};

function Answers({ practice, status, basis, onAnswer, canFollowFix, probationLabel, endsAt, now }: {
  practice: boolean; status: CrashDetail["incident"]["status"]; basis?: Apology["basis"]; onAnswer: OnAnswer; canFollowFix: boolean; probationLabel: string; endsAt?: number; now: number;
}) {
  const [open, setOpen] = useState<"reject" | "fixed" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const toast = useToast();
  const send = async (...args: Parameters<OnAnswer>) => {
    setBusy(true);
    setProblem(null);
    try {
      await onAnswer(...args);
      toast(status === "awaiting" && args[0] === "reject" ? "More probation, then" : args[0] === "fixed" && args[1]?.fixNumber ? `Following change ${args[1].fixNumber}` : SAID[args[0]]);
      setOpen(null);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (open === "reject") void send("reject", { complaint: String(f.get("complaint") ?? "") });
    else {
      const n = String(f.get("change") ?? "").replace("#", "").trim();
      void send("fixed", n ? { fixNumber: Number(n) } : {});
    }
  };

  const fixedButton = <button type="button" disabled={busy} className="btn btn-line" onClick={() => (canFollowFix ? setOpen(open === "fixed" ? null : "fixed") : void send("fixed"))}>It's fixed</button>;
  const line: Record<typeof status, string> = {
    investigating: "It's still working out what it did.",
    apologized: practice && basis !== "session" ? "No session to apologise for. Check the file or the branch in Setup." : basis === "session" ? "Is that good enough?" : "No AI session was found, so there's nobody to forgive. Mark it fixed when it is.",
    accepted: "Accepted. It isn't over until it's fixed.",
    in_review: "Probation starts when the change merges.",
    probation: `Probation: ${probationLabel} with no crash. ${endsAt ? left(endsAt, now) : ""}`,
    awaiting: "It stayed quiet. Do you forgive it?",
    forgiven: practice ? "That's the whole thing. The next one will be real." : "Forgiven. If it ever breaks again, the cake comes back whole.",
    muted: "Muted. Crashes are still counted.",
  };

  return (
    <div>
      <p className="squeeze text-[1.45rem]" aria-live="polite">{line[status]}</p>
      <div className="mt-3 flex flex-wrap gap-2.5">
        {status === "apologized" && basis === "session" && <button type="button" disabled={busy} className="btn btn-ink" onClick={() => void send("accept")}>Accept</button>}
        {(status === "apologized" || status === "accepted") && basis === "session" && <button type="button" disabled={busy} className="btn btn-line" onClick={() => setOpen(open === "reject" ? null : "reject")}>Not good enough</button>}
        {!practice && ["apologized", "accepted", "in_review"].includes(status) && fixedButton}
        {status === "awaiting" && <button type="button" disabled={busy} className="btn btn-red" onClick={() => void send("forgive")}>Forgive</button>}
        {status === "awaiting" && <button type="button" disabled={busy} className="btn btn-line" onClick={() => void send("reject")}>Not yet</button>}
        {status === "probation" && <button type="button" disabled={busy} className="btn btn-line" onClick={() => void send("forgive")}>Forgive early</button>}
        {status === "muted"
          ? <button type="button" disabled={busy} className="btn btn-line" onClick={() => void send("unmute")}>Unmute</button>
          : status !== "forgiven" && !practice && <button type="button" disabled={busy} className="btn btn-quiet" onClick={() => void send("mute")}>Mute</button>}
      </div>
      {open && (
        <form onSubmit={submit} className="rise label-card mt-4 max-w-[30rem] p-4">
          {open === "reject" ? (
            <><label htmlFor="complaint" className="font-bold">What was wrong with it?</label>
              <input id="complaint" name="complaint" maxLength={300} autoFocus className="field mt-1.5" placeholder="You never said why you skipped the test" autoComplete="off" /></>
          ) : (
            <><label htmlFor="change" className="font-bold">Change number on Entire</label>
              <input id="change" name="change" inputMode="numeric" pattern="#?[0-9]{1,7}" autoFocus className="field mt-1.5" placeholder="12" autoComplete="off" />
              <p className="mt-1.5 text-[0.92rem] text-soft">Leave it empty if the fix is already live.</p></>
          )}
          <button className="btn btn-ink mt-3" disabled={busy}>{open === "reject" ? "Make it try again" : "Start probation"}</button>
        </form>
      )}
      {problem && <div className="mt-4"><Problem>{problem}</Problem></div>}
    </div>
  );
}
