// `npm test` (after `baml generate`): runs the shared Node bridge verification,
// then audits every replay shipped in public/replays/ with verify_replay_json
// and smoke-checks the LiveView shape the browser client renders.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { REPLAY_FORMAT, assertManifest, auditPasses } from "./replay-audit.mjs";

const root = new URL("../../", import.meta.url);
const benchVerify = new URL("bench/node/verify.mjs", root);

// `--skip-bench` audits web assets against an already-built bench/node/dist.
if (!process.argv.includes("--skip-bench")) {
  assert.ok(existsSync(benchVerify), "bench/node/verify.mjs is missing");
  execFileSync(process.execPath, [fileURLToPath(benchVerify)], { stdio: "inherit" });
}

const sdk = await import(new URL("bench/node/dist/index.js", root).href);

const dir = new URL("web/public/replays/", root);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
assertManifest(manifest);
for (const entry of manifest.replays) {
  const path = new URL(entry.file, dir);
  assert.ok(existsSync(path), `${entry.file}: listed in manifest.json but missing`);
  const json = readFileSync(path, "utf8");
  const replay = JSON.parse(json);
  assert.equal(replay.format, REPLAY_FORMAT, `${entry.file}: wrong format`);
  assert.equal(replay.id, entry.id, `${entry.file}: id differs from manifest`);
  if (entry.seed !== undefined) assert.equal(replay.seed, entry.seed, `${entry.file}: seed differs from manifest`);
  const audit = sdk.verify_replay_json_sync(json);
  assert.ok(
    auditPasses(audit, replay),
    `${entry.file} no longer passes verify_replay_json (engine changed?). ` +
      `Re-run: node web/scripts/export-replays.mjs\n${JSON.stringify(audit)}`,
  );
}

// The app bundles one shipped replay as its offline fallback (src/data/fallbackReplay.ts).
const fallbackSrc = readFileSync(new URL("web/src/data/fallbackReplay.ts", root), "utf8");
const fallbackFile = /public\/replays\/([\w.-]+\.json)"/.exec(fallbackSrc)?.[1];
assert.ok(fallbackFile, "fallbackReplay.ts does not import a public/replays/*.json file");
assert.ok(
  manifest.replays.some((e) => e.file === fallbackFile),
  `offline fallback ${fallbackFile} is not a manifest-listed (verified) replay`,
);

// LiveView fields the browser control deck depends on.
const handle = sdk.live_create_sync(7, "Verifier");
try {
  const view = sdk.live_view_sync(handle);
  for (const key of ["handle", "turn", "phase", "winnerSeat", "seats", "deckRemaining", "prompt", "recentTurns", "integrity", "finalReplay"]) {
    assert.ok(key in view, `LiveView.${key} missing`);
  }
  for (const key of ["phase", "promptSeat", "message", "legalActions", "legalTargets", "legalReactions", "legalBlockRoles", "exchangeOptions", "exchangeKeepCount", "activeActorSeat", "pendingAction", "pendingBlockerSeat", "pendingBlockRole"]) {
    assert.ok(key in view.prompt, `PendingPrompt.${key} missing`);
  }
  assert.ok(view.seats.slice(1).every((s) => s.cards.every((c) => c.revealed || c.role === null)), "opponent cards leaked to Seat 0");
} finally {
  sdk.live_free_sync(handle);
}

console.log(`web: ${manifest.replays.length} shipped replays pass verify_replay_json; LiveView shape OK`);
