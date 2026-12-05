// Derives a render-ready "scene" for the velvet table from either a replay frame
// or a live view, applying @trace.redact-style perspective masking.

import { TOTAL_COINS } from "./rules";
import type {
  ActionChoice,
  LiveView,
  MatchReplay,
  ReactionKind,
  ReactionRecord,
  Role,
  SeatPublic,
  SeatStats,
  TurnPhase,
  TurnRecord,
} from "../types";

/** "god" = full truth; a number = that seat's redacted perspective. */
export type Perspective = "god" | number;

export type LineKind = "action" | "block" | "challenge" | "pass";

export interface SeatLine {
  kind: LineKind;
  talk: string;
  thought: string;
  role: Role | null;
}

export type SealTone = "crimson" | "brass" | "jade" | "ivory";
export interface Seal {
  label: string;
  tone: SealTone;
}

export type StampKind = "BLUFF CAUGHT" | "PROVED" | "BLOCKED" | "COUP" | "ASSASSINATED" | "GRANTED" | "FOILED";

export interface PendingDeclaration {
  phase: TurnPhase;
  actorSeat: number;
  action: ActionChoice;
  blockerSeat: number | null;
  blockRole: Role | null;
}

export interface TableScene {
  seats: SeatPublic[];
  prevSeats: SeatPublic[] | null;
  turn: TurnRecord | null;
  pending: PendingDeclaration | null;
  turnNumber: number;
  deckRemaining: number;
  treasury: number;
  winnerSeat: number | null;
  viewer: Perspective;
  lines: Map<number, SeatLine>;
  seals: Map<number, Seal[]>;
  stamp: StampKind | null;
}

export const canSeeSecrets = (viewer: Perspective, seat: number): boolean => viewer === "god" || viewer === seat;

export function redactSeats(seats: SeatPublic[], viewer: Perspective): SeatPublic[] {
  if (viewer === "god") return seats;
  return seats.map((s) =>
    s.seatId === viewer
      ? s
      : { ...s, cards: s.cards.map((c) => (c.revealed ? c : { role: null, revealed: false })) },
  );
}

/** Strip a seat's private reasoning and hand echo unless the viewer may see them. */
function projectAction(a: ActionChoice, owner: number, viewer: Perspective): ActionChoice {
  return canSeeSecrets(viewer, owner) ? a : { ...a, privateThought: "", echoedCards: [] };
}

function projectReaction(r: ReactionRecord, viewer: Perspective): ReactionRecord {
  return canSeeSecrets(viewer, r.seatId) ? r : { ...r, privateThought: "", echoedCards: [] };
}

/**
 * @trace.redact projection of one turn for a seat perspective: opponents'
 * live card roles, private thoughts and card echoes are removed, and a bluff
 * flag survives only if the viewer made it or a challenge exposed it.
 */
export function projectTurn(turn: TurnRecord, viewer: Perspective): TurnRecord {
  if (viewer === "god") return turn;
  return {
    ...turn,
    action: projectAction(turn.action, turn.actorSeat, viewer),
    wasBluff: turn.wasBluff && (canSeeSecrets(viewer, turn.actorSeat) || !!turn.actionChallenge?.bluffCaught),
    reactions: turn.reactions.map((r) => projectReaction(r, viewer)),
    blockWasBluff:
      turn.blockWasBluff &&
      ((turn.blockerSeat !== null && canSeeSecrets(viewer, turn.blockerSeat)) || !!turn.blockChallenge?.bluffCaught),
    blockReactions: turn.blockReactions.map((r) => projectReaction(r, viewer)),
    seatsAfter: redactSeats(turn.seatsAfter, viewer),
  };
}

export function projectTurns(turns: TurnRecord[], viewer: Perspective): TurnRecord[] {
  return viewer === "god" ? turns : turns.map((t) => projectTurn(t, viewer));
}

export function treasuryOf(seats: SeatPublic[]): number {
  return TOTAL_COINS - seats.reduce((sum, s) => sum + s.coins, 0);
}

