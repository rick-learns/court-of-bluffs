function audit_assert(ok: bool, message: string) -> null throws IllegalDecision {
    if (!ok) {
        throw IllegalDecision { message: message };
    }
    null
}

function audit_structure(seats: SeatPublic[]) -> bool {
    if (seats.length() != 4) {
        return false;
    }
    for (let id in seat_ids) {
        let seat = seats[id];
        if (
            seat.seatId != id
                || seat.cards.length() != 2
                || seat.alive != (live_slots(seat).length() > 0)
        ) {
            return false;
        }
    }
    true
}

function audit_coins(seats: SeatPublic[]) -> bool {
    if (
        !seats.every((seat) -> {
            seat.coins >= 0 && seat.coins <= 50 && (seat.alive || seat.coins == 0)
        })
    ) {
        return false;
    }
    seats.reduce((sum, seat) -> { sum + seat.coins }, 0) <= 50
}

function audit_deck(seats: SeatPublic[], remaining: int) -> bool {
    let roles = seats.flat_map((seat) -> { seat.cards.filter_map((card) -> { card.role }) });
    remaining == 7
        && roles.length() == 8
        && court_roles.every((role) -> { count_role(roles, role) <= 3 })
}

function audit_window(game: LiveSession, recorded: ReactionRecord[]) -> null
    throws IllegalDecision
{
    let expected = reaction_order(game);
    audit_assert(
        expected.length() == recorded.length(),
        "Reaction seats are incomplete.",
    );
    for (let i in baml.iter.Range.new(0, expected.length())) {
        let reaction = recorded[i];
        let seat = expected[i];
        audit_assert(
            reaction.seatId == seat,
            "Reactions must be in clockwise order.",
        );
        audit_assert(
            reaction.retries >= 0
                && reaction.retries <= 2
                && reaction.latencyMs >= 0.0
                && reaction.latencyMs.is_finite(),
            "Reaction metadata is inconsistent.",
        );
        if (reaction.timedOut) {
            audit_assert(
                reaction.kind == ReactionKind.Pass,
                "A timed-out reaction must fall back to Pass.",
            );
        }
        let choice = reaction_decision(
            reaction.kind,
            reaction.claimedBlockRole,
            reaction.tableTalk,
            reaction.privateThought,
            reaction.echoedCards,
        );
        apply_decision(
            game,
            seat,
            accepted_decision(decision_request(game, seat), choice),
        );
    }
    null
}

function audit_loss_index(game: LiveSession, turn: TurnRecord) -> int throws IllegalDecision {
    let loss = required(game.work.loss, "Loss missing");
    let reported = match (loss.reason) {
        LossReason.ActionChallenge => turn.actionChallenge,
        LossReason.BlockChallenge => turn.blockChallenge,
        LossReason.ActionEffect => null,
    };
    if (loss.reason != LossReason.ActionEffect) {
        audit_assert(reported != null, "Challenge outcome missing.");
    }
    let after = turn.seatsAfter[loss.loser].cards;
    let before = game.table.seats[loss.loser].cards;
    let live_index = 0;
    for (let slot in [0, 1]) {
        if (!before[slot].revealed) {
            if (
                after[slot].revealed
                    && before[slot].role == after[slot].role
                    && (
                        !(reported is ChallengeOutcome)
                            || reported.loserCardLost == before[slot].role
                    )
            ) {
                return live_index;
            }
            live_index += 1;
        }
    }
    throw IllegalDecision {
        message: "Reported lost influence was unavailable.",
    };
}

function audit_exchange_indices(game: LiveSession, turn: TurnRecord) -> int[]
    throws IllegalDecision
{
    let cards = exchange_options(game);
    let final = live_cards(turn.seatsAfter[game.work.actor]);
    let indices: int[] = [];
    let index = 0;
    for (let wanted in final) {
        while (index < cards.length() && cards[index] != wanted) {
            index += 1;
        }
        audit_assert(
            index < cards.length(),
            "The exchange contains a card outside the offered pool.",
        );
        indices.push(index);
        index += 1;
    }
    indices
}

function audit_card_choice(game: LiveSession, turn: TurnRecord) -> null throws IllegalDecision {
    let seat = next_decider(game);
    let request = decision_request(game, seat);
    let indices = if (game.phase == TurnPhase.AwaitLoseCard) {
        [audit_loss_index(game, turn)]
    } else {
        audit_exchange_indices(game, turn)
    };
    apply_decision(
        game,
        seat,
        accepted_decision(
            request,
            card_decision(indices, request.perspective.own.cards),
        ),
    )
}

