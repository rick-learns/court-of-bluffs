// Human-vs-3-BAML-bots session lifecycle with paced auto-advance of AI turns.
//
// Every session gets a generation id. Resign / reset / unmount bump the
// generation, clear the pending auto-advance timer, and retire the old session
// via `dispose()` (which waits for any in-flight WASM call before freeing the
// handle). Results, errors and busy flags from a stale generation are dropped.
import { useCallback, useEffect, useRef, useState } from "react";
import { LiveSession } from "../engine";
import type { ActionKind, LiveView, ReactionKind, Role } from "../types";

export const AI_PACE_MS = 650;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function retire(s: LiveSession) {
  s.dispose().catch((e: unknown) => console.warn(`live session #${s.handle}: free failed`, e));
}

export function useLiveGame() {
  const session = useRef<LiveSession | null>(null);
  const current = useRef<LiveView | null>(null);
  const generation = useRef(0);
  const callGen = useRef<number | null>(null); // generation of the call in flight, if any
  const timer = useRef<number | null>(null);
  const [view, setView] = useState<LiveView | null>(null);
  const [prevView, setPrevView] = useState<LiveView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(true);

  /** Invalidate the running session immediately; its handle is freed once idle. */
  const invalidate = useCallback(() => {
    generation.current += 1;
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const old = session.current;
    session.current = null;
    current.current = null;
    callGen.current = null;
    if (old) retire(old);
  }, []);

  const apply = useCallback(async (fn: (s: LiveSession) => Promise<LiveView>) => {
    const s = session.current;
    const gen = generation.current;
    if (!s || callGen.current === gen) return;
    callGen.current = gen;
    setBusy(true);
    try {
      const next = await fn(s);
      if (generation.current !== gen) return; // resigned / reset while awaiting
      setPrevView(current.current);
      current.current = next;
      setView(next);
      setError(null);
    } catch (e) {
      if (generation.current !== gen) return;
      setError(message(e));
    } finally {
      if (generation.current === gen) {
        callGen.current = null;
        setBusy(false);
      }
    }
  }, []);

  const start = useCallback(
    (seed: number, name: string) => {
      invalidate();
      setPrevView(null);
      setBusy(false);
      setError(null);
      try {
        const { session: s, view: first } = LiveSession.open(seed, name);
        session.current = s;
        current.current = first;
        setView(first);
      } catch (e) {
        setView(null);
        setError(message(e));
      }
    },
    [invalidate],
  );

  const leave = useCallback(() => {
    invalidate();
    setView(null);
    setPrevView(null);
    setBusy(false);
    setError(null);
  }, [invalidate]);

  useEffect(() => invalidate, [invalidate]);

  const aiTurn = !!view && view.phase !== "Finished" && view.prompt.promptSeat !== 0;
  const stepAi = useCallback(() => void apply((s) => s.stepAi()), [apply]);

  useEffect(() => {
    if (!auto || !aiTurn || error || busy) return;
    const gen = generation.current;
    const id = window.setTimeout(() => {
      timer.current = null;
      if (generation.current === gen) stepAi();
    }, AI_PACE_MS);
    timer.current = id;
    return () => {
      window.clearTimeout(id);
      if (timer.current === id) timer.current = null;
    };
  }, [auto, aiTurn, view, stepAi, error, busy]);

  return {
    view,
    prevView,
    error,
    busy,
    auto,
    setAuto,
    aiTurn,
    start,
    leave,
    stepAi,
    submitAction: (k: ActionKind, t: number | null, talk: string) => void apply((s) => s.submitAction(k, t, talk)),
    submitReaction: (k: ReactionKind, r: Role | null, talk: string) => void apply((s) => s.submitReaction(k, r, talk)),
    submitLoseCard: (i: number) => void apply((s) => s.submitLoseCard(i)),
    submitExchange: (keep: number[]) => void apply((s) => s.submitExchange(keep)),
  };
}
