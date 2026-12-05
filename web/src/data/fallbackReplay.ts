// Offline fallback: the smallest engine-authored replay shipped in
// public/replays/, bundled verbatim. It is produced by scripts/export-replays.mjs
// and audited by verify_replay_json in scripts/verify.mjs like every other
// shipped replay — there is no hand-written match data in the app.
import raw from "../../public/replays/demo-seed-42.json";
import { parseReplay } from "../lib/contract";
import type { MatchReplay } from "../types";

export const FALLBACK_REPLAY_FILE = "demo-seed-42.json";

export const FALLBACK_REPLAY: MatchReplay = parseReplay(raw as unknown, FALLBACK_REPLAY_FILE);
