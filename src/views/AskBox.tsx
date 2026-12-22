import { type FormEvent, useEffect, useRef, useState } from "react";
import { day, errorText } from "../lib/format";
import { Working } from "./bits";

export interface Said { text: string; receipt?: { quote: string; role: "person" | "agent"; at?: string } }
interface Turn { q: string; a?: Said; problem?: string }
const STARTERS = ["Did you even test it?", "Why didn't you ask me?", "What would you do now?"];

/** The same questions the chat takes. Answers come only from the session. */
export function AskBox({ onAsk }: { onAsk: (question: string) => Promise<Said> }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const last = useRef<HTMLLIElement>(null);
  const busy = turns.some((t) => !t.a && !t.problem);
  useEffect(() => { if (turns.length > 0) last.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [turns]);
  const ask = async (q: string) => {
    if (busy || !q.trim()) return;
    setDraft("");
    setTurns((t) => [...t, { q }]);
    const settle = (done: Partial<Turn>) => setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, ...done } : x)));
    try { settle({ a: await onAsk(q) }); } catch (e) { settle({ problem: errorText(e) }); setDraft(q); }
  };
  return (
    <section className="mt-10">
      <h2 className="squeeze text-[1.5rem]">Ask it about that session</h2>
      {turns.length > 0 && (
        <ol aria-live="polite" className="mt-3 flex flex-col gap-2.5 rounded-[14px] bg-white/60 p-4">
          {turns.map((t, i) => (
            <li key={i} ref={i === turns.length - 1 ? last : undefined} className="flex flex-col gap-2.5">
              <p className="rise max-w-[86%] self-end rounded-[16px] rounded-br-[5px] bg-ink px-4 py-2.5 text-white"><span className="sr-only">You: </span>{t.q}</p>
              {t.a ? (
                <div className="rise max-w-[86%] self-start rounded-[16px] rounded-bl-[5px] bg-white px-4 py-2.5"><span className="sr-only">The AI: </span>{t.a.text}
                  {t.a.receipt && <blockquote className={`mt-2 border-l-4 pl-3 ${t.a.receipt.role === "agent" ? "border-red" : "border-blue"}`}><p className="font-semibold">“{t.a.receipt.quote}”</p><footer className="text-[0.92rem] text-soft">{t.a.receipt.role === "agent" ? "The AI" : "You"}{t.a.receipt.at ? `, ${day(t.a.receipt.at)}` : ""}</footer></blockquote>}
                </div>
              ) : t.problem ? <p role="alert" className="self-start font-semibold text-red">{t.problem}</p>
                : <div className="self-start rounded-[16px] rounded-bl-[5px] bg-white px-4 py-2.5"><Working what="Reading the session" /></div>}
            </li>
          ))}
        </ol>
      )}
      <form className="mt-3 flex gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(draft.trim()); }}>
        <input aria-label="Your question" value={draft} maxLength={300} onChange={(e) => setDraft(e.target.value)} placeholder="Did you even test it?" className="field min-w-0 flex-1" enterKeyHint="send" autoComplete="off" />
        <button className="btn btn-ink shrink-0" disabled={busy}>Ask</button>
      </form>
      {turns.length === 0 && <div className="mt-2.5 flex flex-wrap gap-2">{STARTERS.map((q) => <button key={q} type="button" onClick={() => void ask(q)} className="btn btn-line text-[0.95rem]">{q}</button>)}</div>}
    </section>
  );
}
