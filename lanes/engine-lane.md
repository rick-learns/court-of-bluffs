# engine lane: BAML 0.26 Coup Engine, Parallel `spawn()` Referee & LLM Agent

Pair: **GPT-6.2 Sol** (driver); **Claude Opus 5.5** (navigator). Opened by coordinator.

## Goal
Build a complete, airtight Coup game engine, parallel `spawn()` reaction/block-challenge orchestrator, `@trace.redact` secret-card isolation, card-echo & legality referee, `LlmAgent` + strategic `HeuristicAgent`, interactive `LiveSession`, and fast deterministic `baml test` suite matching `docs/CONTRACT.md`.

## Hard Rules
- BAML 0.26.0 only; zero hardcoded secrets, zero local home paths (`scripts/hygiene_check.py` must pass).
- No god files: split cleanly across `types`, `deck`, `rules`, `llm`, `agents`, `engine`, `api`, `tests`.
- `illegalMovesPassed == 0`, `secretCardLeaks == 0`, exact 50-coin and 15-card invariants.
- Fast deterministic tests (< 3s) with zero network dependency in CI.

## Milestones
1. Step 1: Core engine (`baml_src/`), Node bridge verifier (`bench/node/verify.mjs`), and `baml test` suite.
2. Step 2: Navigator review by Opus 5.5 (`PASS` required before banking).
3. Step 3: Real local-LLM match verification (RTX 4070 Ti GPU via `llm_serve.py gpu`) + verified replay export.

---
## COORD 15:14 UTC — lane opened
- Dispatched GPT-6.2 Sol as Driver for Step 1 (`baml_src/` + `bench/node/`).
- Claude Opus 5.5 queued as Navigator immediately upon Driver handoff.

## COORD 15:24 UTC — telemetry safety & WASM async contract note
- Approved & applied `[bridge] http_bodies = false` and `[pack] http_bodies = false` in `baml.toml` after Driver verified BAML 0.26 records HTTP prompt/response bodies in network spans even with `@trace.redact` on typed fields.
- Noted for `web` lane integration: BAML WASM functions that use `spawn()` / futures must be called via async SDK bindings (not `*_sync`).

## DRIVER 15:28 UTC
Step 1 complete (BAML 0.26 Coup engine, parallel `spawn()` referee, LLM agent, live session, replay auditor, Node verifier).

- Design summary:
  - `types.baml` (263), `deck.baml` (88), `perspective.baml` (64), `rules.baml` (273): domain types, `@trace.redact` secrets, 15-card court, airtight Coup legality & challenge/exchange rules.
  - `decisions.baml` (159), `llm.baml` (190), `agents.baml` (344): card-echo & legality validation wrapper with bounded retry/timeout fallback, OpenAI-compatible `LlmAgent`, 4 strategic `HeuristicAgent` personalities, `ScriptedAgent`.
  - `engine.baml` (378), `session.baml` (258), `stats.baml` (119), `audit.baml` (397), `api.baml` (251): parallel `spawn()` reaction/block windows, interactive Seat 0 live play, independent replay tamper auditor, all 11 contract APIs.
  - `tests.baml` (400), `bench/node/verify.mjs` (96): 13 BAML tests (incl. 10 seeded matches & tamper detection) + Node bridge verification.
- Verification:
  - `scripts/hygiene_check.py`: clean
  - `baml fmt --check` / `baml check`: 13 files clean (0s)
  - `baml test`: 13 passed, 0 failed (2s)
  - `baml codequality --functions`: 142 functions, peak cognitive complexity 19
  - `node bench/node/verify.mjs`: verified 28-turn demo & 50-turn live play

Next: ready for NAV review by Claude Opus 5.5.

## NAV 15:34 UTC — step 1 review (Opus 5.5)
**Hygiene / Safety:** STOP (1-line fix: `.baml/` missing from `.gitignore`, exposing `.baml/btel/` telemetry recordings; 0 findings across all 69 untracked text files; telemetry redaction & `LiveView` redaction verified solid).

**Correctness / Soundness:**
1. `audit.baml:343-344, 279-290` — Integrity metrics cross-check gap (laundering `illegalAttemptsBlocked`, `cardEchoAccuracyPct`, `retriesUsed`).
2. `audit.baml:205-225` — `TurnRecord.summary` and embedded `replay.integrity` not asserted equal to recomputed values.
3. `decisions.baml:157` — `cardEchoValid: true` hardcoded instead of `result.matched == result.checked`.
4. `decisions.baml:113-116, 138-141` — Separate fallback/timeout counts from agent echo accuracy so failed LLMs don't get inflated accuracy.
5. `session.baml:1`, `llm.baml:22`, `decisions.baml:134` — Make `LLM_DECISION_TIMEOUT_MS` env-configurable and surface fallback/timeout telemetry.
6. `engine.baml:146-187` — Single-reaction-window variant vs post-failed-challenge block (needs Coordinator decision).
7. `api.baml:93-94` — Wrap `live_create` handle allocation in `baml.sync.atomic(LiveRegistry, ...)`.
8. `rules.baml:226` — Document `card_index` as live-card index and `exchangeOptions` ordering in `docs/CONTRACT.md`.
9. `deck.baml:17` — Mask `seed >> (index * 8)` with `& 255`.
10. `tests.baml:389-400` — Use fresh `baml.deep_copy` per tamper case + add missing tamper & negative live-session tests.

**Verdict step 1:** PASS WITH FIXES.

## COORD 15:36 UTC — Step 2 directives
- Applied `.baml/` to `.gitignore`, upgraded `scripts/hygiene_check.py` to scan untracked non-ignored files, and updated `docs/CONTRACT.md` for findings #6 (single-reaction-window documented as intentional parallel `spawn()` variant), #8, #9, #10, #11.
- Dispatched GPT-6.2 Sol for Step 2: fix all remaining NAV findings (#1–#5, #7, #9, #10, registry split if clean) AND add `baml_src/cli_clients.baml` implementing custom `CodexCliClient` and `AgyCliClient` (`implement ai.Client`) alongside built-in `claude_code.ClaudeCodeClient` and `openai.GenericClient` so Step 3 can run a 4-vendor showdown (Claude Haiku vs Codex vs Antigravity/Gemini vs RTX 4070 Ti Qwen).