function same_challenge(a: ChallengeOutcome?, b: ChallengeOutcome?) -> bool {
    if (a == null || b == null) {
        return a == null && b == null;
    }
    let left = required(a, "Challenge missing");
    let right = required(b, "Challenge missing");
    left.challengerSeat == right.challengerSeat
        && left.accusedSeat == right.accusedSeat
        && left.claimedRole == right.claimedRole
        && left.bluffCaught == right.bluffCaught
        && left.revealedCard == right.revealedCard
        && left.loserSeat == right.loserSeat
        && left.loserCardLost == right.loserCardLost
}

function same_seats(a: SeatPublic[], b: SeatPublic[]) -> bool {
    if (a.length() != b.length()) {
        return false;
    }
    for (let id in seat_ids) {
        let left = a[id];
        let right = b[id];
        if (
            left.seatId != right.seatId
                || left.name != right.name
                || left.modelLabel != right.modelLabel
                || left.agentKind != right.agentKind
                || left.coins != right.coins
                || left.alive != right.alive
                || left.cards.length() != right.cards.length()
        ) {
            return false;
        }
        for (let slot in [0, 1]) {
            if (
                left.cards[slot].role != right.cards[slot].role
                    || left.cards[slot].revealed != right.cards[slot].revealed
            ) {
                return false;
            }
        }
    }
    true
}

function audit_resolution(actual: TurnRecord, reported: TurnRecord) -> null throws IllegalDecision {
    audit_assert(
        actual.wasBluff == reported.wasBluff
            && actual.blockWasBluff == reported.blockWasBluff
            && actual.blockerSeat == reported.blockerSeat
            && actual.blockRole == reported.blockRole
            && actual.succeeded == reported.succeeded
            && actual.summary == reported.summary,
        "Reported action or block result doesn't follow the rules.",
    );
    audit_assert(
        same_challenge(actual.actionChallenge, reported.actionChallenge)
            && same_challenge(actual.blockChallenge, reported.blockChallenge),
        "Challenge outcome differs from the dealt cards.",
    );
    audit_assert(
        same_seats(actual.seatsAfter, reported.seatsAfter)
            && actual.deckRemaining == reported.deckRemaining,
        "The reported snapshot differs from the reconstructed turn.",
    );
    null
}

function audit_turn(game: LiveSession, turn: TurnRecord, legacy: LegacyEchoTotals) -> null
    throws IllegalDecision
{
    let reconstructed = required(
        game.work.integrity.decisionMetrics,
        "Current decision metrics missing",
    );
    let prior = game.turns.length();
    audit_assert(
        game.phase == TurnPhase.AwaitAction
            && turn.turn == prior + 1
            && turn.actorSeat == game.work.actor,
        "Turn number or active seat is wrong.",
    );
    audit_assert(
        audit_structure(turn.seatsAfter),
        "The snapshot must contain four ordered seats and two slots per seat.",
    );
    let request = decision_request(game, turn.actorSeat);
    apply_decision(
        game,
        turn.actorSeat,
        accepted_decision(request, AgentDecision {
            action: turn.action,
            reaction: null,
            cards: null,
        }),
    );
    let action_window = false;
    let block_window = false;
    while (game.turns.length() == prior) {
        match (game.phase) {
            TurnPhase.AwaitReactions => {
                action_window = true;
                audit_window(game, turn.reactions)
            },
            TurnPhase.AwaitBlockChallenge => {
                block_window = true;
                audit_window(game, turn.blockReactions)
            },
            TurnPhase.AwaitLoseCard => audit_card_choice(game, turn),
            TurnPhase.AwaitExchange => audit_card_choice(game, turn),
            _ => throw IllegalDecision {
                message: "The replay contains an unexpected phase.",
            },
        };
    }
    audit_assert(
        action_window || turn.reactions.length() == 0,
        "Unexpected action reactions.",
    );
    audit_assert(
        block_window || turn.blockReactions.length() == 0,
        "Unexpected block reactions.",
    );
    audit_resolution(game.turns[-1], turn);
    audit_turn_metrics(game, turn, reconstructed, legacy)
}

