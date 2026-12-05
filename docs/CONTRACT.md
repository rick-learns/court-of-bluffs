# Court of Bluffs — Shared Wire & SDK Contract (`v1`)

This contract defines the exact data structures and BAML SDK functions shared between `baml_src/` (engine, rules, parallel `spawn()` reaction orchestrator, LLM/heuristic agents, evals) and `web/` (Art-Deco Masquerade Replay Theater & Play-Live Browser Client).

All field names in wire types use **camelCase** so `baml.json.stringify` and generated TypeScript SDK types match 1-to-1 with zero adapter boilerplate.

---

## 1. Domain Enums & Primitives

```ts
export type Role = "Duke" | "Assassin" | "Captain" | "Ambassador" | "Contessa";

export type AgentKind =
  | "Human"
  | "CardCounter"
  | "Bluffer"
  | "Skeptic"
  | "Opportunist"
  | "Llm";

export type ActionKind =
  | "Income"
  | "ForeignAid"
  | "Coup"
  | "Tax"
  | "Assassinate"
  | "Steal"
  | "Exchange";

export type ReactionKind = "Pass" | "Challenge" | "Block";

export type TurnPhase =
  | "AwaitAction"
  | "AwaitReactions"
  | "AwaitBlockChallenge"
  | "AwaitLoseCard"
  | "AwaitExchange"
  | "Finished";
```

---

## 2. Core Data Classes (Exact Wire Shapes)

```ts
export interface CardSlot {
  role: Role | null;   // null ONLY when redacted in a SeatPerspective view
  revealed: boolean;   // true once lost/eliminated
}

export interface SeatPublic {
  seatId: number;          // 0..3
  name: string;            // e.g. "Marquis Sol", "Viper Neon", "Duchess Opus", "Baron Qwen"
  modelLabel: string;      // e.g. "CardCounter (Bot)" or "qwen3.5-4b (Local LLM)"
  agentKind: AgentKind;
  coins: number;
  alive: boolean;
  cards: CardSlot[];       // In God View / replay: real roles. In SeatPerspective: hidden for other seats!
}

export interface ActionChoice {
  kind: ActionKind;
  targetSeat: number | null; // required for Coup, Assassinate, Steal; null otherwise
  claimedRole: Role | null;  // Duke (Tax), Assassin (Assassinate), Captain (Steal), Ambassador (Exchange), null otherwise
  tableTalk: string;         // short in-character line spoken at the table (<= 160 chars)
  privateThought: string;    // internal reasoning (hidden in redacted seat view!)
  echoedCards: Role[];       // cards the agent believes it holds (verified against real hand!)
}

export interface ReactionRecord {
  seatId: number;
  kind: ReactionKind;
  claimedBlockRole: Role | null; // Duke (blocks ForeignAid), Contessa (blocks Assassinate), Captain/Ambassador (blocks Steal)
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
  bluffCaught: boolean;          // true => accused lied and loses 1 card; false => accused proved card, reshuffled, challenger loses 1 card
  revealedCard: Role;            // card lost (if bluffCaught) or proven (if !bluffCaught)
  loserSeat: number;
  loserCardLost: Role;
}

export interface IntegrityCheck {
  cardEchoChecked: number;       // total agent decisions checked this turn
  cardEchoMatches: number;       // how many echoed exact live cards
  illegalAttemptsBlocked: number;// illegal moves rejected by referee before retry/fallback
  retriesUsed: number;
  redactionVerified: boolean;    // true when opponent live cards were strictly masked in SeatPerspective + @trace.redact
  coinInvariantOk: boolean;      // treasury + sum(seat.coins) == 50
  deckInvariantOk: boolean;      // live + revealed + courtDeck == 15 (3 per role)
  parallelWindowMs: number;      // wall duration of spawn() reaction fan-out
}

export interface TurnRecord {
  turn: number;                  // 1-indexed
  actorSeat: number;
  action: ActionChoice;
  wasBluff: boolean;             // true iff action.claimedRole != null && actor did NOT hold that live role
  reactions: ReactionRecord[];   // parallel spawn() reactions to the action
  actionChallenge: ChallengeOutcome | null;
  blockerSeat: number | null;
  blockRole: Role | null;
  blockWasBluff: boolean;
  blockReactions: ReactionRecord[]; // parallel spawn() challenge window on the block
  blockChallenge: ChallengeOutcome | null;
  succeeded: boolean;
  summary: string;               // concise human-readable resolution line
  integrity: IntegrityCheck;
  seatsAfter: SeatPublic[];      // full God-View state snapshot after turn resolves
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
  cardEchoAccuracyPct: number;   // 100.0 when every decision echoed exact hand
  illegalAttemptsBlocked: number;
  illegalMovesPassed: number;    // ALWAYS 0 by construction
  secretCardLeaks: number;       // ALWAYS 0 by construction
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
  initialSeats: SeatPublic[];    // God-View initial state (Turn 0)
  turns: TurnRecord[];
  stats: SeatStats[];
  integrity: IntegritySummary;
}
```

---

## 3. Interactive Human-vs-BAML Session State (`LiveView`)

For **Play vs 3 BAML Agents** in the browser (Human sits in Seat `0`, Bots in Seats `1..3`):

