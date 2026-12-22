import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { visitorId as readVisitor } from "../lib/env";
import { errorText } from "../lib/format";
import { REPLAY } from "../lib/replay";
import { captureException, sentryOn } from "../lib/sentry";
import { Nav, useTitle } from "../views/bits";
import { Loading } from "../views/Frame";
import { type DemoStage, DemoView } from "../views/DemoView";
import { Bubble } from "./Landing";

const CART = [24, 3, 6];
/** Served as written, not bundled, so the stack trace names the real line. */
const SHOP = "/demo/checkout.js";

export function DemoPage() {
  useTitle("Break the demo | My Bad");
  const [visitorId] = useState(readVisitor);
  const info = useQuery(api.demo.info);
  const watch = useQuery(api.demo.watch, { visitorId });
  const allow = useMutation(api.demo.allow);
  const answer = useMutation(api.demo.answer);
  const ask = useAction(api.demo.ask);
  const [stage, setStage] = useState<DemoStage>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  /** The crash that was already here before this click. */
  const [before, setBefore] = useState<string | null>(null);

  const crash = watch?.crash;
  const fresh = crash && crash.incident.id !== before ? crash : undefined;
  useEffect(() => {
    if (stage !== "sent" || fresh) return;
    const id = setTimeout(() => setStage("stuck"), 45_000);
    return () => clearTimeout(id);
  }, [stage, fresh]);

  const breakIt = async () => {
    setBefore(crash?.incident.id ?? null);
    setStage("breaking");
    setProblem(null);
    setShopError(null);
    try {
      await allow({ visitorId });
    } catch (e) {
      setStage("idle");
      setProblem(errorText(e));
      return;
    }
    let shop: { total: (cart: number[], coupon: string) => number };
    try {
      shop = (await import(/* @vite-ignore */ `${location.origin}${SHOP}`)) as typeof shop;
    } catch {
      setStage("idle");
      setProblem("The shop didn't open. Reload and try again.");
      return;
    }
    try {
      const due = shop.total(CART, "SUMMER25");
      setStage("idle");
      setProblem(`It didn't crash. It charged $${due}. Someone fixed the demo.`);
    } catch (e) {
      setShopError(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      // Each visit is its own Sentry issue, so one person's crash isn't another's repeat.
      captureException(e, { tags: { "mybad.visitor": visitorId, demo: "yes" }, fingerprint: ["{{ default }}", visitorId, crypto.randomUUID()] });
      setStage("sent");
    }
  };

  return (
    <>
      <Nav><Link to="/signin?new" className="btn btn-ink">Connect your app</Link></Nav>
      <main id="main" tabIndex={-1} className="mx-auto outline-none max-w-[84rem] px-5 pt-6 pb-24 md:px-8 md:pt-10">
        {info === undefined ? <Loading what="Opening the shop" shape="cards" /> : (
          <DemoView
            live={info.live && sentryOn} bot={info.bot} visitorId={visitorId} linked={watch?.linked ?? false} stage={stage} problem={problem}
            {...(fresh ? { crash: fresh } : {})} shopError={shopError} onBreak={() => void breakIt()}
            onAsk={(question) => ask({ visitorId, question })}
            onAnswer={async (a, extra) => { await answer({ visitorId, answer: a, ...(extra?.complaint ? { complaint: extra.complaint } : {}) }); }}
            recorded={<Recording />}
          />
        )}
      </main>
    </>
  );
}

export function Recording() {
  return (
    <section className="grid gap-x-14 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div><h2 className="squeeze text-[2.2rem]">What happens next</h2><p className="mt-2 max-w-[38ch]">An example of the whole conversation, from crash to forgiven. Not a live one.</p></div>
      <ol className="flex flex-col gap-2.5 rounded-[14px] bg-white/60 p-4">{REPLAY.map((b, i) => <Bubble key={i} {...b} />)}</ol>
    </section>
  );
}
