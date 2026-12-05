// Watch Replay mode: table + trace drawer + transport dock for one MatchReplay.
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { ReplayDock } from "../components/ReplayDock";
import { Scoreboard } from "../components/Scoreboard";
import { Table } from "../components/Table";
import { TraceDrawer, type AuditResult } from "../components/TraceDrawer";
import { engineReady, verifyReplay } from "../engine";
import { useReplayPlayer } from "../hooks/useReplayPlayer";
import { projectStats, projectTurns, redactSeats, sceneFromReplay, type Perspective } from "../lib/scene";
import type { MatchReplay } from "../types";

interface ReplayTheaterProps {
  replay: MatchReplay;
  perspective: Perspective;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
}

export function ReplayTheater({ replay, perspective, drawerOpen, onToggleDrawer }: ReplayTheaterProps) {
  const player = useReplayPlayer(replay.turns.length, replay.id);
  const [scoreboard, setScoreboard] = useState(false);
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const { index, seek, playPause } = player;

  useEffect(() => setAudit(null), [replay.id]);

  useEffect(() => {
    if (scoreboard) return; // the modal owns the keyboard while open
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target instanceof Element ? e.target : null;
      // Text fields keep their arrows; any interactive control keeps Space/Enter.
      if (el?.closest("input, select, textarea, [contenteditable='true']")) return;
      if (e.key === " " && el?.closest("button, a, summary, [role='button']")) return;
      if (e.key === "ArrowRight") seek(index + 1);
      else if (e.key === "ArrowLeft") seek(index - 1);
      else if (e.key === " ") {
        e.preventDefault();
        playPause();
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, seek, playPause, scoreboard]);

  const scene = useMemo(() => sceneFromReplay(replay, index, perspective), [replay, index, perspective]);
  // Redaction boundary: child components only ever receive the projected view.
  const visibleTurns = useMemo(() => projectTurns(replay.turns, perspective), [replay.turns, perspective]);
  const visibleSeats = useMemo(() => redactSeats(replay.initialSeats, perspective), [replay.initialSeats, perspective]);
  const atFinal = index >= replay.turns.length;
  const visibleStats = useMemo(() => projectStats(replay.stats, perspective, atFinal), [replay.stats, perspective, atFinal]);
  const statsNote =
    perspective !== "god" && !atFinal
      ? `Hidden under ${replay.initialSeats[perspective]?.name ?? `Seat ${perspective}`} (Seat ${perspective}) perspective — switch to God View or final turn`
      : null;
  const sceneKey = `${replay.id}:${index}`;

  const closeScoreboard = useCallback(() => setScoreboard(false), []);

  const runAudit = useCallback(() => {
    try {
      const s = verifyReplay(replay);
      const ok = s.illegalMovesPassed === 0 && s.secretCardLeaks === 0 && s.coinInvariantAllOk && s.deckInvariantAllOk;
      setAudit({ ok, message: `${ok ? "PASS" : "FAIL"} · ${s.totalTurns} turns · echo ${s.cardEchoAccuracyPct.toFixed(1)}% · leaks ${s.secretCardLeaks}` });
    } catch (e) {
      setAudit({ ok: false, message: e instanceof Error ? e.message : String(e) });
    }
  }, [replay]);

  return (
    <>
      <main className="stage" style={{ "--tempo": 1 / player.speed } as CSSProperties}>
        <Table scene={scene} sceneKey={sceneKey} />
      </main>
      <TraceDrawer
        open={drawerOpen}
        onToggle={onToggleDrawer}
        integrity={replay.integrity}
        turns={visibleTurns}
        seats={visibleSeats}
        activeTurn={index}
        onJump={seek}
        audit={audit}
        onAudit={engineReady() ? runAudit : undefined}
        sourceLabel={`seed ${replay.seed}`}
      />
      <ReplayDock
        turns={visibleTurns}
        index={index}
        playing={player.playing}
        speed={player.speed}
        onPlayPause={playPause}
        onSeek={seek}
        onSpeed={player.setSpeed}
        onScoreboard={() => setScoreboard(true)}
      />
      {scoreboard && (
        <Scoreboard
          title={replay.title}
          seed={replay.seed}
          description={replay.description}
          integrity={replay.integrity}
          stats={visibleStats}
          hiddenNote={statsNote}
          onClose={closeScoreboard}
        />
      )}
    </>
  );
}
