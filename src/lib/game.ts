import type { ConvexClient } from "convex/browser";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Tally } from "../../convex/game";
import { MISTAKES, type Mistake } from "../../shared/mistakes";
import { convexUrl, visitorId } from "./visitor";

/**
 * The game, wired up. The first card is on screen before the backend answers,
 * because news cards carry their own source. Cards from recordings join once
 * the server says it has found their quotes.
 */

export interface Proof { id: string; checkedAt: number; agent?: string; model?: string; said: (string | null)[] }
export type Verdicts = Record<string, boolean>;

const KEY = "mybad.verdicts";
export const readLocal = (): Verdicts => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    return raw && typeof raw === "object" ? Object.fromEntries(Object.entries(raw).filter(([, f]) => typeof f === "boolean")) as Verdicts : {};
  } catch { return {}; }
};
const writeLocal = (v: Verdicts) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } };

let link: Promise<ConvexClient> | null = null;
/** The Convex client is fetched after the first paint: nobody waits for it. */
const connect = () => link ??= import("convex/browser").then(({ ConvexClient }) => new ConvexClient(convexUrl!));

export function useGame(currentId: string | null) {
  const [voterId] = useState(visitorId);
  const [mine, setMine] = useState<Verdicts>(readLocal);
  const [proofs, setProofs] = useState<Proof[] | null>(null);
  const [bot, setBot] = useState<string | null>(null);
  const [live, setLive] = useState<{ id: string; tally: Tally } | null>(null);
  // Answers on their way. The server's list doesn't have them yet.
  const pending = useRef<Verdicts>({});

  useEffect(() => {
    if (!convexUrl) return;
    let off = () => {};
    let gone = false;
    void connect().then((c) => {
      if (gone) return;
      off = c.onUpdate(api.game.state, { voterId }, (s) => {
        setProofs(s.proofs);
        setBot(s.bot);
        const next = { ...Object.fromEntries(s.mine.map((m) => [m.id, m.forgive])), ...pending.current };
        writeLocal(next);
        setMine(next);
      });
    });
    return () => { gone = true; off(); };
  }, [voterId]);

  const judged = currentId !== null && currentId in mine;
  useEffect(() => {
    if (!convexUrl || !judged) return;
    let off = () => {};
    let gone = false;
    void connect().then((c) => {
      if (!gone) off = c.onUpdate(api.game.tally, { voterId, mistakeId: currentId! }, (tally) => { if (tally) setLive({ id: currentId!, tally }); });
    });
    return () => { gone = true; off(); };
  }, [voterId, currentId, judged]);

  const judge = useCallback(async (id: string, forgive: boolean): Promise<"ok" | "slow" | "failed"> => {
    const before = readLocal();
    pending.current[id] = forgive;
    setMine((m) => { const next = { ...m, [id]: forgive }; writeLocal(next); return next; });
    const undo = () => {
      delete pending.current[id];
      setMine((m) => {
        const next = { ...m };
        if (id in before) next[id] = before[id]!; else delete next[id];
        writeLocal(next);
        return next;
      });
    };
    if (!convexUrl) return "ok";
    try {
      const r = await (await connect()).mutation(api.game.judge, { voterId, mistakeId: id, forgive });
      if (!r.ok) { undo(); return r.why === "slow" ? "slow" : "failed"; }
      setLive({ id, tally: { forgave: r.forgave, refused: r.refused } });
      delete pending.current[id];
      return "ok";
    } catch { undo(); return "failed"; }
  }, [voterId]);

  const forget = useCallback(async (): Promise<boolean> => {
    try {
      if (convexUrl) await (await connect()).mutation(api.game.forget, { voterId });
      pending.current = {};
      writeLocal({});
      setMine({});
      return true;
    } catch { return false; }
  }, [voterId]);

  const deck: Mistake[] = useMemo(() => {
    const good = new Set(proofs?.map((p) => p.id));
    return MISTAKES.filter((m) => m.source.kind === "news" || good.has(m.id));
  }, [proofs]);

  return { voterId, deck, ready: proofs !== null || !convexUrl, mine, proofs: useMemo(() => new Map(proofs?.map((p) => [p.id, p])), [proofs]), bot, tally: live?.id === currentId ? live.tally : null, judge, forget };
}

/** The counts for everything this person has judged, kept up to date. */
export function useTallies(voterId: string): Record<string, Tally> | null {
  const [all, setAll] = useState<Record<string, Tally> | null>(null);
  useEffect(() => {
    if (!convexUrl) return;
    let off = () => {};
    let gone = false;
    void connect().then((c) => { if (!gone) off = c.onUpdate(api.game.tallies, { voterId }, setAll); });
    return () => { gone = true; off(); };
  }, [voterId]);
  return all;
}
