# Lane Post Formats

All timestamps are UTC (`date -u +%H:%M`). Posts are append-only so pair-programming history stays auditable.

## Driver Post

```markdown
## DRIVER HH:MM UTC
Step <N> complete (<short module name>).

- Design summary:
  - `<file>` (<N> lines): <what it owns and key invariants>
- Verification:
  - `hygiene_check.py`: clean
  - formatter / typechecker / tests: <counts and timings>
- Line counts: `<file1>` <N1>, `<file2>` <N2>, ...

Next: ready for NAV review.
```

## Navigator Post

```markdown
## NAV HH:MM UTC — step <N> review
**Hygiene / Safety:** CLEAN | STOP (evidence: commands run and findings).

**Correctness / Soundness:**
1. `<path>:<line>` — <concrete issue, why it matters, minimal fix>.

**Quality:**
- <modularity, no god files, typing, test granularity, design craft>.

**Verdict step <N>:** PASS | PASS WITH FIXES | STOP.
<Clear go/no-go guidance for the next step.>
```

## Coordinator Post

```markdown
## COORD HH:MM UTC — <decision title>
- Accepted / rejected items and priority order.
- Cross-lane contract or infrastructure actions taken.
```
