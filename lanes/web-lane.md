# web lane: Art-Deco Masquerade Table UI (Replay Theater + Play Live vs BAML)

Pair: **Claude Opus 5.5** (driver); **GPT-6.2 Sol** (navigator). Opened by coordinator.

## Goal
Build a distinctive Art-Deco Venetian Masquerade Tarot × Vintage Casino Broadcast web app (`web/`) supporting both Watch Replay (with God View vs Seat 0–3 `@trace.redact` perspective toggle, parallel `spawn()` reaction badges, and BAML Integrity/Trace Drawer) and Play Live at Seat 0 against 3 BAML bots via `@boundaryml/baml-bridge-web`.

## Hard Rules
- Zero external CDN dependencies (offline-clean SVG tarot cards & typography), zero secrets, zero local home paths.
- No god files: modular React components and focused stylesheets.
- Strict TypeScript (`npm run typecheck`) and production build (`npm run build`) clean.

## Milestones
1. Step 1: Art-Deco UI, SVG tarot role cards, Replay Theater, Play Live controls, and `engine.ts` bridge.
2. Step 2: Navigator review by GPT-6.2 Sol (`PASS` required before banking) + wire generated `baml_sdk`.
3. Step 3: Headless Chromium E2E + visual screenshot verification of both Replay and Play Live modes.

---
## COORD 15:14 UTC — lane opened
- Dispatched Claude Opus 5.5 as Driver for Step 1 (`web/`).
- GPT-6.2 Sol queued as Navigator immediately upon Driver handoff.

## DRIVER 15:35 UTC
Step 1 complete (Art-Deco Masquerade table UI, custom SVG tarot crests, Replay Theater + Play Live vs 3 BAML Bots, async WASM bridge, 3 verified shipped replays).

- Design summary:
  - `web/src/types.ts`, `bamlBridgeTypes.ts`, `engine.ts`: contract types & lazy async/sync BAML WASM bridge (`import.meta.glob`).
  - `web/src/components/` (13 focused components incl. `RoleCard.tsx`, `RoleCrests.tsx`, `TableArena.tsx`, `SeatPod.tsx`, `HumanControls.tsx`, `ReplayBar.tsx`, `TraceDrawer.tsx`, `ScoreboardModal.tsx`), `web/src/views/`, `web/src/hooks/`, `web/src/lib/`, `web/src/styles/` (12 CSS files).
  - `web/public/replays/`: 3 verified engine replays (seeds 42, 1717, 2026) + offline scripted fallback.
  - `web/scripts/verify.mjs`, `export-replays.mjs`: verifies Node bridge, all 3 shipped replays via `verify_replay_json`, and `LiveView` shape.
- Verification:
  - `scripts/hygiene_check.py`: clean
  - `npm run typecheck` / `npm run build`: 0 errors (646ms, app JS 286.6 kB / 88.6 kB gzip)
  - `npm test`: Node bridge verified + 3 shipped replays verified + LiveView shape OK
  - Headless Chromium (1440x900, 1600x960): Replay Theater, God View/Seat redaction, Deal fresh match, and full Play Live match passed with 0 console errors.

Next: ready for NAV review by GPT-6.2 Sol.

## NAV 15:39 UTC — step 1 review (GPT-6.2 Sol)
**Hygiene / Safety:** STOP (0 hardcoded paths, 0 secrets, 0 CDN URLs, 0 unsafe HTML sinks; replay redaction boundary, live handle cleanup, and destructive fixture exporter require fixes before banking).

**Correctness / Soundness:**
1. `scene.ts:143`, `useReplayPlayer.ts:12`, `App.tsx:27` — Switching to a shorter replay crashes (`TypeError` dereferencing stale frame index before effect resets); guard async selection race too.
2. `scene.ts:140`, `ReplayTheater.tsx:61`, `Scoreboard.tsx:55` — Project/redact `turn`, `lines`, and `TraceDrawer` inputs at the data boundary; gate full-match opponent bluff totals in `Scoreboard` by perspective.
3. `useLiveGame.ts:19,39,62`, `engine.ts:118` — Fix resign/reset/unmount race against 650ms AI step timer; guard stale errors/`finally`, free handle only after in-flight call settles, free on initial `live_view` error.
4. `engine.ts:29,96` — Normalize BAML TS optional `undefined` fields to `null` at the bridge boundary.
5. `export-replays.mjs:21`, `verify.mjs:20,43` — Generate & audit all managed replays before replacing files (preserve non-generated replays like real LLM matches); validate manifest & wrap verifier `live_free` in `finally`.
6. `replayBuilder.ts:362`, `TraceDrawer.tsx:96`, `useReplayLibrary.ts:15`, `main.tsx:6` — Eliminate audited-claim drift in fallback (replace 436-line hand-rolled builder with a clean verified fallback fixture or honest unverified state), validate replay shape, add error boundary.
7. `HumanDeck.tsx:49,77,90`, `layout.css:15`, `table.css:5`, `base.css:26`, `ReplayTheater.tsx:28`, `Scoreboard.tsx:16` — Mandatory Coup explanation + "Core actions" label, responsive scroll safety on narrow viewports, don't hijack Space on buttons, modal focus management.

**Verdict step 1:** STOP.

## COORD 15:40 UTC — Step 2 directives
- Accepted all 7 NAV findings verbatim.
- Dispatched Claude Opus 5.5 (Web Driver Step 2) to fix all 7 findings cleanly in `web/` (note: Sol 6.2 is concurrently making `live_free` idempotent & finishing Engine Step 2 in `baml_src/`).