```ts
export interface PendingPrompt {
  phase: TurnPhase;
  promptSeat: number;            // 0 when waiting on human, 1..3 when AI can be stepped
  message: string;
  legalActions: ActionKind[];    // populated in AwaitAction
  legalTargets: number[];        // alive opponent seatIds
  legalReactions: ReactionKind[];// populated in AwaitReactions / AwaitBlockChallenge
  legalBlockRoles: Role[];       // populated if Block is legal
  exchangeOptions: Role[];       // populated in AwaitExchange (live cards + 2 drawn; human picks keepCount)
  exchangeKeepCount: number;     // 1 or 2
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
  seats: SeatPublic[];           // Seat 0 sees own cards; Seats 1..3 hidden unless revealed or game Finished!
  deckRemaining: number;
  prompt: PendingPrompt;
  recentTurns: TurnRecord[];     // resolved turns so far (with opponent private thoughts masked until Finished)
  integrity: IntegritySummary;
  finalReplay: MatchReplay | null; // populated once phase == "Finished"
}
```

---

## 4. Exported BAML API Functions (`baml_src/api.baml`)

Every function below is exported in `baml_src/api.baml` so `baml generate` emits both async and `*_sync` TypeScript bindings:

1. `run_demo_match(seed: int, title: string) -> MatchReplay`
   - Runs a full 4-seat deterministic Coup match (`CardCounter`, `Bluffer`, `Skeptic`, `Opportunist`) using parallel `spawn` reaction windows and returns the verified `MatchReplay`.
2. `run_llm_match(seed: int, title: string, llm_seats_csv: string) -> MatchReplay`
   - Runs a 4-seat match where seat indices listed in `llm_seats_csv` (e.g. `"0,1,2,3"` or `"0,1"`) use `LlmAgent` backed by `env.LLM_BASE_URL` / `env.LLM_MODEL` / `env.LLM_API_KEY` (with automatic retry on card-echo or rule violation + timeout fallback), and remaining seats use deterministic heuristic agents.
3. `verify_replay_json(replay_json: string) -> IntegritySummary`
   - Independently audits a serialized `MatchReplay` JSON for coin conservation, 15-card conservation, zero leaked secrets, and zero illegal moves passed.
4. `live_create(seed: int, human_name: string) -> int`
   - Creates a stateful Human (Seat 0) vs 3 BAML Bot interactive game in the engine registry and returns its handle.
5. `live_view(handle: int) -> LiveView`
   - Returns the strictly redacted `LiveView` for Seat 0 (human).
6. `live_step_ai(handle: int) -> LiveView`
   - Advances the next AI decision/phase cleanly until either Seat 0 (human) needs to act/react or the match finishes.
7. `live_submit_action(handle: int, kind: ActionKind, target_seat: int?, table_talk: string) -> LiveView`
   - Submits Seat 0's action (validated by `rules.baml`), resolves/advances to next human prompt or AI step.
8. `live_submit_reaction(handle: int, kind: ReactionKind, block_role: Role?, table_talk: string) -> LiveView`
   - Submits Seat 0's `Pass | Challenge | Block` reaction.
9. `live_submit_lose_card(handle: int, card_index: int) -> LiveView`
   - Submits which of Seat 0's **face-down (live)** cards (`0` or `1`, indexing into live cards only, not `SeatPublic.cards`) to flip face-up when losing an influence. Throws `IllegalDecision` / `InvalidHandle` on invalid index or wrong phase.
10. `live_submit_exchange(handle: int, keep_indices_csv: string) -> LiveView`
    - Submits which card indices from `prompt.exchangeOptions` (ordered as live cards first, followed by the 2 drawn cards) Seat 0 keeps during Ambassador Exchange (e.g. `"0,2"` or `"1"`). Throws `IllegalDecision` / `InvalidHandle` on invalid/duplicate indices or wrong phase.
11. `live_free(handle: int) -> void`
    - Releases the game handle from the registry. Throws `InvalidHandle` if the handle is unknown or already freed.
12. `run_arena_match(seed: int, title: string, lineup_csv: string) -> MatchReplay`
    - Runs a 4-seat match from a comma-separated seat lineup supporting `claude:<model>`, `codex:<model>`, `agy:<model>`, `local:<model>` / `openai:<model>`, and `bot:<CardCounter|Bluffer|Skeptic|Opportunist>`. CLI seats require native execution and are rejected in browser WASM.

*(Note on generated TypeScript bindings: BAML's TS generator emits nullable fields as optional `T | null | undefined`; web callers should treat `undefined` identically to `null`, and must `await` the async SDK functions for any call that executes `spawn()` / futures in browser WASM.)*

---

## 5. Safety, Rules Variant & Determinism Notes

- **No secrets anywhere in source or replays.** LLM configuration reads from environment variables at runtime (`env.LLM_BASE_URL`, `env.LLM_MODEL`, `env.LLM_API_KEY`, `env.LLM_DECISION_TIMEOUT_MS`), with a loopback-only local default (`http://127.0.0.1:18191/v1`).
- **`@trace.redact` + `http_bodies = false`:** Live hole cards, court deck, prompts, and private thoughts are annotated `@trace.redact`, and `baml.toml` sets `[bridge] http_bodies = false` and `[pack] http_bodies = false` so network spans never record private hands.
- **Client-side determinism note:** In browser Play Live mode, the deterministic engine runs client-side in WASM; `LiveView` redaction enforces strict display & agent-prompt secrecy (not adversarial browser DevTools anti-cheat).
- **Single-reaction-window variant:** Each turn runs one parallel `spawn()` opponent reaction window (Challenge / Block / Pass); if a target challenges an Assassinate/Steal and fails, the action proceeds directly without opening a second block window.
- **No god files:** Keep modules focused and cohesive (`types`, `deck`, `rules`, `agents`, `llm`, `cli_clients`, `engine`, `api`, `tests` in `baml_src/`; modular components and styles in `web/src/`).
