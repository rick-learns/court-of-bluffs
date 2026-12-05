import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(new URL(".", import.meta.url));
const require = createRequire(import.meta.url);
execFileSync(process.execPath, [require.resolve("typescript/bin/tsc"), "-p", directory], {
  cwd: directory,
  stdio: "inherit",
});

const sdk = await import("./dist/index.js");
const replay = sdk.run_demo_match_sync(42, "Demo");
const audit = sdk.verify_replay_json_sync(JSON.stringify(replay));
assert.equal(replay.format, "court-of-bluffs/1");
assert.equal(replay.title, "Demo");
assert.ok(replay.winnerSeat >= 0 && replay.winnerSeat <= 3);
assert.equal(audit.totalTurns, replay.turns.length);
assertIntegrity(audit);

function assertTamperDetected(mutator) {
  const tampered = structuredClone(replay);
  mutator(tampered);
  assert.equal(sdk.verify_replay_json_sync(JSON.stringify(tampered)).illegalMovesPassed, 1);
}

assertTamperDetected(({ turns }) => { turns[0].succeeded = !turns[0].succeeded; });
assertTamperDetected(({ turns }) => { turns[0].summary = "An invented outcome."; });
assertTamperDetected((copy) => { copy.winnerName = "The wrong winner"; });
assertTamperDetected(({ integrity }) => { integrity.totalDecisions++; });
assertTamperDetected(({ integrity, turns }) => {
  integrity.illegalAttemptsBlocked++;
  turns[0].integrity.illegalAttemptsBlocked++;
});
assertTamperDetected(({ stats }) => { stats[0].cardEchoAccuracyPct = 99; });
assertTamperDetected(({ turns }) => {
  turns.find((turn) => turn.reactions.length).reactions[0].retries++;
});
assertTamperDetected(({ turns }) => { turns.pop(); });

const arena = sdk.run_arena_match_sync(
  42,
  "Bot arena",
  "bot:CardCounter,bot:Bluffer,bot:Skeptic,bot:Opportunist",
);
assert.deepEqual(arena.initialSeats, replay.initialSeats);
assert.equal(arena.winnerSeat, replay.winnerSeat);
assertIntegrity(sdk.verify_replay_json_sync(JSON.stringify(arena)));
assert.throws(() => sdk.run_arena_match_sync(42, "Invalid arena", "bot:CardCounter,local"));

function assertIntegrity(check) {
  assert.equal(check.illegalMovesPassed, 0);
  assert.equal(check.secretCardLeaks, 0);
  assert.equal(check.coinInvariantAllOk, true);
  assert.equal(check.deckInvariantAllOk, true);
  assert.equal(check.cardEchoAccuracyPct, 100);
}

function maskIsIntact(view) {
  assert.equal(view.finalReplay, null);
  if (view.prompt.promptSeat !== 0) assert.deepEqual(view.prompt.exchangeOptions, []);
  if (view.prompt.pendingAction && view.prompt.activeActorSeat !== 0) {
    assert.equal(view.prompt.pendingAction.privateThought, "");
    assert.deepEqual(view.prompt.pendingAction.echoedCards, []);
  }
  for (const seat of view.seats.slice(1)) {
    assert.ok(seat.cards.every((card) => card.revealed || card.role === null));
  }
  for (const turn of view.recentTurns) {
    for (const seat of turn.seatsAfter.slice(1)) {
      assert.ok(seat.cards.every((card) => card.revealed || card.role === null));
    }
    if (turn.actorSeat !== 0) {
      assert.equal(turn.action.privateThought, "");
      assert.deepEqual(turn.action.echoedCards, []);
    }
    for (const reaction of [...turn.reactions, ...turn.blockReactions]) {
      if (reaction.seatId !== 0) {
        assert.equal(reaction.privateThought, "");
        assert.deepEqual(reaction.echoedCards, []);
      }
    }
  }
}

function humanDecision(handle, view) {
  const { prompt } = view;
  switch (view.phase) {
    case "AwaitAction":
      if (view.turn === 1) return sdk.live_submit_action_sync(handle, "Exchange", null, "A fresh alliance.");
      if (prompt.legalActions.includes("Coup")) {
        return sdk.live_submit_action_sync(handle, "Coup", prompt.legalTargets[0], "The court agrees.");
      }
      return sdk.live_submit_action_sync(handle, "Income", null, "My due.");
    case "AwaitReactions":
    case "AwaitBlockChallenge":
      return sdk.live_submit_reaction_sync(handle, "Pass", null, "");
    case "AwaitLoseCard":
      return sdk.live_submit_lose_card_sync(handle, 0);
    case "AwaitExchange":
      return sdk.live_submit_exchange_sync(handle, prompt.exchangeKeepCount === 2 ? "0,2" : "1");
    default:
      throw new Error(`Unexpected phase: ${view.phase}`);
  }
}

const handle = sdk.live_create_sync(42, "Player");
let view;
let checkedLoss = false;
let checkedExchange = false;
try {
  view = sdk.live_view_sync(handle);
  assert.equal(view.seats[0].name, "Player");
  assert.throws(() => sdk.live_submit_action_sync(handle, "Coup", 1, "Too soon."));
  assert.throws(() => sdk.live_submit_reaction_sync(handle, "Pass", null, ""));
  assert.throws(() => sdk.live_submit_lose_card_sync(handle, 0));
  assert.throws(() => sdk.live_submit_exchange_sync(handle, "0,1"));
  assert.deepEqual(sdk.live_view_sync(handle), view);
  for (let steps = 0; steps < 200 && view.phase !== "Finished"; steps++) {
    maskIsIntact(view);
    if (view.prompt.promptSeat === 0 && view.phase === "AwaitLoseCard" && !checkedLoss) {
      for (const index of [-1, 2]) assert.throws(() => sdk.live_submit_lose_card_sync(handle, index));
      assert.deepEqual(sdk.live_view_sync(handle), view);
      checkedLoss = true;
    }
    if (view.prompt.promptSeat === 0 && view.phase === "AwaitExchange" && !checkedExchange) {
      for (const indices of ["0,0", ""]) assert.throws(() => sdk.live_submit_exchange_sync(handle, indices));
      assert.deepEqual(sdk.live_view_sync(handle), view);
      checkedExchange = true;
    }
    view = view.prompt.promptSeat === 0 ? humanDecision(handle, view) : sdk.live_step_ai_sync(handle);
  }
  assert.equal(view.phase, "Finished");
  assert.ok(checkedLoss);
  assert.ok(checkedExchange);
  assert.ok(view.finalReplay);
  assertIntegrity(sdk.verify_replay_json_sync(JSON.stringify(view.finalReplay)));
} finally {
  sdk.live_free_sync(handle);
}
assert.throws(() => sdk.live_view_sync(handle));
assert.throws(() => sdk.live_free_sync(handle));
console.log(`Node bridge verified demo and bot arena (${replay.turns.length} turns each), replay tampering, and live play (${view.turn} turns).`);
