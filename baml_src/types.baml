enum Role {
    Duke,
    Assassin,
    Captain,
    Ambassador,
    Contessa,
}

enum AgentKind {
    Human,
    CardCounter,
    Bluffer,
    Skeptic,
    Opportunist,
    Llm,
}

enum ActionKind {
    Income,
    ForeignAid,
    Coup,
    Tax,
    Assassinate,
    Steal,
    Exchange,
}

enum ReactionKind {
    Pass,
    Challenge,
    Block,
}

enum TurnPhase {
    AwaitAction,
    AwaitReactions,
    AwaitBlockChallenge,
    AwaitLoseCard,
    AwaitExchange,
    Finished,
}

class CardSlot {
    role: Role? @trace.redact,
    revealed: bool,
}

class SeatPublic {
    seatId: int,
    name: string,
    modelLabel: string,
    agentKind: AgentKind,
    coins: int,
    alive: bool,
    cards: CardSlot[],
}

class ActionChoice {
    kind: ActionKind,
    targetSeat: int?,
    claimedRole: Role?,
    tableTalk: string,
    privateThought: string @trace.redact,
    echoedCards: Role[] @trace.redact,
}

class ReactionRecord {
    seatId: int,
    kind: ReactionKind,
    claimedBlockRole: Role?,
    tableTalk: string,
    privateThought: string @trace.redact,
    echoedCards: Role[] @trace.redact,
    latencyMs: float,
    timedOut: bool,
    retries: int,
    cardEchoValid: bool,
}

class ChallengeOutcome {
    challengerSeat: int,
    accusedSeat: int,
    claimedRole: Role,
    bluffCaught: bool,
    revealedCard: Role,
    loserSeat: int,
    loserCardLost: Role,
}

class DecisionMetrics {
    seatId: int,
    phase: TurnPhase,
    attempts: int,
    matches: int,
    rejected: int,
    retries: int,
    timeouts: int,
    fallback: bool,
}

class IntegrityCheck {
    cardEchoChecked: int,
    cardEchoMatches: int,
    illegalAttemptsBlocked: int,
    retriesUsed: int,
    redactionVerified: bool,
    coinInvariantOk: bool,
    deckInvariantOk: bool,
    parallelWindowMs: float,
    decisionMetrics: DecisionMetrics[]?,
}

class TurnRecord {
    turn: int,
    actorSeat: int,
    action: ActionChoice,
    wasBluff: bool @trace.redact,
    reactions: ReactionRecord[],
    actionChallenge: ChallengeOutcome?,
    blockerSeat: int?,
    blockRole: Role?,
    blockWasBluff: bool @trace.redact,
    blockReactions: ReactionRecord[],
    blockChallenge: ChallengeOutcome?,
    succeeded: bool,
    summary: string,
    integrity: IntegrityCheck,
    seatsAfter: SeatPublic[],
    deckRemaining: int,
}

class SeatStats {
    seatId: int,
    name: string,
    modelLabel: string,
    agentKind: AgentKind,
    won: bool,
    turnsSurvived: int,
    bluffsAttempted: int,
    bluffsSucceeded: int,
    bluffsCaught: int,
    challengesMade: int,
    challengesWon: int,
    blocksMade: int,
    coupsLaunched: int,
    cardEchoAccuracyPct: float,
    illegalAttemptsBlocked: int,
    avgLatencyMs: float,
}

class IntegritySummary {
    totalTurns: int,
    totalDecisions: int,
    cardEchoAccuracyPct: float,
    illegalAttemptsBlocked: int,
    illegalMovesPassed: int,
    secretCardLeaks: int,
    coinInvariantAllOk: bool,
    deckInvariantAllOk: bool,
    avgReactionWindowMs: float,
}

class MatchReplay {
    format: "court-of-bluffs/1",
    id: string,
    title: string,
    description: string,
    seed: int,
    winnerSeat: int,
    winnerName: string,
    initialSeats: SeatPublic[],
    turns: TurnRecord[],
    stats: SeatStats[],
    integrity: IntegritySummary,
}

class PendingPrompt {
    phase: TurnPhase,
    promptSeat: int,
    message: string,
    legalActions: ActionKind[],
    legalTargets: int[],
    legalReactions: ReactionKind[],
    legalBlockRoles: Role[],
    exchangeOptions: Role[] @trace.redact,
    exchangeKeepCount: int,
    activeActorSeat: int?,
    pendingAction: ActionChoice?,
    pendingBlockerSeat: int?,
    pendingBlockRole: Role?,
}

class LiveView {
    handle: int,
    turn: int,
    phase: TurnPhase,
    winnerSeat: int?,
    seats: SeatPublic[],
    deckRemaining: int,
    prompt: PendingPrompt,
    recentTurns: TurnRecord[],
    integrity: IntegritySummary,
    finalReplay: MatchReplay?,
}

class SeatSecret {
    cards: Role[] @trace.redact,
}

class SeatPerspective {
    seatId: int,
    own: SeatSecret,
    seats: SeatPublic[],
    history: string[],
}

class IllegalDecision {
    message: string @trace.redact,
}

class InvalidSeat {
    message: string,
}

class InvalidHandle {
    message: string,
}

class DecisionRequest {
    perspective: SeatPerspective,
    prompt: PendingPrompt,
    turn: int,
}

class ReactionChoice {
    kind: ReactionKind,
    claimedBlockRole: Role?,
    tableTalk: string,
    privateThought: string @trace.redact,
    echoedCards: Role[] @trace.redact,
}

class CardChoice {
    indices: int[] @trace.redact,
    echoedCards: Role[] @trace.redact,
    tableTalk: string,
    privateThought: string @trace.redact,
}

class AgentDecision {
    action: ActionChoice?,
    reaction: ReactionChoice?,
    cards: CardChoice?,
}

class DecisionResult {
    choice: AgentDecision,
    checked: int,
    matched: int,
    rejected: int,
    retries: int,
    latencyMs: float,
    timeouts: int,
    fallback: bool,
}

class TableState {
    seats: SeatPublic[],
    deck: Role[] @trace.redact,
    treasury: int,
    rng: baml.random.Xoshiro256PlusPlus,
}

function required<T>(value: T?, message: string) -> T {
    value ?? baml.sys.panic(message)
}
