import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { findQuote } from "../../convex/lib/quotes";
import { Cake } from "../cake/Cake";
import { cakePicture } from "../cake/picture";
import { REPLAY, SAMPLE_SESSION } from "../lib/replay";
import { Nav, StatusTag, useTitle } from "../views/bits";

const OPENERS = ["Sorry about line 23", "I said it was tested", "Sorry I trusted the coupon"];

export function Landing() {
  useTitle("My Bad: your AI broke it, so it says sorry");
  return (
    <>
      <Nav>
        <Link to="/demo" className="hidden rounded-[7px] px-3 py-2.5 hover:bg-white/60 sm:block">Live demo</Link>
        <Link to="/signin" className="btn btn-ink" onPointerEnter={() => void import("../Live")}>Sign in</Link>
      </Nav>
      <main id="main">
        <Hero />
        <Replay />
        <Contents />
        <Receipts />
        <Last />
      </main>
    </>
  );
}

function Hero() {
  const [icing, setIcing] = useState(OPENERS[0]!);
  const [draft, setDraft] = useState("");
  const touched = useRef(false);

  useEffect(() => {
    let i = 0;
    const id = setInterval(() => {
      if (touched.current || document.hidden) return;
      i = (i + 1) % OPENERS.length;
      setIcing(OPENERS[i]!);
    }, 5200);
    return () => clearInterval(id);
  }, []);

  // The cake is iced a moment after the typing stops.
  useEffect(() => {
    if (!draft.trim()) return;
    const id = setTimeout(() => setIcing(draft.trim()), 450);
    return () => clearTimeout(id);
  }, [draft]);
  const [saving, setSaving] = useState<"" | "busy" | "done">("");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim() || icing;
    setSaving("busy");
    try { await cakePicture({ text, gel: "red", eaten: 0, seed: "my-bad" }); setSaving("done"); } catch { setSaving(""); }
  };

  return (
    <section className="relative mx-auto max-w-[84rem] px-5 pb-16 md:px-8 lg:pb-24">
      <h1 className="shout pt-4 text-center text-[clamp(3.9rem,19vw,8rem)] uppercase md:text-[clamp(5rem,11.3vw,10.4rem)] md:whitespace-nowrap">
        <span className="block">Your AI broke it</span>
        <span className="block text-red">Now it says sorry</span>
      </h1>
      <div className="relative mt-5 grid items-end gap-8 lg:-mt-5 lg:grid-cols-[17.5rem_minmax(0,1fr)_16rem] lg:gap-7">
        <div className="order-2 lg:order-1 lg:pb-6">
          <p className="max-w-[34ch] text-[1.2rem] leading-snug">
            When code your AI wrote crashes in production, My Bad finds the session that wrote it and texts you an apology. It quotes itself.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/demo" className="btn btn-red">Break the demo</Link>
            <Link to="/signin?new" className="btn btn-line">Connect your app</Link>
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <Cake text={icing} write width={1200} className="drop-shadow-[0_34px_30px_rgba(107,30,58,0.38)]" />
        </div>
        <form onSubmit={(e) => void save(e)} className="label-card order-3 rotate-1 p-4 lg:mb-10 lg:-ml-16">
          <label htmlFor="icing" className="squeeze block text-[1.45rem]">What did yours break?</label>
          <input id="icing" value={draft} maxLength={44} onChange={(e) => { touched.current = true; setSaving(""); setDraft(e.target.value); }} placeholder="Sorry I dropped the table" className="field mt-3" autoComplete="off" enterKeyHint="done" />
          <button className="btn btn-ink mt-2 w-full" disabled={saving === "busy"} aria-busy={saving === "busy"}>{saving === "busy" ? "Baking" : saving === "done" ? "Saved. Send it to someone" : "Save this cake"}</button>
        </form>
      </div>
    </section>
  );
}

