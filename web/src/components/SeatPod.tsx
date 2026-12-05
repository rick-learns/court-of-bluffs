// One courtier around the velvet table: identity, coins, two tarot cards,
// table talk bubble, private-thought strip, and status wax seals.
import { AGENT_SIGIL } from "../lib/format";
import { canSeeSecrets, type Perspective, type Seal, type SeatLine } from "../lib/scene";
import type { SeatPublic } from "../types";
import { CoinStack } from "./CoinStack";
import { RoleCard } from "./RoleCard";
import { WaxSeal } from "./WaxSeal";

export type PodPosition = "top" | "left" | "right" | "bottom";

interface SeatPodProps {
  seat: SeatPublic;
  prev: SeatPublic | null;
  position: PodPosition;
  viewer: Perspective;
  line: SeatLine | undefined;
  seals: Seal[];
  isActor: boolean;
  isTarget: boolean;
  isWinner: boolean;
  isHuman?: boolean;
  sceneKey: string;
}

const LINE_TAG: Record<SeatLine["kind"], string> = {
  action: "declares",
  block: "blocks",
  challenge: "challenges",
  pass: "passes",
};

export function SeatPod({ seat, prev, position, viewer, line, seals, isActor, isTarget, isWinner, isHuman, sceneKey }: SeatPodProps) {
  const seesSecrets = canSeeSecrets(viewer, seat.seatId);
  const delta = prev ? seat.coins - prev.coins : 0;
  const classes = [
    "seat-pod",
    `seat-pod--${position}`,
    isActor ? "is-actor" : "",
    isTarget ? "is-target" : "",
    isWinner ? "is-winner" : "",
    seat.alive ? "" : "is-exiled",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={classes} aria-label={`Seat ${seat.seatId}: ${seat.name}`}>
      <span className="seat-pod__corner seat-pod__corner--tl" />
      <span className="seat-pod__corner seat-pod__corner--br" />
      <header className="seat-pod__head">
        <span className="seat-pod__sigil" title={seat.agentKind}>
          <span>{AGENT_SIGIL[seat.agentKind] ?? "•"}</span>
        </span>
        <div className="seat-pod__who">
          <h3 className="seat-pod__name">
            {isWinner && <span className="seat-pod__crown" aria-label="winner">♛</span>}
            {seat.name}
            {isHuman && <span className="seat-pod__you">you</span>}
          </h3>
          <span className="seat-pod__model">
            <span className="seat-pod__seat-no">S{seat.seatId}</span>
            {seat.modelLabel}
          </span>
        </div>
        <CoinStack coins={seat.coins} delta={delta} />
      </header>

      <div className="seat-pod__body">
        <div className="seat-pod__cards">
          {seat.cards.map((card, i) => {
            const before = prev?.cards[i];
            const fresh = !!card.role && !!before?.role && before.role !== card.role && !card.revealed;
            const justExiled = card.revealed && before !== undefined && !before.revealed;
            return (
              <RoleCard
                key={`${i}:${justExiled ? sceneKey : "x"}`}
                role={card.role}
                revealed={card.revealed}
                size="sm"
                secret={!card.revealed && card.role !== null && viewer !== "god" && seesSecrets}
                fresh={fresh || justExiled}
              />
            );
          })}
        </div>
        <div className="seat-pod__seals">
          {seals.map((s) => (
            <WaxSeal key={s.label} seal={s} />
          ))}
        </div>
      </div>

      <div className="seat-pod__talk">
        {line ? (
          <p key={sceneKey} className={`speech speech--${line.kind}`}>
            <span className="speech__tag">
              {LINE_TAG[line.kind]}
              {line.role ? ` · ${line.role}` : ""}
            </span>
            “{line.talk || "…"}”
          </p>
        ) : (
          <p className="speech speech--idle">{seat.alive ? "watching the table…" : "exiled from court"}</p>
        )}
        {line && line.thought && seesSecrets ? (
          <p className="thought" key={`t${sceneKey}`}>
            <span className="thought__tag">private</span>
            {line.thought}
          </p>
        ) : line ? (
          <p className="thought thought--sealed">
            <span className="thought__tag">@trace.redact</span>
            thoughts sealed
          </p>
        ) : null}
      </div>
    </section>
  );
}
