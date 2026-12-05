// Shared helpers for export-replays.mjs and verify.mjs.
import assert from "node:assert/strict";

export const MANIFEST_FORMAT = "court-of-bluffs/manifest-1";
export const REPLAY_FORMAT = "court-of-bluffs/1";
/** Replays owned by export-replays.mjs; anything else in public/replays is preserved. */
export const MANAGED_PREFIX = "demo-seed-";
export const SAFE_FILE = /^[\w.-]+\.json$/;

/** True when verify_replay_json's audit is clean for this replay. */
export function auditPasses(audit, replay) {
  return (
    audit.illegalMovesPassed === 0 &&
    audit.secretCardLeaks === 0 &&
    audit.coinInvariantAllOk === true &&
    audit.deckInvariantAllOk === true &&
    audit.totalTurns === replay.turns.length
  );
}

const TIMING_KEYS = new Set(["latencyMs", "parallelWindowMs", "avgLatencyMs", "avgReactionWindowMs"]);

/** JSON with wall-clock timing fields zeroed: equal ⇒ same match, only timings differ. */
export function withoutTimings(value) {
  return JSON.stringify(value, (key, v) => (TIMING_KEYS.has(key) ? 0 : v));
}

/** Throws (assert) unless `manifest` is a well-formed replay manifest. */
export function assertManifest(manifest) {
  assert.ok(manifest && typeof manifest === "object" && !Array.isArray(manifest), "manifest.json is not an object");
  assert.equal(manifest.format, MANIFEST_FORMAT, "manifest.json: wrong format");
  assert.ok(Array.isArray(manifest.replays) && manifest.replays.length > 0, "manifest.json lists no replays");
  const ids = new Set();
  const files = new Set();
  manifest.replays.forEach((e, i) => {
    const at = `manifest.replays[${i}]`;
    assert.ok(e && typeof e === "object", `${at} is not an object`);
    assert.ok(typeof e.id === "string" && e.id.length > 0, `${at}.id`);
    assert.ok(typeof e.title === "string" && e.title.length > 0, `${at}.title`);
    assert.ok(typeof e.file === "string" && SAFE_FILE.test(e.file), `${at}.file must be a bare *.json name`);
    assert.ok(e.description === undefined || typeof e.description === "string", `${at}.description`);
    assert.ok(e.seed === undefined || Number.isInteger(e.seed), `${at}.seed`);
    assert.ok(!ids.has(e.id), `${at}: duplicate id ${e.id}`);
    assert.ok(!files.has(e.file), `${at}: duplicate file ${e.file}`);
    ids.add(e.id);
    files.add(e.file);
  });
}
