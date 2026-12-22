import { useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { byId, MISTAKES } from "../../shared/mistakes";
import { readLocal, useGame, useTallies } from "../lib/game";
import { Nav, ToastHost, useTitle, Working } from "../views/bits";
import { About, AllView, CardView, FinishView } from "../views/GameView";
import { NotFound } from "./Oops";

const telegramLink = (bot: string | null, voterId: string) => (bot ? `https://t.me/${bot}?start=play-${voterId}` : null);

export function Game() {
  const { id } = useParams();
  return <ToastHost>{id && !byId.has(id) ? <NotFound /> : <Play key={id ?? ""} start={id} />}</ToastHost>;
}

function Play({ start }: { start?: string }) {
  // Settled once, so the card stays put while others join or votes arrive.
  const [current, setCurrent] = useState<string | null>(() => { const mine = readLocal(); return start ?? MISTAKES.find((m) => !(m.id in mine))?.id ?? null; });
  const [round, setRound] = useState<ReadonlySet<string> | null>(null);
  const [ended, setEnded] = useState(false);
  const probe = useGame(current);
  const { deck, mine, ready } = probe;
  /** Judged already. On another round, only what was judged in that round counts. */
  const done = (cardId: string) => (round ? round.has(cardId) : cardId in mine);
  // A recording that couldn't be checked is skipped, unless its own link was opened.
  const gone = ready && current !== null && !start && !deck.some((c) => c.id === current);
  const id = gone ? deck.find((c) => !done(c.id))?.id ?? null : current;
  const card = id ? deck.find((c) => c.id === id) : undefined;
  const judgedNow = card && done(card.id) ? mine[card.id] : undefined;
  const left = deck.filter((c) => !done(c.id)).length;
  const top = useRef<HTMLElement>(null);
  const telegram = telegramLink(probe.bot, probe.voterId);
  const over = ended || (ready && !card && left === 0);
  useTitle(card && start ? `${card.title}. Would you forgive it?` : "My Bad: would you forgive this AI?");

  const next = () => {
    const at = deck.findIndex((c) => c.id === id);
    const to = [...deck.slice(at + 1), ...deck.slice(0, at)].find((c) => !done(c.id));
    if (to) setCurrent(to.id); else setEnded(true);
    scrollTo({ top: 0, behavior: "instant" });
    top.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <Nav>
        <span className="tab px-1 text-soft">{over ? "All done" : `${Math.min(deck.length, deck.length - left + (judgedNow === undefined ? 1 : 0))} of ${ready ? deck.length : MISTAKES.length}`}</span>
        <Link to="/all" className="rounded-[7px] px-3 py-2.5 hover:bg-white/60">See all</Link>
      </Nav>
      <main id="main" ref={top} tabIndex={-1} className="mx-auto max-w-[84rem] px-5 pb-2 outline-none md:px-8 lg:pt-4">
        {over ? <End mine={mine} deck={deck} voterId={probe.voterId} telegram={telegram} onAgain={() => { setRound(new Set()); setEnded(false); setCurrent(deck[0]!.id); scrollTo({ top: 0, behavior: "instant" }); }} />
          : card ? (
            <>
              {left === deck.length && <p className="mb-3 max-w-[60ch] text-[1.08rem] leading-snug lg:mb-5 lg:text-[1.25rem]"><strong>Real mistakes made by AI.</strong> Read one, then decide if you'd forgive it.</p>}
              <CardView key={card.id} card={card} proof={probe.proofs.get(card.id)} verdict={judgedNow} tally={probe.tally} first={left === deck.length} last={left === 0}
                onJudge={async (forgive) => {
                  setCurrent(card.id);
                  if (round) setRound(new Set([...round, card.id]));
                  return await probe.judge(card.id, forgive);
                }} onNext={next} />
            </>
          ) : <div className="grid min-h-[60dvh] place-items-center">{ready ? <p className="max-w-[40ch] text-center text-[1.2rem]">We couldn't check this one's recording today, so it's off the table. <Link className="font-semibold underline" to="/all">See the others</Link></p> : <Working what="Opening the recording" />}</div>}
      </main>
      <About telegram={telegram} />
    </>
  );
}

function End(p: { deck: ReturnType<typeof useGame>["deck"]; mine: ReturnType<typeof useGame>["mine"]; voterId: string; telegram: string | null; onAgain: () => void }) {
  const tallies = useTallies(p.voterId);
  return <FinishView cards={p.deck} mine={p.mine} tallies={tallies} telegram={p.telegram} onAgain={p.onAgain} />;
}

export function All() {
  const { deck, mine, voterId, bot, ready, forget } = useGame(null);
  const tallies = useTallies(voterId);
  const cards = useMemo(() => deck, [deck]);
  useTitle("All the mistakes | My Bad");
  return (
    <ToastHost>
      <Nav><Link to="/" className="btn btn-ink">Play</Link></Nav>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[84rem] px-5 pt-4 outline-none md:px-8"><AllView onForget={forget} cards={cards} ready={ready} mine={mine} tallies={tallies} /></main>
      <About telegram={telegramLink(bot, voterId)} />
    </ToastHost>
  );
}
