enum LossReason {
    ActionChallenge,
    BlockChallenge,
    ActionEffect,
}

class PendingLoss {
    loser: int,
    reason: LossReason,
    challenger: int?,
    accused: int?,
    role: Role?,
    proved: bool,
}

class TurnWork {
    actor: int,
    action: ActionChoice?,
    actionBluff: bool,
    reactions: ReactionRecord[],
    actionChallenge: ChallengeOutcome?,
    blocker: int?,
    blockRole: Role?,
    blockBluff: bool,
    blockReactions: ReactionRecord[],
    blockChallenge: ChallengeOutcome?,
    loss: PendingLoss?,
    drawn: Role[] @trace.redact,
    integrity: IntegrityCheck,
}

class LiveSession {
    seed: int,
    title: string,
    table: TableState,
    initial: SeatPublic[],
    turns: TurnRecord[],
    phase: TurnPhase,
    work: TurnWork,
    stats: SeatStats[],
    decisionCounts: int[],
    decisionMatches: int[],
    latencySums: float[],
    requestCounts: int[],
    agents: PlayerAgent[],
    human: int?,
    winner: int?,
    progressMode: bool,
}

function fresh_turn(actor: int) -> TurnWork {
    TurnWork {
        actor: actor,
        action: null,
        actionBluff: false,
        reactions: [],
        actionChallenge: null,
        blocker: null,
        blockRole: null,
        blockBluff: false,
        blockReactions: [],
        blockChallenge: null,
        loss: null,
        drawn: [],
        integrity: IntegrityCheck {
            cardEchoChecked: 0,
            cardEchoMatches: 0,
            illegalAttemptsBlocked: 0,
            retriesUsed: 0,
            redactionVerified: true,
            coinInvariantOk: true,
            deckInvariantOk: true,
            parallelWindowMs: 0.0,
            decisionMetrics: [],
        },
    }
}

function new_session(
    seed: int,
    title: string,
    profiles: SeatPublic[],
    agents: PlayerAgent[],
    human: int?,
) -> LiveSession {
    let table = new_table(seed, profiles);
    LiveSession {
        seed: seed,
        title: title,
        table: table,
        initial: seat_snapshot(table.seats, null),
        turns: [],
        phase: TurnPhase.AwaitAction,
        work: fresh_turn(0),
        stats: table.seats.map((seat) -> { empty_stats(seat) }),
        decisionCounts: [0, 0, 0, 0],
        decisionMatches: [0, 0, 0, 0],
        latencySums: [0.0, 0.0, 0.0, 0.0],
        requestCounts: [0, 0, 0, 0],
        agents: agents,
        human: human,
        winner: null,
        progressMode: false,
    }
}

function reaction_order(game: LiveSession) -> int[] {
    let turn = game.work;
    if (game.phase == TurnPhase.AwaitBlockChallenge) {
        return opponents_clockwise(game.table.seats, required(turn.blocker, "Blocker missing"));
    }
    let action = required(turn.action, "Action missing");
    if (action.kind == ActionKind.Income || action.kind == ActionKind.Coup) {
        return [];
    }
    opponents_clockwise(game.table.seats, turn.actor).filter((seat) -> {
        legal_reactions(action, seat, false).length() > 1
    })
}

function declare_action(game: LiveSession, action: ActionChoice) -> null {
    let turn = game.work;
    turn.action = action;
    let role = action.claimedRole;
    if (role is Role) {
        turn.actionBluff = !live_cards(game.table.seats[turn.actor]).includes(role);
    }
    for (let seat in game.table.seats) {
        if (seat.alive) {
            game.stats[seat.seatId].turnsSurvived += 1;
        }
    }
    if (turn.actionBluff) {
        game.stats[turn.actor].bluffsAttempted += 1;
    }
    if (action.kind == ActionKind.Coup) {
        game.stats[turn.actor].coupsLaunched += 1;
    }
    pay_declaration(game.table, turn.actor, action.kind);
    game.phase = TurnPhase.AwaitReactions;
    if (reaction_order(game).length() == 0) {
        apply_action(game);
    }
    null
}

