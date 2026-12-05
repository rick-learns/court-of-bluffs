# The Court of Bluffs

**A provable multi-agent Coup bluffing arena built in the [BAML language](https://boundaryml.com) (`0.26.0`), paired with an Art-Deco Masquerade replay theater and live browser table.**

Every rule, 15-card court deck, coin transfer, challenge, and card-echo check is owned by BAML. Opponents react **simultaneously** in BAML green threads (`spawn` + `baml.future.all_settled`), private hands are sealed with `@trace.redact` and `http_bodies = false`, and an independent replay auditor (`verify_replay_json`) proves **0 illegal moves passed**, **0 secret card leaks**, **50-coin conservation**, and **15-card conservation** on every single turn.

![Replay Theater in God View — live Qwen3.5-9B GPU match](docs/screenshot-replay-god.png)

![Replay Theater under Seat 1 @trace.redact Perspective](docs/screenshot-replay-redact.png)

![Play Live as Seat 0 against 3 BAML Bots in the Browser](docs/screenshot-play-live.png)

---

## Why Coup in BAML 0.26?

Most LLM game demos suffer from two failure modes: agents hallucinate their own hidden cards in logs, and illegal moves quietly slip through or crash the loop. **The Court of Bluffs** turns those exact failure modes into a verifiable engineering showcase of BAML 0.26's language primitives:

- **Parallel reaction windows (`spawn` + `baml.future.all_settled`):** Unlike sequential turn-taking games, every role claim or block in Coup opens a simultaneous reaction window across all surviving opponents, bounded by configurable timeouts (`LLM_DECISION_TIMEOUT_MS` clamped to `1–120 s`).
- **Zero-hallucination card-echo referee:** Every agent decision must echo its live cards (`echoedCards`) and pick a legal typed union action/reaction. Mismatches throw a typed `IllegalDecision`, feed the exact rule violation back on retry, and fall back safely if retries exhaust — **referee fallbacks never earn fake echo credit**, and `illegalMovesPassed` is `0` by construction.
- **Defense-in-depth secrecy (`@trace.redact` + `http_bodies = false`):** Live hole cards, the court deck, prompts, and private thoughts are annotated `@trace.redact`, `baml.toml` disables `[bridge]`/`[pack]` network-span body logging, and `SeatPerspective` masks opponents' live cards and private thoughts before data reaches any agent or UI component.
- **Pure-BAML custom `ai.Client` adapters ([`baml_src/cli_clients.baml`](baml_src/cli_clients.baml)):** BAML 0.26 ships `claude_code.ClaudeCodeClient` and `openai.GenericClient` natively; this repo adds reusable pure-BAML `CodexCliClient` and `AgyCliClient` (`implement ai.Client` via `baml.sys.run`, isolated `0700` temp workspaces, `inherit_env = false`, arg-array invocation with stdin prompts, rejected in WASM), so `run_arena_match` can pit Claude, Codex, Antigravity, local GPU (`openai-generic`), and deterministic bots at the same table.
- **Two modes in one static web app:**
  1. **Watch Replay** — includes a real live-recorded **Qwen3.5-9B** match plus 3 deterministic showcases, interactive **God View vs Seat 0–3 (`@trace.redact`)** toggle, per-turn `spawn()` latency waterfall, and one-click in-browser `verify_replay_json()`.
  2. **Play Live vs 3 BAML Bots** — sit at Seat 0 directly in the browser via `@boundaryml/baml-bridge-web` (zero server, zero API key).

### Live LLM Audit Snapshot (`real-llm-qwen9b-gpu.json`, seed 777)

Recorded against `qwen3.5-9b-q4_k_m` (Seats 0 & 1) vs `CardCounter` & `Bluffer` bots (Seats 2 & 3) via `run_arena_match`:

| Metric | Audited Result |
|---|---:|
| Turns / Decisions | `18` turns / `66` decisions |
| Real LLM illegal / hallucinated-card attempts caught & blocked | **`21`** (`4` on Seat 0, `17` on Seat 1) |
| Illegal moves passed into game state | **`0`** |
| Secret card leaks | **`0`** |
| Coin conservation (`Σ = 50`) & Deck conservation (`Σ = 15`) | **ALL OK** |
| Avg parallel `spawn()` reaction window | `3,227 ms` |

---

## Quick Start

Requires [BAML 0.26.0](https://boundaryml.com) (`curl -fsSL https://pkg.boundaryml.com/install.sh | sh -s -- --yes --version 0.26.0`) and Node 24+.

```sh
# 1. Fast offline BAML format, typecheck, 17 unit/invariant/tamper tests (< 3 s), and code quality
baml fmt --check
baml check
baml test
baml codequality --functions

# 2. Generate Web + Node SDKs, build the Art-Deco UI, and verify Node bridge + all shipped replays
baml generate
cd bench/node && npm ci
cd ../../web && npm ci
npm run typecheck
npm run build
npm test

# 3. Run the web app locally
npm run dev

# 4. Run safety & hygiene checks (paths, secrets, emails, scratch links)
cd ..
python3 scripts/hygiene_check.py --git-log
```

### Running a Live LLM Arena Match (Optional)

No API keys are committed or needed for CI or the web app. To record a new live match into `web/public/replays/`:

```sh
# Against any OpenAI-compatible local or cloud endpoint:
LLM_BASE_URL=http://127.0.0.1:18190/v1 \
LLM_MODEL=qwen3.5-9b-q4_k_m \
LLM_DECISION_TIMEOUT_MS=25000 \
  node scripts/record-llm-match.mjs 777 "local,local,bot:CardCounter,bot:Bluffer"

# Multi-vendor lineup example (native runtime only for CLI seats):
# "claude:haiku,codex:gpt-6.1-sol,agy:gemini-3-flash,local:qwen3.5-9b-q4_k_m"
```

---

## Repository Layout

```text
baml.toml                   BAML 0.26 manifest (http_bodies=false, web + node SDK generators)
baml_src/
  types.baml                Contract wire types, @trace.redact secrets, typed errors
  deck.baml                 15-card court deck & seeded Fisher-Yates shuffle
  perspective.baml          Strict per-seat redaction & card-counting view
  rules.baml                Airtight Coup legality, challenge, block, and exchange rules
  decisions.baml            Card-echo & legality wrapper with bounded retries & fallback metrics
  llm.baml                  Typed BAML LLM functions & 4-vendor seat router
  cli_clients.baml          Pure-BAML CodexCliClient & AgyCliClient (implement ai.Client)
  agents.baml               PlayerAgent interface, 4 strategic HeuristicAgents, LlmAgent, ScriptedAgent
  engine.baml               Turn loop with parallel spawn() reaction & block-challenge windows
  session.baml              Stateful Human-vs-Bots LiveSession & timeout controls
  stats.baml                Per-seat bluff, challenge, echo, and latency aggregation
  audit.baml / audit_metrics.baml  Independent seed re-simulation & tamper-detection auditor
  api.baml                  Exported SDK surface (docs/CONTRACT.md)
  tests.baml                17 fast offline tests (rules, 10-seed fuzz, 12 tamper cases, CLI adapters)
web/                        Vite + React 19 + TypeScript Art-Deco Masquerade UI (zero external CDNs)
bench/node/                 Node CFFI bridge smoke & golden verifier
docs/                       Wire contract (CONTRACT.md) and live Chromium screenshots
lanes/                      Driver/Navigator pair-programming lane boards & banking checklist
scripts/                    Hygiene gate, live LLM match recorder, and Chromium screenshot verifier
.github/workflows/ci.yml    Fast pinned-SHA CI pipeline (BAML + Web + Node + Hygiene)
```

## License

MIT — see [LICENSE](LICENSE).
