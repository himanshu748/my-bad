import { useState } from "react";
import { slicesEaten } from "../../convex/lib/states";
import { Cake } from "../cake/Cake";
import { ago, day } from "../lib/format";
import { StatusTag, useCopy, useNow, useToast } from "./bits";
import type { Wall } from "./types";

export function PublicView({ data: d, onVote }: { data: Wall; onVote: (forgive: boolean) => Promise<unknown> | void }) {
  const now = useNow();
  const [mine, setMine] = useState<boolean | null>(d.myVote);
  const total = d.votesYes + d.votesNo;
  const toast = useToast();
  const copy = useCopy();
  // Shown at once, taken back if it didn't land.
  const vote = async (f: boolean) => {
    const old = mine;
    setMine(f);
    try { await onVote(f); } catch { setMine(old); toast("Your vote didn't go through. Try again"); }
  };
  const share = async () => {
    const url = location.href.replace("/a/", "/share/");
    if ("share" in navigator) await navigator.share({ title: d.icing, url }).catch(() => { /* closed the sheet */ });
    else await copy(url, "Link copied");
  };
  return (
    <article className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Cake text={d.icing} gel={d.gel} seed={d.seed} eaten={slicesEaten(d, now)} width={1200} className="drop-shadow-[0_30px_28px_rgba(107,30,58,0.36)]" />
      <div>
        <StatusTag status={d.status} />
        <h1 className="sr-only">{d.icing}</h1>
        <p className="mt-4 text-[1.3rem] leading-snug">{d.body}</p>
        {d.receipts.map((r) => (
          <blockquote key={r.quote} className={`mt-4 border-l-[5px] bg-white/70 py-2 pr-3 pl-4 ${r.role === "agent" ? "border-red" : "border-blue"}`}>
            <p className="font-semibold">“{r.quote}”</p>
            <footer className="text-[0.92rem] text-soft">{r.role === "agent" ? `The AI${d.agent ? `, in ${d.agent}` : ""}` : "The person"}{r.at ? `, ${day(r.at)}` : ""}</footer>
          </blockquote>
        ))}
        <p className="mt-4 text-soft">{d.where && <><code>{d.where}</code>, </>}{d.errorType}, {ago(d.at, now)}.{d.relapses > 0 && ` Broke again ${d.relapses === 1 ? "once" : `${d.relapses} times`} after a fix.`}</p>
        <div className="mt-8 border-t-2 border-ink pt-5">
          <h2 className="squeeze text-[1.7rem]">Would you forgive it?</h2>
          <div className="mt-3 flex gap-2.5">
            <button type="button" aria-pressed={mine === true} onClick={() => void vote(true)} className={`btn ${mine === true ? "btn-ink" : "btn-line"}`}>Yes <span className="tab">{d.votesYes}</span></button>
            <button type="button" aria-pressed={mine === false} onClick={() => void vote(false)} className={`btn ${mine === false ? "btn-ink" : "btn-line"}`}>No <span className="tab">{d.votesNo}</span></button>
          </div>
          {total > 0 && <p className="mt-3 text-soft" aria-live="polite">{Math.round((d.votesYes / total) * 100)}% would</p>}
          <button type="button" className="btn btn-quiet mt-3" onClick={() => void share()}>Share this apology</button>
        </div>
      </div>
    </article>
  );
}
