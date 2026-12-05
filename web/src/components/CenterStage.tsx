// Center of the felt: Court deck, Treasury, the active declaration, parallel
// reaction windows and the big resolution stamp.
import { ACTION_LABEL } from "../lib/rules";
import type { TableScene } from "../lib/scene";
import { CardBackArt } from "./RoleCrests";
import { ReactionStrip } from "./ReactionStrip";

export function CenterStage({ scene, sceneKey }: { scene: TableScene; sceneKey: string }) {
  const { turn, pending, seats } = scene;
  const nameOf = (i: number | null) => (i === null ? "" : (seats[i]?.name ?? `Seat ${i}`));
  const decl = turn
    ? { actor: turn.actorSeat, action: turn.action }
    : pending
      ? { actor: pending.actorSeat, action: pending.action }
      : null;

  return (
    <div className="center-stage">
      <div className="center-stage__row">
        <div className="court-deck" title="Court deck (face down)">
          <div className="court-deck__stack" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="court-deck__card" style={{ transform: `translate(${i * 3}px, ${-i * 3}px)` }}>
                <CardBackArt className="court-deck__art" />
              </span>
            ))}
          </div>
          <span className="court-deck__label">Court Deck</span>
          <span className="court-deck__count mono">{scene.deckRemaining} cards</span>
        </div>

        <div className="declaration" key={`d${sceneKey}`}>
          <span className="declaration__turn mono">
            {scene.turnNumber > 0 ? `TURN ${String(scene.turnNumber).padStart(2, "0")}` : "OVERTURE"}
            {pending ? ` · ${pending.phase}` : ""}
          </span>
          {decl ? (
            <>
              <h2 className="declaration__title">
                <span className="declaration__actor">{nameOf(decl.actor)}</span>
                <span className="declaration__verb">declares</span>
                <span className={`declaration__action declaration__action--${decl.action.kind.toLowerCase()}`}>
                  {ACTION_LABEL[decl.action.kind]}
                </span>
              </h2>
              <p className="declaration__meta">
                {decl.action.claimedRole ? <span className="claim-pill">claims {decl.action.claimedRole}</span> : <span className="claim-pill claim-pill--free">no claim</span>}
                {decl.action.targetSeat !== null && <span className="target-pill">⟶ {nameOf(decl.action.targetSeat)}</span>}
                {pending?.blockerSeat != null && (
                  <span className="target-pill target-pill--block">
                    blocked by {nameOf(pending.blockerSeat)} · {pending.blockRole}
                  </span>
                )}
              </p>
            </>
          ) : (
            <h2 className="declaration__title declaration__title--idle">The masks are dealt. Place your bets.</h2>
          )}
          {scene.winnerSeat !== null && <p className="declaration__finale">♛ {nameOf(scene.winnerSeat)} holds the Court</p>}
        </div>

        <div className="treasury" title="Treasury (50 coins total in play)">
          <div className="treasury__pile" aria-hidden="true">
            {Array.from({ length: Math.min(14, Math.ceil(scene.treasury / 3)) }, (_, i) => (
              <span key={i} className="treasury__coin" style={{ left: `${(i % 5) * 9}px`, bottom: `${Math.floor(i / 5) * 9 + (i % 2) * 2}px` }} />
            ))}
          </div>
          <span className="treasury__label">Treasury</span>
          <span className="treasury__count mono">{scene.treasury} ◎</span>
        </div>
      </div>

      {turn && (
        <div className="center-stage__windows" key={`w${sceneKey}`}>
          <ReactionStrip
            label="spawn() reaction window"
            reactions={turn.reactions}
            seats={seats}
            windowMs={turn.blockReactions.length ? Math.max(...turn.reactions.map((r) => r.latencyMs)) : turn.integrity.parallelWindowMs}
          />
          <ReactionStrip
            label={`spawn() block window · ${nameOf(turn.blockerSeat)} as ${turn.blockRole ?? "?"}`}
            reactions={turn.blockReactions}
            seats={seats}
            windowMs={Math.max(0, ...turn.blockReactions.map((r) => r.latencyMs))}
            delayBase={450}
          />
          {turn.reactions.length === 0 && <p className="center-stage__note mono">no reaction window — {ACTION_LABEL[turn.action.kind]} cannot be contested</p>}
        </div>
      )}

      {turn && scene.winnerSeat === null && (
        <p className="center-stage__summary" key={`s${sceneKey}`} title={turn.summary}>
          {turn.summary}
        </p>
      )}

      {scene.stamp && (
        <div className={`resolution-stamp resolution-stamp--${scene.stamp.toLowerCase().replace(/\s+/g, "-")}`} key={`r${sceneKey}`}>
          {scene.stamp}
        </div>
      )}
    </div>
  );
}
