# Banking Checklist

Use this checklist before banking (committing/promoting to `main` or shipping a release) any engine or web stage.

## 1. Correctness & Rule Soundness
- [ ] `baml fmt --check`, `baml check`, and `baml test` all pass with zero warnings/errors.
- [ ] `baml codequality --functions` shows no god functions or runaway complexity.
- [ ] Coin conservation (`treasury + sum(coins) == 50`) and 15-card deck conservation (`3` per role) hold across every turn of every test and replay.
- [ ] `@trace.redact` and `SeatPerspective` prevent any live opponent hole card or private thought from leaking (`secretCardLeaks == 0`).
- [ ] Card-echo and legality validation reject hallucinated cards and illegal actions (`illegalMovesPassed == 0`).

## 2. Pair Review & Verification
- [ ] Driver posted design summary, line counts, and verification output on the lane board.
- [ ] Cross-model Navigator completed `## NAV` review and issued `PASS` (all `PASS WITH FIXES` items resolved and re-verified).
- [ ] `web` passes `npm run typecheck`, `npm run build`, and `npm test` (Node bridge verification).
- [ ] Live headless Chromium verification passes with zero console/page errors and visual inspection of screenshots.

## 3. Safety & Public-Release Hygiene
- [ ] `python3 scripts/hygiene_check.py --git-log` is clean (zero hardcoded home paths, emails, secrets, or scratch links).
- [ ] All GitHub Actions are pinned to commit SHAs with minimal `permissions: { contents: read }`.
- [ ] Conventional Commits used throughout.
