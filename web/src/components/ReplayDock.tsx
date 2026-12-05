// Replay transport: play/pause, step, speed, scrubber with stamp ticks, scoreboard.
import { stampForTurn } from "../lib/scene";
import type { TurnRecord } from "../types";

export const SPEEDS = [0.75, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

interface ReplayDockProps {
  turns: TurnRecord[];
  index: number;
  playing: boolean;
  speed: Speed;
  onPlayPause: () => void;
  onSeek: (index: number) => void;
  onSpeed: (speed: Speed) => void;
  onScoreboard: () => void;
}

export function ReplayDock({ turns, index, playing, speed, onPlayPause, onSeek, onSpeed, onScoreboard }: ReplayDockProps) {
  const last = turns.length;
  return (
    <div className="dock dock--replay">
      <div className="transport">
        <button type="button" className="btn btn--icon" onClick={() => onSeek(0)} disabled={index === 0} title="Restart" aria-label="Restart">
          ⏮
        </button>
        <button type="button" className="btn btn--icon" onClick={() => onSeek(index - 1)} disabled={index === 0} title="Step back (←)" aria-label="Step back">
          ◀
        </button>
        <button type="button" className="btn btn--play" onClick={onPlayPause} title="Play / pause (space)" aria-label={playing ? "Pause" : "Play"}>
          {playing ? "❚❚" : "▶"}
        </button>
        <button type="button" className="btn btn--icon" onClick={() => onSeek(index + 1)} disabled={index >= last} title="Step forward (→)" aria-label="Step forward">
          ▶
        </button>
        <button type="button" className="btn btn--icon" onClick={() => onSeek(last)} disabled={index >= last} title="Final turn" aria-label="Final turn">
          ⏭
        </button>
      </div>

      <div className="scrubber">
        <div className="scrubber__ticks" aria-hidden="true">
          {turns.map((t) => (
            <span
              key={t.turn}
              className={`scrubber__tick scrubber__tick--${stampForTurn(t).toLowerCase().replace(/\s+/g, "-")}${t.turn <= index ? " is-past" : ""}`}
              style={{ left: `${(t.turn / Math.max(last, 1)) * 100}%` }}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={last}
          value={index}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Turn scrubber"
        />
        <div className="scrubber__labels mono">
          <span>overture</span>
          <span className="scrubber__now">
            turn {index} / {last}
          </span>
          <span>finale</span>
        </div>
      </div>

      <div className="dock__right">
        <div className="segmented" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button key={s} type="button" className={s === speed ? "is-on" : ""} onClick={() => onSpeed(s)}>
              {s}x
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--brass" onClick={onScoreboard}>
          ♛ Scoreboard
        </button>
      </div>
    </div>
  );
}
