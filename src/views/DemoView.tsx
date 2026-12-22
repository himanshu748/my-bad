import { type ReactNode, useEffect, useRef } from "react";
import { Cake } from "../cake/Cake";
import { Problem, Working } from "./bits";
import { IncidentView } from "./IncidentView";
import type { Said } from "./AskBox";
import type { CrashDetail, OnAnswer } from "./types";

export type DemoStage = "idle" | "breaking" | "sent" | "stuck";
interface Props {
  live: boolean; bot: string | null; visitorId: string; linked: boolean; stage: DemoStage; problem: string | null;
  crash?: CrashDetail; onBreak: () => void; onAnswer: OnAnswer; onAsk?: (q: string) => Promise<Said>; shopError: string | null; recorded: ReactNode;
}

const CART = [["Sheet cake, vanilla", 24], ["Candles", 3], ["Extra roses", 6]] as const;

export function DemoView({ live, bot, visitorId, linked, stage, problem, crash, onBreak, onAnswer, onAsk, shopError, recorded }: Props) {
  // On a phone everything after the click happens below the fold.
  const next = useRef<HTMLDivElement>(null);
  const where = crash ? "crash" : stage === "sent" ? "sent" : "";
  useEffect(() => { if (where) next.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [where]);
  return (
    <div className="grid gap-14">
      <section className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
        <div>
          <h1 className="shout text-[clamp(3.4rem,8.4vw,7.6rem)] uppercase">Go on. Break it.</h1>
          <p className="mt-6 max-w-[46ch] text-[1.15rem]">
            This shop's checkout was written by an AI, with one bad assumption left in. Use the old coupon and it really crashes, in your browser. Sentry sees it and the AI has to explain itself.
          </p>
          {bot && live && (
            <div className="mt-7">
              {linked
                ? <p className="squeeze inline-block rounded-[6px] bg-leaf px-3 py-2 text-[1.2rem] text-white">Your Telegram is linked. Watch your phone.</p>
                : <><a href={`https://t.me/${bot}?start=d-${visitorId}`} target="_blank" rel="noreferrer" className="btn btn-line">Get the apology on Telegram</a><p className="mt-2 text-[0.95rem] text-soft">Optional. Without it, the apology shows up on this page.</p></>}
            </div>
          )}
        </div>
        <div className="label-card self-start p-5 sm:p-6">
          <h2 className="squeeze flex items-baseline justify-between border-b-2 border-ink pb-2 text-[1.6rem]">Crumb & Co <span className="text-[1rem] font-semibold text-soft">Checkout</span></h2>
          <ul className="tab">{CART.map(([name, price]) => <li key={name} className="flex justify-between border-b border-rule py-2.5"><span>{name}</span><span>${price}</span></li>)}</ul>
          <div className="mt-4">
            <label htmlFor="coupon" className="font-bold">Coupon</label>
            <input id="coupon" readOnly value="SUMMER25" className="field mt-1.5" />
            <p className="mt-1.5 text-[0.92rem] text-soft">From an email you got in August.</p>
          </div>
          <button type="button" className="btn btn-red mt-4 w-full" onClick={onBreak} disabled={!live || stage === "breaking" || (stage === "sent" && !crash)} aria-busy={stage === "breaking"}>{stage === "breaking" ? "Paying" : crash ? "Break it again" : "Pay with the coupon"}</button>
          {shopError && <p role="alert" className="rise mt-3 rounded-[8px] bg-ink px-4 py-3 text-white"><code className="break-words">{shopError}</code></p>}
          {!live && <p className="mt-3 text-[0.95rem]">The live shop is closed right now. The example below shows how it goes.</p>}
        </div>
      </section>
      {problem && <Problem>{problem}</Problem>}
      <div ref={next} className="scroll-mt-6">
      {crash ? <section aria-label="Your crash"><IncidentView data={crash} onAnswer={onAnswer} {...(onAsk ? { onAsk } : {})} canFollowFix={false} probationLabel="2 minutes" heading="Crumb & Co" /></section>
        : stage === "sent" ? (
          <section className="grid items-center gap-8 md:grid-cols-[minmax(0,24rem)_1fr]"><Cake text="One moment" width={700} />
            <ol className="grid gap-3 text-[1.1rem]">
              <li className="font-semibold text-leaf">✓ The checkout crashed in your browser</li>
              <li><Working what="Sentry is telling My Bad about it" /></li>
              <li className="text-soft">Then the AI reads its old session</li>
              <li className="text-soft">Then it says sorry, here{linked ? " and on your phone" : ""}</li>
            </ol></section>
        ) : stage === "stuck" ? (
          <Problem>Sentry hasn't called back yet. It sometimes takes a minute. This page will update by itself when it does.</Problem>
        ) : recorded}
      </div>
    </div>
  );
}