function lineKind(kind: ReactionKind): LineKind {
  return kind === "Block" ? "block" : kind === "Challenge" ? "challenge" : "pass";
}

export function linesForTurn(turn: TurnRecord): Map<number, SeatLine> {
  const lines = new Map<number, SeatLine>();
  lines.set(turn.actorSeat, {
    kind: "action",
    talk: turn.action.tableTalk,
    thought: turn.action.privateThought,
    role: turn.action.claimedRole,
  });
  for (const r of turn.reactions) {
    lines.set(r.seatId, { kind: lineKind(r.kind), talk: r.tableTalk, thought: r.privateThought, role: r.claimedBlockRole });
  }
  for (const r of turn.blockReactions) {
    if (r.kind === "Pass" && lines.has(r.seatId)) continue;
    lines.set(r.seatId, { kind: lineKind(r.kind), talk: r.tableTalk, thought: r.privateThought, role: r.claimedBlockRole });
  }
  return lines;
}

export function stampForTurn(turn: TurnRecord): StampKind {
  if (turn.actionChallenge?.bluffCaught || turn.blockChallenge?.bluffCaught) return "BLUFF CAUGHT";
  if (turn.blockerSeat !== null && !turn.succeeded) return "BLOCKED";
  if (turn.actionChallenge && !turn.actionChallenge.bluffCaught && turn.action.kind !== "Assassinate") return "PROVED";
  if (turn.action.kind === "Coup") return "COUP";
  if (turn.action.kind === "Assassinate" && turn.succeeded) return "ASSASSINATED";
  return turn.succeeded ? "GRANTED" : "FOILED";
}

function push(map: Map<number, Seal[]>, seat: number, seal: Seal) {
  const list = map.get(seat) ?? [];
  if (!list.some((s) => s.label === seal.label)) list.push(seal);
  map.set(seat, list);
}

export function sealsForTurn(turn: TurnRecord | null, seats: SeatPublic[], viewer: Perspective, winnerSeat: number | null) {
  const seals = new Map<number, Seal[]>();
  if (turn) {
    const actor = turn.actorSeat;
    const ac = turn.actionChallenge;
    const bc = turn.blockChallenge;
    // A bluff is secret until it is exposed: only God View or the bluffer sees it.
    if (turn.wasBluff && (ac?.bluffCaught || canSeeSecrets(viewer, actor))) push(seals, actor, { label: "BLUFFING", tone: "crimson" });
    if (ac) {
      push(seals, ac.accusedSeat, { label: "CHALLENGED!", tone: "crimson" });
      push(seals, ac.accusedSeat, ac.bluffCaught ? { label: "CAUGHT", tone: "crimson" } : { label: "PROVED", tone: "jade" });
    }
    if (turn.blockerSeat !== null) {
      push(seals, turn.blockerSeat, { label: "BLOCKED", tone: "brass" });
      if (turn.blockWasBluff && (bc?.bluffCaught || canSeeSecrets(viewer, turn.blockerSeat)))
        push(seals, turn.blockerSeat, { label: "BLUFFING", tone: "crimson" });
    }
    if (bc) {
      push(seals, bc.accusedSeat, { label: "CHALLENGED!", tone: "crimson" });
      push(seals, bc.accusedSeat, bc.bluffCaught ? { label: "CAUGHT", tone: "crimson" } : { label: "PROVED", tone: "jade" });
    }
  }
  for (const s of seats) {
    if (!s.alive) seals.set(s.seatId, [{ label: "EXILED", tone: "crimson" }]);
    if (winnerSeat === s.seatId) push(seals, s.seatId, { label: "VICTOR", tone: "brass" });
  }
  return seals;
}

/** Clamp an arbitrary frame index into [0, turns.length] (0 = overture). */
export function clampFrame(index: number, totalTurns: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(totalTurns, Math.trunc(index)));
}

