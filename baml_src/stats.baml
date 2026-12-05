function empty_stats(seat: SeatPublic) -> SeatStats {
    SeatStats {
        seatId: seat.seatId,
        name: seat.name,
        modelLabel: seat.modelLabel,
        agentKind: seat.agentKind,
        won: false,
        turnsSurvived: 0,
        bluffsAttempted: 0,
        bluffsSucceeded: 0,
        bluffsCaught: 0,
        challengesMade: 0,
        challengesWon: 0,
        blocksMade: 0,
        coupsLaunched: 0,
        cardEchoAccuracyPct: 100.0,
        illegalAttemptsBlocked: 0,
        avgLatencyMs: 0.0,
    }
}

function percentage(matches: int, count: int) -> float {
    if (count == 0) {
        return 100.0;
    }
    100.0 * matches / count
}

function mean(sum: float, count: int) -> float {
    if (count == 0) {
        return 0.0;
    }
    sum / count
}

function elapsed_ms(start: baml.time.Instant) -> float {
    let micros = start.elapsed().to_microseconds().to_int() catch (_) {
        _ => 0,
    };
    if (micros <= 0) {
        return 0.0;
    }
    micros / 1000.0
}

function measure_decision(game: LiveSession, seat: int, result: DecisionResult) -> null {
    let integrity = game.work.integrity;
    integrity.cardEchoChecked += result.checked;
    integrity.cardEchoMatches += result.matched;
    integrity.illegalAttemptsBlocked += result.rejected;
    integrity.retriesUsed += result.retries;
    required(
        integrity.decisionMetrics,
        "Current decision metrics missing",
    )
    .push(DecisionMetrics {
        seatId: seat,
        phase: game.phase,
        attempts: result.checked,
        matches: result.matched,
        rejected: result.rejected,
        retries: result.retries,
        timeouts: result.timeouts,
        fallback: result.fallback,
    });
    game.decisionCounts[seat] += result.checked;
    game.decisionMatches[seat] += result.matched;
    game.latencySums[seat] += result.latencyMs;
    game.requestCounts[seat] += 1;
    game.stats[seat].illegalAttemptsBlocked += result.rejected;
    null
}

function summarize_turns(turns: TurnRecord[]) -> IntegritySummary {
    let summary = IntegritySummary {
        totalTurns: turns.length(),
        totalDecisions: 0,
        cardEchoAccuracyPct: 100.0,
        illegalAttemptsBlocked: 0,
        illegalMovesPassed: 0,
        secretCardLeaks: 0,
        coinInvariantAllOk: true,
        deckInvariantAllOk: true,
        avgReactionWindowMs: 0.0,
    };
    let matched = 0;
    let windows = 0;
    for (let turn in turns) {
        let check = turn.integrity;
        summary.totalDecisions += check.cardEchoChecked;
        matched += check.cardEchoMatches;
        summary.illegalAttemptsBlocked += check.illegalAttemptsBlocked;
        summary.coinInvariantAllOk = summary.coinInvariantAllOk && check.coinInvariantOk;
        summary.deckInvariantAllOk = summary.deckInvariantAllOk && check.deckInvariantOk;
        if (!check.redactionVerified) {
            summary.secretCardLeaks += 1;
        }
        summary.avgReactionWindowMs += check.parallelWindowMs;
        if (turn.reactions.length() > 0) {
            windows += 1;
        }
        if (turn.blockReactions.length() > 0) {
            windows += 1;
        }
    }
    summary.cardEchoAccuracyPct = percentage(matched, summary.totalDecisions);
    summary.avgReactionWindowMs = mean(summary.avgReactionWindowMs, windows);
    summary
}

function export_replay(game: LiveSession) -> MatchReplay {
    let winner = required(game.winner, "Match is still in progress");
    let stats = baml.deep_copy(game.stats);
    for (let seat in seat_ids) {
        stats[seat].won = seat == winner;
        stats[seat].cardEchoAccuracyPct =
            percentage(game.decisionMatches[seat], game.decisionCounts[seat]);
        stats[seat].avgLatencyMs = mean(game.latencySums[seat], game.requestCounts[seat]);
    }
    MatchReplay {
        format: "court-of-bluffs/1",
        id: `court-${game.seed}`,
        title: game.title,
        description: "Four seats trade favors, accusations, and influence at the Court of Bluffs.",
        seed: game.seed,
        winnerSeat: winner,
        winnerName: game.table.seats[winner].name,
        initialSeats: game.initial,
        turns: game.turns,
        stats: stats,
        integrity: summarize_turns(game.turns),
    }
}
