// Wire types — mirror docs/CONTRACT.md (v1) 1-to-1. camelCase everywhere.

export type Role = "Duke" | "Assassin" | "Captain" | "Ambassador" | "Contessa";

export type AgentKind = "Human" | "CardCounter" | "Bluffer" | "Skeptic" | "Opportunist" | "Llm";

export type ActionKind = "Income" | "ForeignAid" | "Coup" | "Tax" | "Assassinate" | "Steal" | "Exchange";

export type ReactionKind = "Pass" | "Challenge" | "Block";

export type TurnPhase =
  | "AwaitAction"
  | "AwaitReactions"
  | "AwaitBlockChallenge"
  | "AwaitLoseCard"
  | "AwaitExchange"
  | "Finished";

export interface CardSlot {
  role: Role | null;
  revealed: boolean;
}

export interface SeatPublic {
  seatId: number;
  name: string;
  modelLabel: string;
  agentKind: AgentKind;
  coins: number;
  alive: boolean;
  cards: CardSlot[];
}

export interface ActionChoice {
  kind: ActionKind;
  targetSeat: number | null;
  claimedRole: Role | null;
  tableTalk: string;
  privateThought: string;
  echoedCards: Role[];
}

export interface ReactionRecord {
  seatId: number;
  kind: ReactionKind;
  claimedBlockRole: Role | null;
  tableTalk: string;
  privateThought: string;
  echoedCards: Role[];
  latencyMs: number;
  timedOut: boolean;
  retries: number;
  cardEchoValid: boolean;
}

export interface ChallengeOutcome {
  challengerSeat: number;
  accusedSeat: number;
  claimedRole: Role;
  bluffCaught: boolean;
  revealedCard: Role;
  loserSeat: number;
  loserCardLost: Role;
}

export interface DecisionMetrics {
  seatId: number;
  phase: TurnPhase;
  attempts: number;
  matches: number;
  rejected: number;
  retries: number;
  timeouts: number;
  fallback: boolean;
}

export interface IntegrityCheck {
  cardEchoChecked: number;
  cardEchoMatches: number;
  illegalAttemptsBlocked: number;
  retriesUsed: number;
  redactionVerified: boolean;
  coinInvariantOk: boolean;
  deckInvariantOk: boolean;
  parallelWindowMs: number;
  decisionMetrics?: DecisionMetrics[] | null;
}

export interface TurnRecord {
  turn: number;
  actorSeat: number;
  action: ActionChoice;
  wasBluff: boolean;
  reactions: ReactionRecord[];
  actionChallenge: ChallengeOutcome | null;
  blockerSeat: number | null;
  blockRole: Role | null;
  blockWasBluff: boolean;
  blockReactions: ReactionRecord[];
  blockChallenge: ChallengeOutcome | null;
  succeeded: boolean;
  summary: string;
  integrity: IntegrityCheck;
  seatsAfter: SeatPublic[];
  deckRemaining: number;
}

export interface SeatStats {
  seatId: number;
  name: string;
  modelLabel: string;
  agentKind: AgentKind;
  won: boolean;
  turnsSurvived: number;
  bluffsAttempted: number;
  bluffsSucceeded: number;
  bluffsCaught: number;
  challengesMade: number;
  challengesWon: number;
  blocksMade: number;
  coupsLaunched: number;
  cardEchoAccuracyPct: number;
  illegalAttemptsBlocked: number;
  avgLatencyMs: number;
}

export interface IntegritySummary {
  totalTurns: number;
  totalDecisions: number;
  cardEchoAccuracyPct: number;
  illegalAttemptsBlocked: number;
  illegalMovesPassed: number;
  secretCardLeaks: number;
  coinInvariantAllOk: boolean;
  deckInvariantAllOk: boolean;
  avgReactionWindowMs: number;
}

export interface MatchReplay {
  format: "court-of-bluffs/1";
  id: string;
  title: string;
  description: string;
  seed: number;
  winnerSeat: number;
  winnerName: string;
  initialSeats: SeatPublic[];
  turns: TurnRecord[];
  stats: SeatStats[];
  integrity: IntegritySummary;
}

export interface PendingPrompt {
  phase: TurnPhase;
  promptSeat: number;
  message: string;
  legalActions: ActionKind[];
  legalTargets: number[];
  legalReactions: ReactionKind[];
  legalBlockRoles: Role[];
  exchangeOptions: Role[];
  exchangeKeepCount: number;
  activeActorSeat: number | null;
  pendingAction: ActionChoice | null;
  pendingBlockerSeat: number | null;
  pendingBlockRole: Role | null;
}

export interface LiveView {
  handle: number;
  turn: number;
  phase: TurnPhase;
  winnerSeat: number | null;
  seats: SeatPublic[];
  deckRemaining: number;
  prompt: PendingPrompt;
  recentTurns: TurnRecord[];
  integrity: IntegritySummary;
  finalReplay: MatchReplay | null;
}

/** Entry in public/replays/manifest.json. */
export interface ReplayManifestEntry {
  id: string;
  title: string;
  file: string;
  description?: string;
  seed?: number;
}

export interface ReplayManifest {
  format?: string;
  replays: ReplayManifestEntry[];
}
