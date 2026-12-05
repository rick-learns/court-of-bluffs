// Match scoreboard modal: per-seat bluffing, challenging and card-echo stats.
// Receives perspective-projected stats only; hidden bluff tallies arrive as null.
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { AGENT_SIGIL, fixed1, ms, pct } from "../lib/format";
import type { VisibleSeatStats } from "../lib/scene";
import type { IntegritySummary } from "../types";

interface ScoreboardProps {
  title: string;
  seed: number;
  description: string;
  integrity: IntegritySummary;
  stats: VisibleSeatStats[];
  /** Set when some bluff tallies are masked for the current perspective. */
  hiddenNote: string | null;
  onClose: () => void;
}

const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])";

function Hidden({ note }: { note: string | null }) {
  return (
    <span className="scoreboard__hidden" title={note ?? undefined} aria-label="hidden">
      —
    </span>
  );
}

export function Scoreboard({ title, seed, description, integrity, stats, hiddenNote, onClose }: ScoreboardProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Focus the close button on open; restore focus to the opener on close.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // Escape closes even if focus drifted outside the dialog (e.g. a click on its body).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Keep Tab focus cycling inside the modal.
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") return;
    const nodes = [...(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const ranked = [...stats].sort((a, b) => Number(b.won) - Number(a.won) || b.turnsSurvived - a.turnsSurvived);
  return (
    <div className="modal-scrim" onClick={onClose} role="presentation">
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scoreboard-title"
        aria-describedby={hiddenNote ? "scoreboard-hidden-note" : undefined}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <span className="modal__corner modal__corner--tl" />
        <span className="modal__corner modal__corner--tr" />
        <span className="modal__corner modal__corner--bl" />
        <span className="modal__corner modal__corner--br" />
        <header className="modal__head">
          <p className="eyebrow">Match Scoreboard · seed {seed}</p>
          <h2 id="scoreboard-title">{title}</h2>
          <p className="muted">{description}</p>
          {hiddenNote && (
            <p className="scoreboard__note mono" id="scoreboard-hidden-note">
              @trace.redact · opponent bluff totals: {hiddenNote}
            </p>
          )}
        </header>
        <div className="scoreboard__scroll">
          <table className="scoreboard">
            <thead>
              <tr>
                <th>Courtier</th>
                <th>Survived</th>
                <th>Bluffs</th>
                <th>Bluff success</th>
                <th>Challenges</th>
                <th>Challenge wins</th>
                <th>Blocks</th>
                <th>Coups</th>
                <th>Card echo</th>
                <th>Avg latency</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((s) => (
                <tr key={s.seatId} className={s.won ? "is-winner" : ""}>
                  <td>
                    <span className="scoreboard__who">
                      <span className="scoreboard__sigil">{s.won ? "♛" : AGENT_SIGIL[s.agentKind]}</span>
                      <span>
                        <strong>{s.name}</strong>
                        <small>{s.modelLabel}</small>
                      </span>
                    </span>
                  </td>
                  <td className="mono">{s.turnsSurvived}</td>
                  <td className="mono">
                    {s.bluffsAttempted === null || s.bluffsCaught === null ? (
                      <Hidden note={hiddenNote} />
                    ) : (
                      <>
                        {s.bluffsAttempted} <small>({s.bluffsCaught} caught)</small>
                      </>
                    )}
                  </td>
                  <td className="mono">
                    {s.bluffsAttempted === null || s.bluffsSucceeded === null ? (
                      <Hidden note={hiddenNote} />
                    ) : (
                      pct(s.bluffsSucceeded, s.bluffsAttempted)
                    )}
                  </td>
                  <td className="mono">{s.challengesMade}</td>
                  <td className="mono">{pct(s.challengesWon, s.challengesMade)}</td>
                  <td className="mono">{s.blocksMade}</td>
                  <td className="mono">{s.coupsLaunched}</td>
                  <td className="mono is-jade">{fixed1(s.cardEchoAccuracyPct)}%</td>
                  <td className="mono">{s.avgLatencyMs ? ms(s.avgLatencyMs) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <footer className="modal__foot">
          <span className="mono">
            illegalMovesPassed {integrity.illegalMovesPassed} · secretCardLeaks {integrity.secretCardLeaks} · Σcoins{" "}
            {integrity.coinInvariantAllOk ? "✓" : "✗"} · Σdeck {integrity.deckInvariantAllOk ? "✓" : "✗"}
          </span>
          <button ref={closeRef} type="button" className="btn btn--brass" onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