export function sceneFromReplay(replay: MatchReplay, frame: number, viewer: Perspective): TableScene {
  const index = clampFrame(frame, replay.turns.length);
  const rawTurn = index > 0 ? (replay.turns[index - 1] ?? null) : null;
  const truthSeats = rawTurn ? rawTurn.seatsAfter : replay.initialSeats;
  const prevTruth = index > 1 ? (replay.turns[index - 2]?.seatsAfter ?? null) : index === 1 ? replay.initialSeats : null;
  const winnerSeat = index === replay.turns.length ? replay.winnerSeat : null;
  // Project at the boundary: nothing below this point holds opponent secrets.
  const turn = rawTurn ? projectTurn(rawTurn, viewer) : null;
  return {
    seats: redactSeats(truthSeats, viewer),
    prevSeats: prevTruth ? redactSeats(prevTruth, viewer) : null,
    turn,
    pending: null,
    turnNumber: turn?.turn ?? 0,
    deckRemaining: turn?.deckRemaining ?? 7,
    treasury: treasuryOf(truthSeats),
    winnerSeat,
    viewer,
    lines: turn ? linesForTurn(turn) : new Map(),
    seals: sealsForTurn(turn, truthSeats, viewer, winnerSeat),
    stamp: turn ? stampForTurn(turn) : null,
  };
}

export function sceneFromLive(view: LiveView, prev: LiveView | null): TableScene {
  const viewer: Perspective = view.phase === "Finished" ? "god" : 0;
  const p = view.prompt;
  const pending: PendingDeclaration | null =
    p.pendingAction && p.activeActorSeat !== null
      ? {
          phase: p.phase,
          actorSeat: p.activeActorSeat,
          action: projectAction(p.pendingAction, p.activeActorSeat, viewer),
          blockerSeat: p.pendingBlockerSeat,
          blockRole: p.pendingBlockRole,
        }
      : null;
  const last = view.recentTurns.length ? view.recentTurns[view.recentTurns.length - 1] : null;
  const turn = last ? projectTurn(last, viewer) : null;
  const lines = pending ? new Map<number, SeatLine>() : turn ? linesForTurn(turn) : new Map<number, SeatLine>();
  if (pending) {
    lines.set(pending.actorSeat, {
      kind: "action",
      talk: pending.action.tableTalk,
      thought: pending.action.privateThought,
      role: pending.action.claimedRole,
    });
    if (pending.blockerSeat !== null)
      lines.set(pending.blockerSeat, { kind: "block", talk: `Blocked — as ${pending.blockRole ?? "?"}.`, thought: "", role: pending.blockRole });
  }
  return {
    seats: redactSeats(view.seats, viewer),
    prevSeats: prev ? redactSeats(prev.seats, viewer) : null,
    turn: pending ? null : turn,
    pending,
    turnNumber: view.turn,
    deckRemaining: view.deckRemaining,
    treasury: treasuryOf(view.seats),
    winnerSeat: view.winnerSeat,
    viewer,
    lines,
    seals: sealsForTurn(pending ? null : turn, view.seats, viewer, view.winnerSeat),
    stamp: !pending && turn ? stampForTurn(turn) : null,
  };
}

/** Per-seat stats as a perspective may see them: `null` = hidden bluff tally. */
export type VisibleSeatStats = Omit<SeatStats, "bluffsAttempted" | "bluffsSucceeded" | "bluffsCaught"> & {
  bluffsAttempted: number | null;
  bluffsSucceeded: number | null;
  bluffsCaught: number | null;
};

/**
 * Bluff totals reveal which claims were lies, i.e. hidden hands. A seat
 * perspective sees only its own until the final turn; God View sees all.
 */
export function projectStats(stats: SeatStats[], viewer: Perspective, revealAll: boolean): VisibleSeatStats[] {
  if (viewer === "god" || revealAll) return stats;
  return stats.map((s) =>
    s.seatId === viewer ? s : { ...s, bluffsAttempted: null, bluffsSucceeded: null, bluffsCaught: null },
  );
}
