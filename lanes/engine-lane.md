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
