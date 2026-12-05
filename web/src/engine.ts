// Engine bridge: lazily loads the generated BAML web SDK (./baml_sdk/index.ts).
//
// `import.meta.glob` is resolved by Vite at build time and yields an empty map
// when the SDK has not been generated yet, so `tsc --noEmit` and `vite build`
// both succeed before *and* after `baml generate`. The module is narrowed to
// the CourtBridge contract surface instead of importing generated types.

import { BRIDGE_FUNCTIONS, type CourtBridge } from "./bamlBridgeTypes";
import { normalizeLiveView, normalizeReplay } from "./lib/contract";
import type {
  ActionKind,
  IntegritySummary,
  LiveView,
  MatchReplay,
  ReactionKind,
  Role,
} from "./types";

export type EngineStatus =
  | { state: "loading" }
  | { state: "ready" }
  | { state: "missing"; reason: string }
  | { state: "error"; reason: string };

const sdkModules = import.meta.glob("./baml_sdk/index.ts");

let bridge: CourtBridge | null = null;
let loading: Promise<EngineStatus> | null = null;

/** Strip SDK class prototypes so React state holds plain contract-shaped data. */
function plain<T>(value: unknown): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** SDK → contract: plain data with every omitted nullable field made explicit `null`. */
const toReplay = (value: unknown): MatchReplay => normalizeReplay(plain(value));
const toView = (value: unknown): LiveView => normalizeLiveView(plain(value));

function errorText(err: unknown): string {
  if (err instanceof Error) return `${err.name} ${err.message}`;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

/** A handle the engine no longer knows about (already freed / never existed). */
export function isInvalidHandle(err: unknown): boolean {
  return /InvalidHandle|invalid handle|unknown handle/i.test(errorText(err));
}

function missingFunctions(mod: Record<string, unknown>): string[] {
  return BRIDGE_FUNCTIONS.filter((name) => typeof mod[name] !== "function");
}

export function loadEngine(): Promise<EngineStatus> {
  loading ??= (async (): Promise<EngineStatus> => {
    const loader = Object.values(sdkModules)[0];
    if (!loader) {
      return {
        state: "missing",
        reason: "BAML SDK not generated yet. Run `baml generate` at the repo root, then reload.",
      };
    }
    try {
      const mod = (await loader()) as Record<string, unknown>;
      const absent = missingFunctions(mod);
      if (absent.length > 0) {
        return { state: "missing", reason: `SDK is missing: ${absent.join(", ")}` };
      }
      bridge = mod as unknown as CourtBridge;
      return { state: "ready" };
    } catch (err) {
      return { state: "error", reason: err instanceof Error ? err.message : String(err) };
    }
  })();
  return loading;
}

function requireBridge(): CourtBridge {
  if (!bridge) throw new Error("BAML engine not initialized; await loadEngine() first.");
  return bridge;
}

export function engineReady(): boolean {
  return bridge !== null;
}

/** Async: the match runs parallel spawn() reaction windows. */
export async function runDemoMatch(seed: number, title: string): Promise<MatchReplay> {
  return toReplay(await requireBridge().run_demo_match(seed, title));
}

export function verifyReplay(replay: MatchReplay): IntegritySummary {
  return plain<IntegritySummary>(requireBridge().verify_replay_json_sync(JSON.stringify(replay)));
}

/**
 * Human (Seat 0) vs three BAML bots. Reads are sync; anything that can run AI
 * decisions (spawn() windows) is async.
 *
 * Lifecycle guarantees:
 * - `open()` frees the fresh handle if the first `live_view` fails.
 * - Every async call is tracked; `dispose()` refuses new calls, waits for all
 *   in-flight calls on this handle to settle, and only then frees it.
 * - `freed` flips only after `live_free` succeeds (an `InvalidHandle` from an
 *   already-freed handle counts as freed).
 */
export class LiveSession {
  readonly handle: number;
  private freed = false;
  private closing = false;
  private readonly inFlight = new Set<Promise<unknown>>();

  private constructor(handle: number) {
    this.handle = handle;
  }

  /** Creates a session and reads its first view; never leaks the handle on failure. */
  static open(seed: number, humanName: string): { session: LiveSession; view: LiveView } {
    const session = new LiveSession(requireBridge().live_create_sync(seed, humanName));
    try {
      return { session, view: session.view() };
    } catch (err) {
      try {
        session.free();
      } catch {
        // Surface the original live_view failure, not the cleanup failure.
      }
      throw err;
    }
  }

  get closed(): boolean {
    return this.closing || this.freed;
  }

  view(): LiveView {
    if (this.closed) throw new Error(`live session #${this.handle} is closed`);
    return toView(requireBridge().live_view_sync(this.handle));
  }

  private run(call: (b: CourtBridge, handle: number) => Promise<unknown>): Promise<LiveView> {
    if (this.closed) return Promise.reject(new Error(`live session #${this.handle} is closed`));
    const p = (async () => toView(await call(requireBridge(), this.handle)))();
    this.inFlight.add(p);
    const settle = () => this.inFlight.delete(p);
    p.then(settle, settle);
    return p;
  }

  stepAi(): Promise<LiveView> {
    return this.run((b, h) => b.live_step_ai(h));
  }

  submitAction(kind: ActionKind, targetSeat: number | null, tableTalk: string): Promise<LiveView> {
    return this.run((b, h) => b.live_submit_action(h, kind, targetSeat, tableTalk));
  }

  submitReaction(kind: ReactionKind, blockRole: Role | null, tableTalk: string): Promise<LiveView> {
    return this.run((b, h) => b.live_submit_reaction(h, kind, blockRole, tableTalk));
  }

  /** `liveIndex` indexes Seat 0's *live* (unrevealed) cards. */
  submitLoseCard(liveIndex: number): Promise<LiveView> {
    return this.run((b, h) => b.live_submit_lose_card(h, liveIndex));
  }

  /** Indices into `prompt.exchangeOptions`. */
  submitExchange(keepIndices: number[]): Promise<LiveView> {
    return this.run((b, h) => b.live_submit_exchange(h, keepIndices.join(",")));
  }

  /** Stop accepting calls, let in-flight WASM calls settle, then free the handle. */
  async dispose(): Promise<void> {
    this.closing = true;
    while (this.inFlight.size > 0) await Promise.allSettled([...this.inFlight]);
    this.free();
  }

  /** Immediate free. Prefer `dispose()` whenever an async call may be in flight. */
  free(): void {
    if (this.freed) return;
    try {
      requireBridge().live_free_sync(this.handle);
    } catch (err) {
      if (!isInvalidHandle(err)) throw err;
    }
    this.freed = true;
  }
}