/** One crash from start to finish. The cake goes as trust comes back. */
function Replay() {
  const ref = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const read = () => {
      const r = ref.current!.getBoundingClientRect();
      const done = -r.top / Math.max(1, r.height - innerHeight);
      setStep(Math.min(REPLAY.length - 1, Math.max(0, Math.floor(done * REPLAY.length))));
    };
    read();
    addEventListener("scroll", read, { passive: true });
    addEventListener("resize", read);
    return () => { removeEventListener("scroll", read); removeEventListener("resize", read); };
  }, []);
  const beat = REPLAY[step]!;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [step]);

  return (
    <section ref={ref} className="relative bg-white" style={{ height: `${REPLAY.length * 30 + 100}vh` }} aria-label="A recorded example">
      <div className="sticky top-0 flex h-dvh items-center overflow-hidden">
        <div className="mx-auto grid h-full w-full max-w-[84rem] grid-rows-[auto_minmax(0,1fr)] items-center gap-4 px-5 py-6 md:px-8 lg:h-auto lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-1 lg:gap-14">
          <div className="mx-auto w-full max-w-[24rem] sm:max-w-[30rem] lg:max-w-none">
            <Cake text="Sorry I trusted the coupon" eaten={beat.eaten} seed="replay" width={900} />
            <div className="mt-3 flex items-center justify-between gap-3 lg:mt-5">
              <StatusTag status={beat.status} />
              <span className="text-[0.9rem] text-soft">Example, not a live crash</span>
            </div>
          </div>
          <ol ref={list} className="flex h-full max-h-[34rem] min-h-0 flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-[14px] bg-box-pale p-4 lg:h-[34rem]" tabIndex={0} aria-label="Messages">
            {REPLAY.slice(0, step + 1).map((b, i) => <Bubble key={i} {...b} />)}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function Bubble({ from, text, quote }: { from: "ai" | "you" | "time"; text: string; quote?: string }) {
  if (from === "time") return <li className="rise squeeze py-2 text-center text-[1.3rem] text-soft">{text}</li>;
  return (
    <li className={`rise max-w-[86%] rounded-[16px] px-4 py-2.5 whitespace-pre-line ${from === "you" ? "self-end rounded-br-[5px] bg-ink text-white" : "self-start rounded-bl-[5px] bg-white"}`}>
      <span className="sr-only">{from === "you" ? "You: " : "The AI: "}</span>
      {text}
      {quote && <q className="mt-1.5 block border-l-4 border-red pl-3 font-semibold quotes-none">{quote}</q>}
    </li>
  );
}

const CONTENTS = [
  { name: "1 real crash", from: "Sentry", text: "The error, the file and the exact line, the moment it happens to someone." },
  { name: "1 coding session", from: "Entire", text: "The commit whose diff added that line, then the conversation behind it. If no AI wrote it, the message says so." },
  { name: "1 apology", from: "Photon", text: "Sent to your Telegram. Answer accept, not good enough, why, or ask it anything about that day." },
  { name: "24 hours of probation", from: "Sentry and Entire", text: "It follows the fix through review, then waits. If the crash returns, so does the apology. A new one." },
];

function Contents() {
  return (
    <section className="mx-auto grid max-w-[84rem] gap-10 px-5 py-20 md:px-8 lg:grid-cols-[1fr_minmax(0,42rem)] lg:py-32">
      <h2 className="shout text-[clamp(3.2rem,8vw,7rem)] uppercase">What's in it</h2>
      <div className="label-card -rotate-[0.6deg] p-5 sm:p-8">
        <p className="squeeze border-b-[10px] border-ink pb-3 text-[2rem]">Contents, per crash</p>
        <dl>
          {CONTENTS.map((c) => (
            <div key={c.name} className="border-b border-rule py-4 last:border-b-0 last:pb-0">
              <dt className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="squeeze text-[1.5rem]">{c.name}</span>
                <span className="font-semibold text-red">{c.from}</span>
              </dt>
              <dd className="mt-1 max-w-[56ch]">{c.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** Runs the same check the server runs before a quote is sent. */
function Receipts() {
  const [quote, setQuote] = useState("I don't need to check it");
  const hit = findQuote(quote, SAMPLE_SESSION);
  const tooShort = quote.trim().length < 12 || quote.trim().split(/\s+/).length < 3;
  return (
    <section className="bg-blue text-white">
      <div className="mx-auto grid max-w-[84rem] gap-10 px-5 py-20 md:px-8 lg:grid-cols-2 lg:gap-16 lg:py-28">
        <div>
          <h2 className="shout text-[clamp(3rem,7.4vw,6.4rem)] uppercase">It can't make up a quote</h2>
          <p className="mt-6 max-w-[46ch] text-[1.15rem]">
            A model words the apology. Every quote is then looked up in the recorded session, letter by letter. If it isn't there, it's cut before you see it. Try to slip one past.
          </p>
          <label htmlFor="quote" className="mt-8 block font-bold">Something the AI said</label>
          <input id="quote" value={quote} onChange={(e) => setQuote(e.target.value)} maxLength={140} className="field mt-2 text-ink" autoComplete="off" />
          <p role="status" className={`squeeze mt-4 inline-block rounded-[6px] px-3 py-2 text-[1.3rem] ${hit ? "bg-white text-leaf" : "bg-ink text-white"}`}>
            {hit ? `Found. ${hit.role === "agent" ? "The AI" : "The person"} said that.` : tooShort ? "Too short to prove anything." : "Not in the session. Cut."}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {["I haven't run it with an unknown code", "I tested every single case twice"].map((q) => (
              <button key={q} type="button" onClick={() => setQuote(q)} className="rounded-[7px] px-3 py-2 text-left font-semibold inset-ring-2 inset-ring-white/70 hover:bg-white/15">{q}</button>
            ))}
          </div>
        </div>
        <figure className="self-center rounded-[12px] bg-white p-5 text-ink sm:p-7">
          <figcaption className="squeeze border-b-2 border-ink pb-2 text-[1.3rem]">The sample session</figcaption>
          {SAMPLE_SESSION.map((t, i) => (
            <div key={i} className="mt-4">
              <p className="text-[0.92rem] font-bold text-soft">{t.role === "agent" ? "AI" : "Person"}</p>
              <p className="mt-0.5"><Marked text={t.text} find={hit ? quote : ""} /></p>
            </div>
          ))}
        </figure>
      </div>
    </section>
  );
}

function Marked({ text, find }: { text: string; find: string }) {
  const at = find ? text.toLowerCase().indexOf(find.trim().toLowerCase()) : -1;
  if (at < 0) return text;
  const end = at + find.trim().length;
  return <>{text.slice(0, at)}<mark className="bg-sun text-ink">{text.slice(at, end)}</mark>{text.slice(end)}</>;
}

function Last() {
  return (
    <footer className="mx-auto max-w-[84rem] px-5 pt-20 pb-10 md:px-8 lg:pt-32">
      <h2 className="shout text-[clamp(3.6rem,13vw,12rem)] uppercase">Let it own up</h2>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link to="/signin?new" className="btn btn-red">Connect your app</Link>
        <Link to="/demo" className="btn btn-line">Break the demo</Link>
      </div>
      <p className="mt-20 border-t-2 border-ink pt-4 text-[0.95rem]">
        Built for Build Break on Convex, with Sentry, Entire and Photon. The cake is drawn in code and lit by your cursor.
      </p>
    </footer>
  );
}