function resolve_action_window(game: LiveSession) -> null {
    let turn = game.work;
    let challenge = turn.reactions.find((reaction) -> { reaction.kind == ReactionKind.Challenge });
    if (challenge is ReactionRecord) {
        let action = required(turn.action, "Action missing");
        start_challenge(
            game,
            challenge.seatId,
            turn.actor,
            required(action.claimedRole, "Claim missing"),
            LossReason.ActionChallenge,
        );
    } else {
        consider_block(game);
    }
    null
}

function consider_block(game: LiveSession) -> null {
    let turn = game.work;
    let block = turn.reactions.find((reaction) -> {
        reaction.kind == ReactionKind.Block && game.table.seats[reaction.seatId].alive
    });
    if (block is ReactionRecord) {
        let role = required(block.claimedBlockRole, "Block role missing");
        turn.blocker = block.seatId;
        turn.blockRole = role;
        turn.blockBluff = !live_cards(game.table.seats[block.seatId]).includes(role);
        let stats = game.stats[block.seatId];
        stats.blocksMade += 1;
        if (turn.blockBluff) {
            stats.bluffsAttempted += 1;
        }
        game.phase = TurnPhase.AwaitBlockChallenge;
        if (reaction_order(game).length() == 0) {
            finish_turn(game, false);
        }
    } else {
        apply_action(game);
    }
    null
}

function resolve_block_window(game: LiveSession) -> null {
    let turn = game.work;
    let challenge =
        turn.blockReactions.find((reaction) -> { reaction.kind == ReactionKind.Challenge });
    if (challenge is ReactionRecord) {
        start_challenge(
            game,
            challenge.seatId,
            required(turn.blocker, "Blocker missing"),
            required(turn.blockRole, "Block role missing"),
            LossReason.BlockChallenge,
        );
    } else {
        finish_turn(game, false);
    }
    null
}

function start_challenge(
    game: LiveSession,
    challenger: int,
    accused: int,
    role: Role,
    reason: LossReason,
) -> null {
    let proved = prove_influence(game.table, accused, role);
    let action = required(game.work.action, "Action missing");
    if (!proved && reason == LossReason.ActionChallenge && action.kind == ActionKind.Assassinate) {
        transfer_treasury(game.table, accused, 3);
    }
    let stats = game.stats[challenger];
    stats.challengesMade += 1;
    if (!proved) {
        stats.challengesWon += 1;
        game.stats[accused].bluffsCaught += 1;
    }
    game.work.loss = PendingLoss {
        loser: if (proved) { challenger } else { accused },
        reason: reason,
        challenger: challenger,
        accused: accused,
        role: role,
        proved: proved,
    };
    game.phase = TurnPhase.AwaitLoseCard;
    null
}

function challenge_outcome(loss: PendingLoss, card: Role) -> ChallengeOutcome {
    let role = required(loss.role, "Challenge role missing");
    ChallengeOutcome {
        challengerSeat: required(loss.challenger, "Challenger missing"),
        accusedSeat: required(loss.accused, "Accused seat missing"),
        claimedRole: role,
        bluffCaught: !loss.proved,
        revealedCard: if (loss.proved) { role } else { card },
        loserSeat: loss.loser,
        loserCardLost: card,
    }
}

function resolve_loss(game: LiveSession, index: int) -> null {
    let loss = required(game.work.loss, "Loss missing");
    let card = lose_influence(game.table, loss.loser, index);
    game.work.loss = null;
    match (loss.reason) {
        LossReason.ActionEffect => finish_turn(game, true),
        LossReason.ActionChallenge => {
            game.work.actionChallenge = challenge_outcome(loss, card);
            if (loss.proved) {
                consider_block(game);
            } else {
                finish_turn(game, false);
            }
        },
        LossReason.BlockChallenge => {
            game.work.blockChallenge = challenge_outcome(loss, card);
            if (loss.proved) {
                finish_turn(game, false);
            } else {
                apply_action(game);
            }
        },
    }
}

