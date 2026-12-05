import { useCallback, useEffect, useRef, useState } from "react";
import { CommandBar, type Mode } from "./components/CommandBar";
import { FALLBACK_REPLAY } from "./data/fallbackReplay";
import { engineReady, loadEngine, runDemoMatch, type EngineStatus } from "./engine";
import { useReplayLibrary } from "./hooks/useReplayLibrary";
import type { Perspective } from "./lib/scene";
import type { MatchReplay } from "./types";
import { LiveTheater } from "./views/LiveTheater";
import { ReplayTheater } from "./views/ReplayTheater";

export function App() {
  const [mode, setMode] = useState<Mode>("replay");
  const [engine, setEngine] = useState<EngineStatus>({ state: "loading" });
  const [perspective, setPerspective] = useState<Perspective>("god");
  const [drawerOpen, setDrawerOpen] = useState(true);
  const library = useReplayLibrary();
  const [replay, setReplay] = useState<MatchReplay>(FALLBACK_REPLAY);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [userPicked, setUserPicked] = useState(false);
  const [liveFinished, setLiveFinished] = useState(false);

  useEffect(() => {
    loadEngine().then(setEngine);
  }, []);

  // Selection sequence guard: every selection (manifest default, user pick,
  // fresh deal, finished live match) claims a ticket; an async result is
  // applied only if its ticket is still the latest, so a slow fetch can never
  // overwrite a newer choice.
  const selectionSeq = useRef(0);
  const claimSelection = useCallback(() => ++selectionSeq.current, []);
  const isLatest = (ticket: number) => ticket === selectionSeq.current;

  const { firstShipped, load, add } = library;

  const selectReplay = useCallback(
    (id: string) => {
      setUserPicked(true);
      const ticket = claimSelection();
      load(id)
        .then((r) => {
          if (!isLatest(ticket)) return;
          setReplay(r);
          setLoadError(null);
        })
        .catch((e: unknown) => {
          if (isLatest(ticket)) setLoadError(e instanceof Error ? e.message : String(e));
        });
    },
    [load, claimSelection],
  );

  const [dealing, setDealing] = useState(false);
  // Prefer the first engine-authored replay from public/replays once the manifest arrives.
  useEffect(() => {
    if (!firstShipped || userPicked) return;
    const ticket = claimSelection();
    load(firstShipped)
      .then((r) => {
        if (isLatest(ticket)) setReplay(r);
      })
      .catch(() => undefined);
  }, [firstShipped, userPicked, load, claimSelection]);

  const generate = useCallback(async () => {
    if (dealing) return;
    setDealing(true);
    setUserPicked(true);
    const ticket = claimSelection();
    try {
      const seed = 1 + Math.floor(Math.random() * 99_999);
      const r = await runDemoMatch(seed, `Masquerade No. ${seed}`);
      add(r);
      if (isLatest(ticket)) {
        setReplay(r);
        setLoadError(null);
      }
    } catch (e) {
      if (isLatest(ticket)) setLoadError(e instanceof Error ? e.message : String(e));
    } finally {
      setDealing(false);
    }
  }, [add, dealing, claimSelection]);

  const openFinalReplay = useCallback(
    (r: MatchReplay) => {
      add(r, `${r.title} · your match`);
      setUserPicked(true);
      claimSelection();
      setReplay(r);
      setLoadError(null);
      setMode("replay");
    },
    [add, claimSelection],
  );

  const toggleDrawer = useCallback(() => setDrawerOpen((o) => !o), []);
  const seatNames = replay.initialSeats.map((s) => s.name);

  return (
    <div className={`app app--${mode}${drawerOpen ? " has-drawer" : ""}`}>
      <CommandBar
        mode={mode}
        onMode={setMode}
        engine={engine}
        replays={library.entries}
        replayId={replay.id}
        onReplay={selectReplay}
        onGenerate={engine.state === "ready" && engineReady() ? () => void generate() : undefined}
        generating={dealing}
        perspective={mode === "live" ? (liveFinished ? "god" : 0) : perspective}
        onPerspective={setPerspective}
        seatNames={seatNames}
        perspectiveLocked={mode === "live"}
      />
      {mode === "replay" ? (
        <ReplayTheater replay={replay} perspective={perspective} drawerOpen={drawerOpen} onToggleDrawer={toggleDrawer} />
      ) : (
        <LiveTheater engine={engine} drawerOpen={drawerOpen} onToggleDrawer={toggleDrawer} onOpenReplay={openFinalReplay} onFinishedChange={setLiveFinished} />
      )}
      {loadError && (
        <div className="toast toast--error toast--global" role="alert" onClick={() => setLoadError(null)}>
          {loadError}
        </div>
      )}
    </div>
  );
}
