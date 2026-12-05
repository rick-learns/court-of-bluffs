// Regenerates the managed engine-authored demo replays in public/replays/ via
// the BAML Node SDK. Run after `baml generate` and the bench build
// (bench/node: `npm run verify`):
//   node scripts/export-replays.mjs           # regenerate + write
//   node scripts/export-replays.mjs --check   # regenerate + audit, write nothing
//
// Safety:
// - Every managed replay is generated AND audited with verify_replay_json (on
//   the exact bytes that would be written) before anything touches disk; one
//   failure aborts the whole export with the directory unchanged.
// - Only `demo-seed-*` replays are managed. Other replay files and manifest
//   entries (e.g. real-llm-*.json) are preserved as-is.
// - Deterministic output: if a regenerated replay differs from the file on
//   disk only in wall-clock timing fields, the existing file is kept.
// - Files are written via temp file + rename.
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { MANAGED_PREFIX, MANIFEST_FORMAT, assertManifest, auditPasses, withoutTimings } from "./replay-audit.mjs";

const SEEDS = [
  { seed: 42, title: "The Forty-Second Masquerade" },
  { seed: 1717, title: "Duel of the Velvet Masks" },
  { seed: 2026, title: "The Midnight Ballot" },
];
const checkOnly = process.argv.includes("--check");

const sdkUrl = new URL("../../bench/node/dist/index.js", import.meta.url);
if (!existsSync(sdkUrl)) {
  console.error("bench/node/dist is missing — run `baml generate` and `cd bench/node && npm run verify` first.");
  process.exit(1);
}
const sdk = await import(sdkUrl.href);
const dir = new URL("../public/replays/", import.meta.url);
const at = (file) => new URL(file, dir);

// ---- existing manifest (preserve non-managed entries)
let previous = { format: MANIFEST_FORMAT, replays: [] };
if (existsSync(at("manifest.json"))) {
  previous = JSON.parse(readFileSync(at("manifest.json"), "utf8"));
  assertManifest(previous);
}
const isManaged = (entry) => entry.id.startsWith(MANAGED_PREFIX);
const preserved = previous.replays.filter((e) => !isManaged(e));

// ---- phase 1: generate + audit everything in memory
const staged = [];
for (const { seed, title } of SEEDS) {
  const id = `${MANAGED_PREFIX}${seed}`;
  const file = `${id}.json`;
  const replay = { ...JSON.parse(JSON.stringify(sdk.run_demo_match_sync(seed, title))), id };
  let text = `${JSON.stringify(replay, null, 2)}\n`;

  // Keep the on-disk bytes when only timings changed (stable diffs).
  let unchanged = false;
  if (existsSync(at(file))) {
    const onDisk = readFileSync(at(file), "utf8");
    try {
      if (withoutTimings(JSON.parse(onDisk)) === withoutTimings(replay)) {
        text = onDisk;
        unchanged = true;
      }
    } catch {
      // Unparseable file on disk: replace it.
    }
  }

  const parsed = JSON.parse(text);
  const audit = sdk.verify_replay_json_sync(text);
  if (!auditPasses(audit, parsed)) {
    throw new Error(`${file} failed verify_replay_json — nothing written.\n${JSON.stringify(audit)}`);
  }
  if (preserved.some((e) => e.id === id || e.file === file)) {
    throw new Error(`${file} collides with a preserved manifest entry — nothing written.`);
  }
  staged.push({ file, text, unchanged, entry: { id, title: parsed.title, file, description: parsed.description, seed } });
  console.log(`${file}: ${parsed.turns.length} turns · winner ${parsed.winnerName} · audit PASS${unchanged ? " · unchanged" : ""}`);
}

const manifest = { format: MANIFEST_FORMAT, replays: [...staged.map((s) => s.entry), ...preserved] };
assertManifest(manifest);
const activeFiles = new Set(manifest.replays.map((e) => e.file));
const stale = previous.replays.filter((e) => isManaged(e) && !staged.some((s) => s.entry.id === e.id) && !activeFiles.has(e.file));

if (checkOnly) {
  const changed = staged.filter((s) => !s.unchanged).map((s) => s.file);
  console.log(`--check: ${staged.length} managed replays pass; would rewrite [${changed.join(", ")}]; preserve ${preserved.length}; drop ${stale.length}`);
  process.exit(0);
}

// ---- phase 2: everything passed — write atomically
const writeAtomic = (file, text) => {
  const tmp = at(`.${file}.tmp`);
  writeFileSync(tmp, text);
  renameSync(tmp, at(file));
};
for (const s of staged) if (!s.unchanged) writeAtomic(s.file, s.text);
writeAtomic("manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);
for (const e of stale) if (existsSync(at(e.file))) unlinkSync(at(e.file));

console.log(`manifest.json: ${staged.length} managed + ${preserved.length} preserved replays${stale.length ? ` · removed ${stale.length} stale` : ""}`);