function apply_action(game: LiveSession) -> null {
    let actor = game.work.actor;
    let action = required(game.work.action, "Action missing");
    if (action.kind == ActionKind.Coup || action.kind == ActionKind.Assassinate) {
        let target = required(action.targetSeat, "Target missing");
        if (game.table.seats[target].alive) {
            game.work.loss = PendingLoss {
                loser: target,
                reason: LossReason.ActionEffect,
                challenger: null,
                accused: null,
                role: null,
                proved: false,
            };
            game.phase = TurnPhase.AwaitLoseCard;
            return null;
        }
    }
    if (action.kind == ActionKind.Exchange) {
        let deck = game.table.deck;
        game.work.drawn = [
            required(deck.pop(), "Court deck empty"),
            required(deck.pop(), "Court deck empty"),
        ];
        game.phase = TurnPhase.AwaitExchange;
        return null;
    }
    apply_coin_effect(game.table, actor, action);
    finish_turn(game, true)
}

function exchange_options(game: LiveSession) -> Role[] {
    live_cards(game.table.seats[game.work.actor]).concat(game.work.drawn)
}

function resolve_exchange(game: LiveSession, indices: int[]) -> null {
    exchange_cards(game.table, game.work.actor, exchange_options(game), indices);
    game.work.drawn = [];
    finish_turn(game, true)
}

function finish_turn(game: LiveSession, succeeded: bool) -> null {
    let work = game.work;
    let action = required(work.action, "Action missing");
    let actor = work.actor;
    let blocker = work.blocker;
    if (succeeded && work.actionBluff) {
        game.stats[actor].bluffsSucceeded += 1;
    }
    if (!succeeded && work.blockBluff && blocker is int) {
        game.stats[blocker].bluffsSucceeded += 1;
    }
    work.integrity.coinInvariantOk = coin_invariant(game.table);
    work.integrity.deckInvariantOk = deck_invariant(game.table, []);
    if (
        work.integrity.illegalAttemptsBlocked == 0
            && !required(
                work.integrity.decisionMetrics,
                "Current decision metrics missing",
            )
            .some((item) -> { item.fallback })
    ) {
        work.integrity.decisionMetrics = null;
    }
    game.turns.push(TurnRecord {
        turn: game.turns.length() + 1,
        actorSeat: actor,
        action: action,
        wasBluff: work.actionBluff,
        reactions: work.reactions,
        actionChallenge: work.actionChallenge,
        blockerSeat: blocker,
        blockRole: work.blockRole,
        blockWasBluff: work.blockBluff,
        blockReactions: work.blockReactions,
        blockChallenge: work.blockChallenge,
        succeeded: succeeded,
        summary: turn_summary(game, action, succeeded),
        integrity: work.integrity,
        seatsAfter: seat_snapshot(game.table.seats, null),
        deckRemaining: game.table.deck.length(),
    });
    let alive = opponents_clockwise(game.table.seats, actor);
    let count = alive.length() + if (game.table.seats[actor].alive) {
        1
    } else {
        0
    };
    if (count == 1) {
        game.winner = alive.at(0) ?? actor;
        game.phase = TurnPhase.Finished;
    } else {
        game.work = fresh_turn(alive[0]);
        game.phase = TurnPhase.AwaitAction;
    }
    null
}

function turn_summary(game: LiveSession, action: ActionChoice, succeeded: bool) -> string {
    let verb = if (succeeded) { "resolved" } else { "failed" };
    let target = action.targetSeat;
    let against = if (target is int) {
        ` against ${game.table.seats[target].name}`
    } else {
        ""
    };
    let blocker = game.work.blocker;
    let block_note = if (blocker is int) {
        ` ${game.table.seats[blocker].name} declared a block.`
    } else {
        ""
    };
    `${game.table.seats[game.work.actor].name}'s ${action.kind}${against} ${verb}.${block_note}`
}
