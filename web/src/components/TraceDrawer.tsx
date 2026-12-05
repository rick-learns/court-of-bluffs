// Docked BAML Integrity & Trace drawer: invariant gauges, the current turn's
// span waterfall, and a clickable turn ledger.
import { useEffect, useRef } from "react";
import { fixed1, ms } from "../lib/format";
import { stampForTurn } from "../lib/scene";
import type { IntegritySummary, SeatPublic, TurnRecord } from "../types";

export interface AuditResult {
  ok: boolean;
  message: string;
}

interface TraceDrawerProps {
  open: boolean;
  onToggle: () => void;
  integrity: IntegritySummary;
  turns: TurnRecord[];
  seats: SeatPublic[];
  activeTurn: number;
  onJump?: (turn: number) => void;
  audit?: AuditResult | null;
  onAudit?: () => void;
  sourceLabel: string;
}

function Gauge({ label, value, tone }: { label: string; value: string; tone: "jade" | "crimson" | "brass" | "ivory" }) {
  return (
    <div className={`gauge gauge--${tone}`}>
      <span className="gauge__value mono">{value}</span>
      <span className="gauge__label">{label}</span>
    </div>
  );
}

function TurnTrace({ turn, seats }: { turn: TurnRecord; seats: SeatPublic[] }) {
  const spans = [...turn.reactions.map((r) => ({ r, lane: "react" })), ...turn.blockReactions.map((r) => ({ r, lane: "block" }))];
  const total = Math.max(turn.integrity.parallelWindowMs, ...spans.map((s) => s.r.latencyMs), 1);
  const ig = turn.integrity;
  return (
    <div className="trace">
      <div className="trace__span trace__span--root mono">
        <span>turn_{turn.turn}.act</span>
        <span className="trace__who">{seats[turn.actorSeat]?.name}</span>
        <span className="trace__ms">{ms(ig.parallelWindowMs)}</span>
      </div>
      {spans.length === 0 && <div className="trace__span mono trace__span--muted">└ no spawn() window</div>}
      {spans.map(({ r, lane }) => (
        <div key={`${lane}${r.seatId}`} className="trace__span mono">
          <span className="trace__lane">{lane === "react" ? "├ spawn" : "├ block"}</span>
          <span className="trace__who">{seats[r.seatId]?.name.split(" ")[1] ?? r.seatId}</span>
          <span className="trace__bar">
            <span className={`trace__fill trace__fill--${r.kind.toLowerCase()}`} style={{ width: `${(r.latencyMs / total) * 100}%` }} />
          </span>
          <span className="trace__ms">{ms(r.latencyMs)}</span>
          <span className={`trace__echo ${r.cardEchoValid ? "is-ok" : "is-bad"}`} title="card echo">
            {r.cardEchoValid ? "✓" : "✗"}
          </span>
        </div>
      ))}
      <div className="trace__checks mono">
        <span className={ig.cardEchoMatches === ig.cardEchoChecked ? "is-ok" : "is-bad"}>
          echo {ig.cardEchoMatches}/{ig.cardEchoChecked}
        </span>
        <span className={ig.illegalAttemptsBlocked ? "is-warn" : ""}>illegal⊘ {ig.illegalAttemptsBlocked}</span>
        <span>retry {ig.retriesUsed}</span>
        <span className={ig.redactionVerified ? "is-ok" : "is-bad"}>redact {ig.redactionVerified ? "✓" : "✗"}</span>
        <span className={ig.coinInvariantOk ? "is-ok" : "is-bad"}>Σ50 {ig.coinInvariantOk ? "✓" : "✗"}</span>
        <span className={ig.deckInvariantOk ? "is-ok" : "is-bad"}>Σ15 {ig.deckInvariantOk ? "✓" : "✗"}</span>
      </div>
    </div>
  );
}

export function TraceDrawer({ open, onToggle, integrity, turns, seats, activeTurn, onJump, audit, onAudit, sourceLabel }: TraceDrawerProps) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(".ledger__row.is-active");
    el?.scrollIntoView({ block: "nearest" });
  }, [activeTurn]);

  const current = activeTurn > 0 ? turns.find((t) => t.turn === activeTurn) : undefined;

  return (
    <aside className={`trace-drawer${open ? " is-open" : ""}`} aria-label="BAML integrity and trace">
      <button className="trace-drawer__toggle" onClick={onToggle} type="button" aria-expanded={open}>
        <span>{open ? "›" : "‹"}</span>
        <span className="trace-drawer__toggle-label">Integrity &amp; Trace</span>
      </button>
      {open && (
        <div className="trace-drawer__body">
          <header className="trace-drawer__head">
            <h2>Integrity Ledger</h2>
            <span className="trace-drawer__source mono">{sourceLabel}</span>
          </header>

          <div className="gauges">
            <Gauge label="card-echo accuracy" value={`${fixed1(integrity.cardEchoAccuracyPct)}%`} tone={integrity.cardEchoAccuracyPct >= 100 ? "jade" : "brass"} />
            <Gauge label="illegal attempts blocked" value={String(integrity.illegalAttemptsBlocked)} tone="brass" />
            <Gauge label="illegalMovesPassed" value={String(integrity.illegalMovesPassed)} tone={integrity.illegalMovesPassed === 0 ? "jade" : "crimson"} />
            <Gauge label="secretCardLeaks" value={String(integrity.secretCardLeaks)} tone={integrity.secretCardLeaks === 0 ? "jade" : "crimson"} />
            <Gauge label="coin invariant Σ=50" value={integrity.coinInvariantAllOk ? "ALL OK" : "FAIL"} tone={integrity.coinInvariantAllOk ? "jade" : "crimson"} />
            <Gauge label="deck invariant Σ=15" value={integrity.deckInvariantAllOk ? "ALL OK" : "FAIL"} tone={integrity.deckInvariantAllOk ? "jade" : "crimson"} />
            <Gauge label="avg spawn() window" value={ms(integrity.avgReactionWindowMs)} tone="ivory" />
            <Gauge label={`decisions · ${integrity.totalTurns} turns`} value={String(integrity.totalDecisions)} tone="ivory" />
          </div>

          {(onAudit || audit) && (
            <div className={`audit${audit ? (audit.ok ? " is-ok" : " is-bad") : ""}`}>
              {onAudit && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={onAudit}>
                  verify_replay_json()
                </button>
              )}
              {audit && <span className="mono">{audit.message}</span>}
            </div>
          )}

          <section className="trace-drawer__section">
            <h3>Turn trace</h3>
            {current ? <TurnTrace turn={current} seats={seats} /> : <p className="muted mono">turn 0 · cards dealt under @trace.redact</p>}
          </section>

          <section className="trace-drawer__section trace-drawer__section--grow">
            <h3>Turn log</h3>
            <ol className="ledger" ref={listRef}>
              {turns.map((t) => {
                const stamp = stampForTurn(t);
                return (
                  <li key={t.turn}>
                    <button
                      type="button"
                      className={`ledger__row${t.turn === activeTurn ? " is-active" : ""}`}
                      onClick={onJump ? () => onJump(t.turn) : undefined}
                      disabled={!onJump}
                    >
                      <span className="ledger__no mono">{String(t.turn).padStart(2, "0")}</span>
                      <span className={`ledger__dot ledger__dot--${stamp.toLowerCase().replace(/\s+/g, "-")}`} title={stamp} />
                      <span className="ledger__text">{t.summary}</span>
                    </button>
                  </li>
                );
              })}
              {turns.length === 0 && <li className="muted mono">no resolved turns yet</li>}
            </ol>
          </section>
        </div>
      )}
    </aside>
  );
}
