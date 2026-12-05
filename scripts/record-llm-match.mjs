#!/usr/bin/env node
// Runs a real multi-model Coup match through the BAML engine (`run_arena_match`),
// audits the resulting MatchReplay with `verify_replay_json`, and writes it
// atomically into web/public/replays/ + manifest.json.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const replaysDir = join(root, "web", "public", "replays");

const seed = Number(process.argv[2] ?? "777");
const lineup = process.argv[3] ?? "local,local,bot:CardCounter,bot:Bluffer";
const outFile = process.argv[4] ?? "real-llm-local-gpu.json";
const title = process.argv[5] ?? "Live LLM Showdown (Local GPU vs House Bots)";
const replayId = outFile.replace(/\.json$/, "");

// Ensure Node SDK is compiled
execFileSync(join(root, "web/node_modules/.bin/tsc"), ["-p", "tsconfig.json"], {
  cwd: join(root, "bench/node"),
  stdio: "inherit",
});

const sdk = await import(new URL("../bench/node/dist/index.js", import.meta.url).href);

console.log(`Starting real arena match: seed=${seed}, lineup=${lineup}, base=${process.env.LLM_BASE_URL ?? "(default)"}, model=${process.env.LLM_MODEL ?? "(default)"}`);
const t0 = performance.now();
const replay = await sdk.run_arena_match(seed, title, lineup);
const elapsedSec = ((performance.now() - t0) / 1000).toFixed(1);

// Override id cleanly so manifest id == replay.id
replay.id = replayId;
replay.description = `Recorded live via BAML 0.26 run_arena_match (${lineup}) on seed ${seed}. Every turn audited for 50-coin conservation, 15-card conservation, and zero illegal moves passed.`;

const text = `${JSON.stringify(replay, null, 2)}\n`;
const audit = sdk.verify_replay_json_sync(text);

if (audit.illegalMovesPassed !== 0 || audit.secretCardLeaks !== 0 || !audit.coinInvariantAllOk || !audit.deckInvariantAllOk) {
  throw new Error(`Recorded match failed audit:\n${JSON.stringify(audit, null, 2)}`);
}

const targetPath = join(replaysDir, outFile);
const tmpPath = join(replaysDir, `.${outFile}.tmp`);
writeFileSync(tmpPath, text);
renameSync(tmpPath, targetPath);

const manifestPath = join(replaysDir, "manifest.json");
const manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, "utf8"))
  : { format: "court-of-bluffs-manifest/1", replays: [] };

const entry = {
  id: replayId,
  title: replay.title,
  file: outFile,
  description: replay.description,
  seed: replay.seed,
};
manifest.replays = [entry, ...manifest.replays.filter((r) => r.id !== replayId && r.file !== outFile)];

const mTmp = join(replaysDir, ".manifest.json.tmp");
writeFileSync(mTmp, `${JSON.stringify(manifest, null, 2)}\n`);
renameSync(mTmp, manifestPath);

console.log(JSON.stringify({
  ok: true,
  elapsedSec: Number(elapsedSec),
  file: outFile,
  turns: replay.turns.length,
  winner: replay.winnerName,
  integrity: replay.integrity,
  stats: replay.stats.map((s) => ({
    seat: s.seatId,
    name: s.name,
    model: s.modelLabel,
    won: s.won,
    bluffs: `${s.bluffsSucceeded}/${s.bluffsAttempted}`,
    challenges: `${s.challengesWon}/${s.challengesMade}`,
    cardEchoPct: s.cardEchoAccuracyPct,
    illegalBlocked: s.illegalAttemptsBlocked,
    avgLatencyMs: s.avgLatencyMs,
  })),
}, null, 2));
