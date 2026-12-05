// The docs/CONTRACT.md §4 surface the web app relies on. `baml generate` emits
// these into ./baml_sdk/index.ts; engine.ts loads that module dynamically and
// narrows it to this interface, so the app typechecks and builds both before
// and after the SDK is generated.
//
// Browser note: functions whose execution reaches the parallel `spawn()`
// reaction windows (run_demo_match, live_step_ai, live_submit_*) must be called
// through their *async* bindings in the web bridge — their `*_sync` twins block
// the single-threaded WASM main thread. Pure reads (live_create, live_view,
// verify_replay_json, live_free) are safe and fast as `*_sync`.

import type { ActionKind, IntegritySummary, LiveView, MatchReplay, ReactionKind, Role } from "./types";

export interface CourtBridgeSync {
  run_demo_match_sync(seed: number, title: string): MatchReplay;
  verify_replay_json_sync(replay_json: string): IntegritySummary;
  live_create_sync(seed: number, human_name: string): number;
  live_view_sync(handle: number): LiveView;
  live_step_ai_sync(handle: number): LiveView;
  live_submit_action_sync(handle: number, kind: ActionKind, target_seat: number | null, table_talk: string): LiveView;
  live_submit_reaction_sync(handle: number, kind: ReactionKind, block_role: Role | null, table_talk: string): LiveView;
  live_submit_lose_card_sync(handle: number, card_index: number): LiveView;
  live_submit_exchange_sync(handle: number, keep_indices_csv: string): LiveView;
  live_free_sync(handle: number): null | void;
}

export interface CourtBridgeAsync {
  run_demo_match(seed: number, title: string): Promise<MatchReplay>;
  live_step_ai(handle: number): Promise<LiveView>;
  live_submit_action(handle: number, kind: ActionKind, target_seat: number | null, table_talk: string): Promise<LiveView>;
  live_submit_reaction(handle: number, kind: ReactionKind, block_role: Role | null, table_talk: string): Promise<LiveView>;
  live_submit_lose_card(handle: number, card_index: number): Promise<LiveView>;
  live_submit_exchange(handle: number, keep_indices_csv: string): Promise<LiveView>;
}

export type CourtBridge = CourtBridgeSync & CourtBridgeAsync;

export const BRIDGE_FUNCTIONS: readonly (keyof CourtBridge)[] = [
  "run_demo_match_sync",
  "verify_replay_json_sync",
  "live_create_sync",
  "live_view_sync",
  "live_step_ai_sync",
  "live_submit_action_sync",
  "live_submit_reaction_sync",
  "live_submit_lose_card_sync",
  "live_submit_exchange_sync",
  "live_free_sync",
  "run_demo_match",
  "live_step_ai",
  "live_submit_action",
  "live_submit_reaction",
  "live_submit_lose_card",
  "live_submit_exchange",
];
