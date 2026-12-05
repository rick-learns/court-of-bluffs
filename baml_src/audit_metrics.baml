class LegacyEchoTotals {
    checked: int,
    matched: int,
    blocked: int,
}

function same_float(a: float, b: float) -> bool {
    a.is_finite() && b.is_finite() && (a - b).abs() <= 1.0e-8
}

function same_integrity(a: IntegritySummary, b: IntegritySummary) -> bool {
    a.totalTurns == b.totalTurns
        && a.totalDecisions == b.totalDecisions
        && same_float(a.cardEchoAccuracyPct, b.cardEchoAccuracyPct)
        && a.illegalAttemptsBlocked == b.illegalAttemptsBlocked
        && a.illegalMovesPassed == b.illegalMovesPassed
        && a.secretCardLeaks == b.secretCardLeaks
        && a.coinInvariantAllOk == b.coinInvariantAllOk
        && a.deckInvariantAllOk == b.deckInvariantAllOk
        && same_float(a.avgReactionWindowMs, b.avgReactionWindowMs)
}

function valid_decision_metrics(
    item: DecisionMetrics,
    phase: TurnPhase,
    progress_seat: bool,
) -> bool {
    if (item.phase != phase) {
        return false;
    }
    if (item.attempts == 0) {
        return progress_seat
            && item.fallback
            && item.matches == 0
            && item.rejected == 0
            && item.retries == 0
            && item.timeouts == 0;
    }
    item.retries >= 0
        && item.retries <= 2
        && item.attempts == item.retries + 1
        && item.rejected
            == (if (item.fallback) {
                item.attempts
            } else {
                item.retries
            })
        && item.matches >= 0
        && (item.fallback || item.matches > 0)
        && item.matches <= item.attempts
        && item.timeouts >= 0
        && item.timeouts <= item.rejected
        && item.timeouts <= item.attempts - item.matches
}

function audit_reaction_metrics(
    reactions: ReactionRecord[],
    metrics: DecisionMetrics[],
    phase: TurnPhase,
) -> null throws IllegalDecision {
    for (let reaction in reactions) {
        let item = metrics.find((entry) -> {
            entry.seatId == reaction.seatId && entry.phase == phase
        }) ?? throw IllegalDecision {
            message: "Missing reaction metrics.",
        };
        audit_assert(
            reaction.retries == item.retries
                && reaction.timedOut == (item.fallback && item.timeouts > 0)
                && reaction.cardEchoValid == (item.attempts > 0 && item.matches == item.attempts)
                && (!item.fallback || reaction.kind == ReactionKind.Pass),
            "Reaction metadata differs from decision metrics.",
        );
    }
    null
}

function audit_reported_metrics(
    game: LiveSession,
    turn: TurnRecord,
    metrics: DecisionMetrics[],
    reconstructed: DecisionMetrics[],
) -> null throws IllegalDecision {
    let check = turn.integrity;
    audit_assert(
        metrics.length() == reconstructed.length(),
        "Decision metrics length differs from reconstructed decisions.",
    );
    for (let seat in seat_ids) {
        let actual = reconstructed.filter((item) -> { item.seatId == seat });
        let reported = metrics.filter((item) -> { item.seatId == seat });
        audit_assert(
            actual.length() == reported.length(),
            "Decision seat totals differ.",
        );
        let progress_seat =
            turn.turn > progress_turn_limit && game.table.seats[seat].agentKind == AgentKind.Llm;
        for (let i in baml.iter.Range.new(0, actual.length())) {
            let item = reported[i];
            audit_assert(
                valid_decision_metrics(item, actual[i].phase, progress_seat),
                "Invalid decision metrics.",
            );
            game.decisionCounts[seat] += item.attempts - 1;
            game.decisionMatches[seat] += item.matches - 1;
            game.stats[seat].illegalAttemptsBlocked += item.rejected;
        }
    }
    audit_assert(
        metrics.reduce((n, item) -> { n + item.attempts }, 0) == check.cardEchoChecked
            && metrics.reduce((n, item) -> { n + item.matches }, 0) == check.cardEchoMatches
            && metrics.reduce((n, item) -> { n + item.rejected }, 0) == check.illegalAttemptsBlocked
            && metrics.reduce((n, item) -> { n + item.retries }, 0) == check.retriesUsed,
        "Decision metrics disagree with turn totals.",
    );
    audit_reaction_metrics(turn.reactions, metrics, TurnPhase.AwaitReactions);
    audit_reaction_metrics(turn.blockReactions, metrics, TurnPhase.AwaitBlockChallenge)
}

