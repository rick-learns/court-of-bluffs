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
