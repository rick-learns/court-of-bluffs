// Play Live mode: Human in Seat 0 vs three BAML bots.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { HumanDeck } from "../components/HumanDeck";
import { Table } from "../components/Table";
import { TraceDrawer } from "../components/TraceDrawer";
import type { EngineStatus } from "../engine";
import { FALLBACK_REPLAY } from "../data/fallbackReplay";
import { AI_PACE_MS, useLiveGame } from "../hooks/useLiveGame";
import { projectTurns, redactSeats, sceneFromLive, sceneFromReplay, type Perspective } from "../lib/scene";
import type { IntegritySummary, MatchReplay } from "../types";

const EMPTY_INTEGRITY: IntegritySummary = {
  totalTurns: 0,
  totalDecisions: 0,
  cardEchoAccuracyPct: 100,
  illegalAttemptsBlocked: 0,
  illegalMovesPassed: 0,
  secretCardLeaks: 0,
  coinInvariantAllOk: true,
  deckInvariantAllOk: true,
  avgReactionWindowMs: 0,
};

interface LiveTheaterProps {
  engine: EngineStatus;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onOpenReplay: (replay: MatchReplay) => void;
  onFinishedChange: (finished: boolean) => void;
}

function Lobby({ onStart }: { onStart: (seed: number, name: string) => void }) {
  const [name, setName] = useState("Masked Guest");
  const [seed, setSeed] = useState(() => 1000 + Math.floor(Math.random() * 9000));
  return (
    <form
      className="overlay-card"
      onSubmit={(e) => {
        e.preventDefault();
        onStart(seed, name.trim() || "Masked Guest");
      }}
    >
      <p className="eyebrow">Play Live · Seat 0</p>
      <h2>Take your seat at the Court</h2>
      <p className="muted">Three BAML courtiers answer every claim at once in parallel spawn() windows. The referee sees everything; they see only your coins. Lie well.</p>
      <div className="overlay-card__fields">
        <label className="field">
          <span>Your mask</span>
          <input value={name} maxLength={32} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field field--narrow">
          <span>Seed</span>
          <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 0)} />
        </label>
      </div>
      <button type="submit" className="btn btn--brass btn--lg">
        Deal me in
      </button>
    </form>
  );
}

export function LiveTheater({ engine, drawerOpen, onToggleDrawer, onOpenReplay, onFinishedChange }: LiveTheaterProps) {
  const game = useLiveGame();
  const { view } = game;
  const finished = view?.phase === "Finished";
  useEffect(() => onFinishedChange(finished), [finished, onFinishedChange]);
  const scene = useMemo(
    () => (view ? sceneFromLive(view, game.prevView) : sceneFromReplay(FALLBACK_REPLAY, 0, 0)),
    [view, game.prevView],
  );
  // Seat 0 perspective until the match is over; drawer inputs are projected too.
  const viewer: Perspective = finished ? "god" : 0;
  const drawerTurns = useMemo(() => projectTurns(view?.recentTurns ?? [], viewer), [view, viewer]);
  const drawerSeats = useMemo(() => redactSeats(view?.seats ?? FALLBACK_REPLAY.initialSeats, viewer), [view, viewer]);
  const sceneKey = view ? `live:${view.turn}:${view.phase}:${view.recentTurns.length}` : "lobby";
  const nameOf = (i: number | null | undefined) => (i == null ? "" : (view?.seats[i]?.name ?? `Seat ${i}`));

  let overlay = null;
  if (engine.state !== "ready") {
    overlay = (
      <div className="overlay-card">
        <p className="eyebrow eyebrow--crimson">{engine.state === "loading" ? "Summoning the engine" : "Engine offline"}</p>
        <h2>The live Court needs the BAML engine</h2>
        <p className="muted">
          {engine.state === "loading" ? "Loading the WebAssembly runtime…" : "reason" in engine ? engine.reason : ""}
        </p>
        <pre className="mono">baml generate   # emits web/src/baml_sdk{"\n"}npm run dev</pre>
        <p className="muted">Meanwhile, Watch Replay runs fully offline on the bundled match.</p>
      </div>
    );
  } else if (!view) {
    overlay = <Lobby onStart={game.start} />;
  }

  return (
    <>
      <main className="stage" style={{ "--tempo": 0.5 } as CSSProperties}>
        <Table scene={scene} sceneKey={sceneKey} humanSeat={0}>
          {overlay && <div className="stage-overlay">{overlay}</div>}
          {game.error && (
            <div className="toast toast--error" role="alert">
              <strong>Referee:</strong> {game.error}
            </div>
          )}
        </Table>
      </main>
      <TraceDrawer
        open={drawerOpen}
        onToggle={onToggleDrawer}
        integrity={view?.integrity ?? EMPTY_INTEGRITY}
        turns={drawerTurns}
        seats={drawerSeats}
        activeTurn={view?.recentTurns.at(-1)?.turn ?? 0}
        sourceLabel={view ? `live handle #${view.handle}` : "no live game"}
      />
      {view && view.phase !== "Finished" && !game.aiTurn && (
        <HumanDeck
          view={view}
          busy={game.busy}
          onAction={game.submitAction}
          onReaction={game.submitReaction}
          onLoseCard={game.submitLoseCard}
          onExchange={game.submitExchange}
        />
      )}
      {view && (game.aiTurn || view.phase === "Finished") && (
        <div className="dock dock--live dock--waiting">
          {view.phase === "Finished" ? (
            <>
              <p className="dock__status">
                <span className="eyebrow">Match over · turn {view.turn}</span>
                {view.prompt.message}
              </p>
              <div className="dock__right">
                {view.finalReplay && (
                  <button type="button" className="btn btn--brass" onClick={() => view.finalReplay && onOpenReplay(view.finalReplay)}>
                    Open in Replay Theater
                  </button>
                )}
                <button type="button" className="btn btn--ghost" onClick={game.leave}>
                  New game
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="dock__status">
                <span className="eyebrow">
                  <span className="pulse" /> {nameOf(view.prompt.promptSeat)} is deliberating
                </span>
                {view.prompt.message}
              </p>
              <div className="dock__right">
                <label className="toggle">
                  <input type="checkbox" checked={game.auto} onChange={(e) => game.setAuto(e.target.checked)} />
                  <span>auto-advance · {AI_PACE_MS}ms</span>
                </label>
                <button type="button" className="btn btn--brass" disabled={game.busy} onClick={game.stepAi}>
                  Step AI ▸
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={game.leave}>
                  resign
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {!view && (
        <div className="dock dock--live dock--waiting">
          <p className="dock__status">
            <span className="eyebrow">Live court idle</span>
            Take Seat 0 to play against three BAML courtiers.
          </p>
        </div>
      )}
    </>
  );
}
