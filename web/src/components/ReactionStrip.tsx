// Visualises one parallel `spawn()` fan-out: every opponent decides at once.
import { ms } from "../lib/format";
import type { ReactionRecord, SeatPublic } from "../types";

interface ReactionStripProps {
  label: string;
  reactions: ReactionRecord[];
  seats: SeatPublic[];
  windowMs: number;
  delayBase?: number;
}

export function ReactionStrip({ label, reactions, seats, windowMs, delayBase = 0 }: ReactionStripProps) {
  if (reactions.length === 0) return null;
  const maxLatency = Math.max(windowMs, ...reactions.map((r) => r.latencyMs), 1);
  return (
    <div className="reaction-strip">
      <div className="reaction-strip__head">
        <span className="mono">{label}</span>
        <span className="reaction-strip__window mono">⟂ {ms(windowMs)}</span>
      </div>
      <div className="reaction-strip__lanes">
        {reactions.map((r, i) => (
          <div
            key={r.seatId}
            className={`reaction-chip reaction-chip--${r.kind.toLowerCase()}`}
            style={{ animationDelay: `${delayBase + i * 90}ms` }}
          >
            <span className="reaction-chip__who">{seats[r.seatId]?.name ?? `Seat ${r.seatId}`}</span>
            <span className="reaction-chip__verdict">
              {r.kind}
            </span>
            <span className="reaction-chip__bar" aria-hidden="true">
              <span style={{ width: `${(r.latencyMs / maxLatency) * 100}%`, animationDelay: `${delayBase + i * 90}ms` }} />
            </span>
            <span className="reaction-chip__ms mono">
              {ms(r.latencyMs)}
              {r.kind === "Block" && r.claimedBlockRole ? ` · as ${r.claimedBlockRole}` : ""}
              {r.retries > 0 ? ` · ${r.retries}↻` : ""}
              {r.timedOut ? " · timeout" : ""}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
