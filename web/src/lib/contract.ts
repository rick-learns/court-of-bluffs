// Contract boundary helpers (docs/CONTRACT.md v1).
//
// 1. Normalizers: BAML's TS generator emits nullable fields as optional
//    `T | null | undefined`, and a JSON round-trip drops `undefined` keys
//    entirely. Everything that crosses the bridge is rebuilt here so every
//    nullable contract field is an explicit `null`.
// 2. Validator: replays loaded from disk/network are shape-checked before the
//    UI accepts them, so a malformed file fails loudly instead of crashing a
//    component mid-render.

import type {
  ActionChoice,
  CardSlot,
  ChallengeOutcome,
  IntegrityCheck,
  LiveView,
  MatchReplay,
  PendingPrompt,
  ReactionRecord,
  ReplayManifest,
  SeatPublic,
  TurnRecord,
} from "../types";

/** Loosely-typed SDK output: any nullable field may be missing/undefined. */
type Loose<T> = { [K in keyof T]?: T[K] | null | undefined };

const nul = <T>(v: T | null | undefined): T | null => (v === undefined ? null : v);
const arr = <T>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);

function normalizeCard(c: Loose<CardSlot>): CardSlot {
  return { role: nul(c.role), revealed: !!c.revealed };
}

export function normalizeSeat(s: Loose<SeatPublic>): SeatPublic {
  return { ...(s as SeatPublic), cards: arr(s.cards).map((c) => normalizeCard(c as Loose<CardSlot>)) };
}

function normalizeAction(a: Loose<ActionChoice>): ActionChoice {
  return {
    ...(a as ActionChoice),
    targetSeat: nul(a.targetSeat),
    claimedRole: nul(a.claimedRole),
    tableTalk: a.tableTalk ?? "",
    privateThought: a.privateThought ?? "",
    echoedCards: arr(a.echoedCards),
  };
}

function normalizeReaction(r: Loose<ReactionRecord>): ReactionRecord {
  return {
    ...(r as ReactionRecord),
    claimedBlockRole: nul(r.claimedBlockRole),
    tableTalk: r.tableTalk ?? "",
    privateThought: r.privateThought ?? "",
    echoedCards: arr(r.echoedCards),
  };
}

const normalizeChallenge = (c: ChallengeOutcome | null | undefined): ChallengeOutcome | null => (c ? { ...c } : null);

export function normalizeTurn(t: Loose<TurnRecord>): TurnRecord {
  const rawIntegrity = (t.integrity ?? {}) as Loose<IntegrityCheck>;
  return {
    ...(t as TurnRecord),
    action: normalizeAction((t.action ?? {}) as Loose<ActionChoice>),
    reactions: arr(t.reactions).map((r) => normalizeReaction(r as Loose<ReactionRecord>)),
    actionChallenge: normalizeChallenge(t.actionChallenge),
    blockerSeat: nul(t.blockerSeat),
    blockRole: nul(t.blockRole),
    blockReactions: arr(t.blockReactions).map((r) => normalizeReaction(r as Loose<ReactionRecord>)),
    blockChallenge: normalizeChallenge(t.blockChallenge),
    integrity: {
      ...(rawIntegrity as IntegrityCheck),
      decisionMetrics: rawIntegrity.decisionMetrics ? [...rawIntegrity.decisionMetrics] : null,
    },
    seatsAfter: arr(t.seatsAfter).map((s) => normalizeSeat(s as Loose<SeatPublic>)),
  };
}

export function normalizeReplay(r: Loose<MatchReplay>): MatchReplay {
  return {
    ...(r as MatchReplay),
    initialSeats: arr(r.initialSeats).map((s) => normalizeSeat(s as Loose<SeatPublic>)),
    turns: arr(r.turns).map((t) => normalizeTurn(t as Loose<TurnRecord>)),
    stats: arr(r.stats),
  };
}

function normalizePrompt(p: Loose<PendingPrompt>): PendingPrompt {
  return {
    ...(p as PendingPrompt),
    legalActions: arr(p.legalActions),
    legalTargets: arr(p.legalTargets),
    legalReactions: arr(p.legalReactions),
    legalBlockRoles: arr(p.legalBlockRoles),
    exchangeOptions: arr(p.exchangeOptions),
    activeActorSeat: nul(p.activeActorSeat),
    pendingAction: p.pendingAction ? normalizeAction(p.pendingAction as Loose<ActionChoice>) : null,
    pendingBlockerSeat: nul(p.pendingBlockerSeat),
    pendingBlockRole: nul(p.pendingBlockRole),
  };
}

export function normalizeLiveView(v: Loose<LiveView>): LiveView {
  return {
    ...(v as LiveView),
    winnerSeat: nul(v.winnerSeat),
    seats: arr(v.seats).map((s) => normalizeSeat(s as Loose<SeatPublic>)),
    prompt: normalizePrompt((v.prompt ?? {}) as Loose<PendingPrompt>),
    recentTurns: arr(v.recentTurns).map((t) => normalizeTurn(t as Loose<TurnRecord>)),
    finalReplay: v.finalReplay ? normalizeReplay(v.finalReplay as Loose<MatchReplay>) : null,
  };
}

// ---------------------------------------------------------------- validation

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string";

