// Brass-trimmed masquerade command bar.
import type { EngineStatus } from "../engine";
import type { Perspective } from "../lib/scene";
import { CourtEmblem } from "./RoleCrests";

export type Mode = "replay" | "live";

export interface ReplayOption {
  id: string;
  title: string;
}

interface CommandBarProps {
  mode: Mode;
  onMode: (m: Mode) => void;
  engine: EngineStatus;
  replays: ReplayOption[];
  replayId: string;
  onReplay: (id: string) => void;
  onGenerate?: () => void;
  generating?: boolean;
  perspective: Perspective;
  onPerspective: (p: Perspective) => void;
  seatNames: string[];
  perspectiveLocked: boolean;
}

const ENGINE_LABEL: Record<EngineStatus["state"], string> = {
  loading: "engine loading",
  ready: "engine live",
  missing: "sample mode",
  error: "engine error",
};

export function CommandBar(props: CommandBarProps) {
  const { mode, onMode, engine, replays, replayId, onReplay, onGenerate, generating, perspective, onPerspective, seatNames, perspectiveLocked } = props;
  return (
    <header className="command-bar">
      <div className="brand">
        <CourtEmblem className="brand__emblem" />
        <div className="brand__text">
          <h1>The Court of Bluffs</h1>
          <span className="brand__sub">a masquerade of honest liars</span>
        </div>
        <span className="pill pill--brass mono">BAML 0.26</span>
        <span className={`pill pill--engine pill--${engine.state} mono`} title={"reason" in engine ? engine.reason : ""}>
          <i />
          {ENGINE_LABEL[engine.state]}
        </span>
      </div>

      <nav className="segmented segmented--mode" aria-label="Mode">
        <button type="button" className={mode === "replay" ? "is-on" : ""} onClick={() => onMode("replay")}>
          Watch Replay
        </button>
        <button type="button" className={mode === "live" ? "is-on" : ""} onClick={() => onMode("live")}>
          Play Live vs 3 BAML Bots
        </button>
      </nav>

      <div className="command-bar__right">
        {mode === "replay" && (
          <label className="select" title="Replay">
            <select value={replayId} onChange={(e) => onReplay(e.target.value)}>
              {replays.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
            {onGenerate && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={onGenerate} disabled={generating} title="run_demo_match() with a fresh seed">
                {generating ? "dealing…" : "✦ deal"}
              </button>
            )}
          </label>
        )}
        <div className="perspective" role="group" aria-label="Perspective">
          <span className="perspective__label mono">@trace.redact</span>
          <div className="segmented segmented--small">
            <button type="button" className={perspective === "god" ? "is-on" : ""} disabled={perspectiveLocked} onClick={() => onPerspective("god")}>
              God View
            </button>
            {seatNames.map((name, i) => (
              <button
                key={i}
                type="button"
                title={name}
                className={perspective === i ? "is-on" : ""}
                disabled={perspectiveLocked}
                onClick={() => onPerspective(i)}
              >
                Seat {i}
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}