function audit_stats(game: LiveSession, replay: MatchReplay) -> bool {
    if (replay.stats.length() != 4) {
        return false;
    }
    for (let id in seat_ids) {
        let actual = game.stats[id];
        let reported = replay.stats[id];
        if (
            reported.seatId != id
                || reported.name != actual.name
                || reported.modelLabel != actual.modelLabel
                || reported.agentKind != actual.agentKind
                || reported.won != (id == game.winner)
                || reported.turnsSurvived != actual.turnsSurvived
                || reported.coupsLaunched != actual.coupsLaunched
                || reported.bluffsAttempted != actual.bluffsAttempted
                || reported.bluffsSucceeded != actual.bluffsSucceeded
                || reported.bluffsCaught != actual.bluffsCaught
                || reported.blocksMade != actual.blocksMade
                || reported.challengesMade != actual.challengesMade
                || reported.challengesWon != actual.challengesWon
                || !reported.cardEchoAccuracyPct.is_finite()
                || reported.cardEchoAccuracyPct < 0.0
                || reported.cardEchoAccuracyPct > 100.0
                || reported.avgLatencyMs < 0.0
                || !reported.avgLatencyMs.is_finite()
                || reported.illegalAttemptsBlocked < 0
        ) {
            return false;
        }
    }
    true
}

// A turn has at most ten decision points. Legacy replays counted a fallback as a fourth echo.
function bounded_integrity(check: IntegrityCheck) -> bool {
    check.cardEchoChecked >= 0
        && check.cardEchoChecked <= 40
        && check.cardEchoMatches >= 0
        && check.cardEchoMatches <= check.cardEchoChecked
        && check.illegalAttemptsBlocked >= 0
        && check.illegalAttemptsBlocked <= 30
        && check.retriesUsed >= 0
        && check.retriesUsed <= 20
        && check.parallelWindowMs >= 0.0
        && check.parallelWindowMs <= 1.0e16
}

/// baml:$trace=trace.empty_span
function verify_replay(replay: MatchReplay) -> IntegritySummary {
    let bounded = replay.turns.filter((turn) -> { bounded_integrity(turn.integrity) });
    let summary = summarize_turns(bounded);
    summary.totalTurns = replay.turns.length();
    summary.illegalMovesPassed = replay.turns.length() - bounded.length();
    let initial = replay.initialSeats;
    let good_initial = audit_structure(initial);
    summary.coinInvariantAllOk = audit_coins(initial);
    summary.deckInvariantAllOk = audit_deck(initial, 7);
    for (let turn in replay.turns) {
        summary.coinInvariantAllOk = summary.coinInvariantAllOk && audit_coins(turn.seatsAfter);
        summary.deckInvariantAllOk =
            summary.deckInvariantAllOk && audit_deck(turn.seatsAfter, turn.deckRemaining);
    }
    if (!good_initial) {
        summary.illegalMovesPassed += 1;
        return summary;
    }
    if (summary.illegalMovesPassed > 0) {
        return summary;
    }
    let game = new_session(replay.seed, replay.title, initial, [], null);
    let legacy = LegacyEchoTotals {
        checked: 0,
        matched: 0,
        blocked: 0,
    };
    if (!same_seats(game.initial, initial)) {
        summary.illegalMovesPassed = 1;
        summary.coinInvariantAllOk =
            summary.coinInvariantAllOk && initial.every((seat) -> { seat.coins == 2 });
        summary.deckInvariantAllOk = false;
        return summary;
    }
    for (let turn in replay.turns) {
        let legal = {
            audit_turn(game, turn, legacy);
            true
        } catch (_) {
            _ => false,
        };
        if (!legal) {
            summary.illegalMovesPassed += 1;
            return summary;
        }
        let actual = game.turns[-1].integrity;
        summary.coinInvariantAllOk = summary.coinInvariantAllOk && actual.coinInvariantOk;
        summary.deckInvariantAllOk = summary.deckInvariantAllOk && actual.deckInvariantOk;
        if (turn.integrity.redactionVerified && !actual.redactionVerified) {
            summary.secretCardLeaks += 1;
        }
    }
    if (
        game.winner != replay.winnerSeat
            || game.table.seats.at(replay.winnerSeat)?.name != replay.winnerName
            || !audit_stats(game, replay)
            || !audit_echo_stats(game, replay.stats, legacy)
            || !same_integrity(replay.integrity, summary)
    ) {
        summary.illegalMovesPassed += 1;
    }
    summary
}