function seatProblems(s: unknown, where: string): string[] {
  if (!isObj(s)) return [`${where} is not an object`];
  const out: string[] = [];
  if (!isNum(s.seatId)) out.push(`${where}.seatId`);
  if (!isStr(s.name)) out.push(`${where}.name`);
  if (!isNum(s.coins)) out.push(`${where}.coins`);
  if (typeof s.alive !== "boolean") out.push(`${where}.alive`);
  if (!Array.isArray(s.cards) || !s.cards.every((c) => isObj(c) && typeof c.revealed === "boolean")) out.push(`${where}.cards`);
  return out;
}

function turnProblems(t: unknown, i: number, seatCount: number): string[] {
  const where = `turns[${i}]`;
  if (!isObj(t)) return [`${where} is not an object`];
  const out: string[] = [];
  if (t.turn !== i + 1) out.push(`${where}.turn (expected ${i + 1})`);
  if (!isNum(t.actorSeat) || t.actorSeat < 0 || t.actorSeat >= seatCount) out.push(`${where}.actorSeat`);
  if (!isObj(t.action) || !isStr(t.action.kind)) out.push(`${where}.action`);
  if (!Array.isArray(t.reactions)) out.push(`${where}.reactions`);
  if (!Array.isArray(t.blockReactions)) out.push(`${where}.blockReactions`);
  if (!isObj(t.integrity)) out.push(`${where}.integrity`);
  if (!isStr(t.summary)) out.push(`${where}.summary`);
  if (!Array.isArray(t.seatsAfter) || t.seatsAfter.length !== seatCount) out.push(`${where}.seatsAfter`);
  else t.seatsAfter.forEach((s, j) => out.push(...seatProblems(s, `${where}.seatsAfter[${j}]`)));
  return out;
}

function statProblems(s: unknown, i: number): string[] {
  const where = `stats[${i}]`;
  if (!isObj(s)) return [`${where} is not an object`];
  const out: string[] = [];
  if (!isNum(s.seatId)) out.push(`${where}.seatId`);
  if (!isStr(s.name)) out.push(`${where}.name`);
  if (typeof s.won !== "boolean") out.push(`${where}.won`);
  if (!isNum(s.turnsSurvived)) out.push(`${where}.turnsSurvived`);
  if (!isNum(s.bluffsAttempted)) out.push(`${where}.bluffsAttempted`);
  if (!isNum(s.bluffsSucceeded)) out.push(`${where}.bluffsSucceeded`);
  if (!isNum(s.bluffsCaught)) out.push(`${where}.bluffsCaught`);
  if (!isNum(s.challengesMade)) out.push(`${where}.challengesMade`);
  if (!isNum(s.challengesWon)) out.push(`${where}.challengesWon`);
  if (!isNum(s.cardEchoAccuracyPct)) out.push(`${where}.cardEchoAccuracyPct`);
  return out;
}

/** Returns every contract violation found (empty array = acceptable replay). */
export function replayProblems(value: unknown): string[] {
  if (!isObj(value)) return ["replay is not an object"];
  const out: string[] = [];
  if (value.format !== "court-of-bluffs/1") out.push(`format (got ${JSON.stringify(value.format)})`);
  if (!isStr(value.id) || !value.id) out.push("id");
  if (!isStr(value.title)) out.push("title");
  if (!isNum(value.seed)) out.push("seed");
  if (!Array.isArray(value.initialSeats) || value.initialSeats.length === 0) out.push("initialSeats");
  const seatCount = Array.isArray(value.initialSeats) ? value.initialSeats.length : 0;
  if (Array.isArray(value.initialSeats)) value.initialSeats.forEach((s, j) => out.push(...seatProblems(s, `initialSeats[${j}]`)));
  if (!isNum(value.winnerSeat) || value.winnerSeat < 0 || value.winnerSeat >= seatCount) out.push("winnerSeat");
  if (!Array.isArray(value.turns)) out.push("turns");
  else value.turns.forEach((t, i) => out.push(...turnProblems(t, i, seatCount)));
  if (!Array.isArray(value.stats) || value.stats.length !== seatCount) out.push("stats");
  else value.stats.forEach((s, i) => out.push(...statProblems(s, i)));
  if (!isObj(value.integrity)) out.push("integrity");
  return out;
}

/** Validates + normalizes an untrusted replay; throws a readable error on violation. */
export function parseReplay(value: unknown, source: string): MatchReplay {
  const problems = replayProblems(value);
  if (problems.length > 0) {
    const shown = problems.slice(0, 5).join(", ");
    throw new Error(`${source} is not a valid court-of-bluffs/1 replay: ${shown}${problems.length > 5 ? ` (+${problems.length - 5} more)` : ""}`);
  }
  return normalizeReplay(value as Loose<MatchReplay>);
}

export function parseManifest(value: unknown): ReplayManifest {
  if (!isObj(value) || !Array.isArray(value.replays)) throw new Error("manifest.json has no replays[]");
  const replays = value.replays.filter(
    (e): e is ReplayManifest["replays"][number] =>
      isObj(e) && isStr(e.id) && isStr(e.title) && isStr(e.file) && /^[\w.-]+\.json$/.test(e.file) && (e.seed === undefined || isNum(e.seed)),
  );
  return { format: isStr(value.format) ? value.format : undefined, replays };
}