function audit_turn_metrics(
    game: LiveSession,
    turn: TurnRecord,
    reconstructed: DecisionMetrics[],
    legacy: LegacyEchoTotals,
) -> null throws IllegalDecision {
    let check = turn.integrity;
    let actual = game.turns[-1].integrity;
    let reactions = turn.reactions.concat(turn.blockReactions);
    audit_assert(
        check.coinInvariantOk == actual.coinInvariantOk
            && check.deckInvariantOk == actual.deckInvariantOk
            && check.redactionVerified == actual.redactionVerified
            && reactions.reduce((n, reaction) -> { n + reaction.retries }, 0) <= check.retriesUsed
            && check.retriesUsed <= check.illegalAttemptsBlocked
            && check.retriesUsed <= reconstructed.length() * 2,
        "Turn verification counts or flags are inconsistent.",
    );
    let metrics = check.decisionMetrics;
    if (metrics is DecisionMetrics[]) {
        return audit_reported_metrics(game, turn, metrics, reconstructed);
    }

    // Older replays counted one correct echo for every applied decision, including fallbacks.
    let extra_checked = check.cardEchoChecked - reconstructed.length();
    let extra_matched = check.cardEchoMatches - reconstructed.length();
    audit_assert(
        extra_matched >= 0
            && extra_checked >= extra_matched
            && extra_checked <= check.illegalAttemptsBlocked
            && reactions.every((reaction) -> {
                reaction.cardEchoValid && (!reaction.timedOut || check.illegalAttemptsBlocked > 0)
            }),
        "Legacy echo totals are inconsistent.",
    );
    legacy.checked += extra_checked;
    legacy.matched += extra_matched;
    legacy.blocked += check.illegalAttemptsBlocked;
    null
}

// Legacy replays lack per-seat attempt counts. Bound their possible allocations by each seat's rejections.
function audit_echo_stats(game: LiveSession, stats: SeatStats[], legacy: LegacyEchoTotals) -> bool {
    let min_checks = 0;
    let max_checks = 0;
    let min_matches = 0.0;
    let max_matches = 0.0;
    let legacy_blocked = 0;
    for (let seat in seat_ids) {
        let reported = stats[seat];
        let blocked = reported.illegalAttemptsBlocked - game.stats[seat].illegalAttemptsBlocked;
        if (blocked < 0 || blocked > legacy.blocked) {
            return false;
        }
        legacy_blocked += blocked;
        let limit = if (blocked < legacy.checked) {
            blocked
        } else {
            legacy.checked
        };
        let counts: int[] = [];
        let matches: float[] = [];
        for (let extra in baml.iter.Range.new(0, limit + 1)) {
            let count = game.decisionCounts[seat] + extra;
            let matched = (reported.cardEchoAccuracyPct * count / 100.0).round();
            let added_matches = matched - game.decisionMatches[seat];
            let pct = if (count == 0) {
                100.0
            } else {
                100.0 * matched / count
            };
            let added_misses = 1.0 * extra - added_matches;
            if (
                added_matches >= 0.0
                    && added_matches <= 1.0 * legacy.matched
                    && added_misses >= 0.0
                    && added_misses <= 1.0 * (legacy.checked - legacy.matched)
                    && same_float(reported.cardEchoAccuracyPct, pct)
            ) {
                counts.push(extra);
                matches.push(added_matches);
            }
        }
        if (counts.length() == 0) {
            return false;
        }
        matches.sort_by_key((n) -> { n });
        min_checks += counts[0];
        max_checks += counts[-1];
        min_matches += matches[0];
        max_matches += matches[-1];
    }
    let legacy_matched = 1.0 * legacy.matched;
    legacy_blocked == legacy.blocked
        && legacy.checked >= min_checks
        && legacy.checked <= max_checks
        && legacy_matched >= min_matches
        && legacy_matched <= max_matches
}
