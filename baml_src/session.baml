const bot_decision_ms: int = 4000;
const default_llm_decision_ms: int = 15000;
const progress_turn_limit: int = 100;

const min_llm_decision_ms: int = 1000;
const max_llm_decision_ms: int = 120000;

function llm_decision_ms() -> int {
    let value = int.parse(baml.env.get("LLM_DECISION_TIMEOUT_MS") ?? "") catch (_) {
        _ => default_llm_decision_ms,
    };
    if (value <= 0) {
        default_llm_decision_ms
    } else if (value < min_llm_decision_ms) {
        min_llm_decision_ms
    } else if (value > max_llm_decision_ms) {
        max_llm_decision_ms
    } else {
        value
    }
}

function llm_timeout_retries() -> int {
    let value = int.parse(baml.env.get("LLM_DECISION_TIMEOUT_RETRIES") ?? "") catch (_) {
        _ => 0,
    };
    if (value < 0) {
        0
    } else if (value > 2) {
        2
    } else {
        value
    }
}

function invoke_agent(
    agent: PlayerAgent,
    input: DecisionRequest,
    attempt: int,
    feedback: string,
    limit: baml.time.Duration,
) -> AgentDecision throws IllegalDecision | baml.errors.Timeout {
    // The CLI owns its deadline so that a timeout terminates the child process.
    if (agent.process_timeout()) {
        return agent.decide(input, attempt, feedback);
    }
    baml.future.with_timeout(limit, () -> { agent.decide(input, attempt, feedback) })
}

function configured_decision(
    agent: PlayerAgent,
    input: DecisionRequest,
    bot_limit: baml.time.Duration,
) -> DecisionResult {
    if (!agent.is_llm()) {
        return checked_agent_decision(agent, input, bot_limit, 0);
    }
    let limit = baml.time.Duration.from_milliseconds(llm_decision_ms());
    checked_agent_decision(agent, input, limit, llm_timeout_retries())
}

function blank_prompt(phase: TurnPhase, seat: int) -> PendingPrompt {
    PendingPrompt {
        phase: phase,
        promptSeat: seat,
        message: "",
        legalActions: [],
        legalTargets: [],
        legalReactions: [],
        legalBlockRoles: [],
        exchangeOptions: [],
        exchangeKeepCount: 0,
        activeActorSeat: null,
        pendingAction: null,
        pendingBlockerSeat: null,
        pendingBlockRole: null,
    }
}

function current_reactions(game: LiveSession) -> ReactionRecord[] {
    if (game.phase == TurnPhase.AwaitBlockChallenge) {
        game.work.blockReactions
    } else {
        game.work.reactions
    }
}

function pending_reactors(game: LiveSession) -> int[] {
    let submitted = current_reactions(game).map((reaction) -> { reaction.seatId });
    reaction_order(game).filter((seat) -> { !submitted.includes(seat) })
}

function next_decider(game: LiveSession) -> int {
    match (game.phase) {
        TurnPhase.AwaitAction => game.work.actor,
        TurnPhase.AwaitExchange => game.work.actor,
        TurnPhase.AwaitLoseCard => required(game.work.loss, "Loss missing").loser,
        TurnPhase.Finished => required(game.winner, "Winner missing"),
        _ => {
            let pending = pending_reactors(game);
            let human = game.human;
            if (human is int && pending.includes(human)) {
                human
            } else {
                pending[0]
            }
        },
    }
}

function make_prompt(game: LiveSession, seat: int, viewer: int) -> PendingPrompt {
    let turn = game.work;
    let phase = game.phase;
    let prompt = blank_prompt(phase, seat);
    if (phase == TurnPhase.Finished) {
        prompt.message = `${game.table.seats[seat].name} wins the court.`;
        return prompt;
    }
    prompt.activeActorSeat = turn.actor;
    prompt.pendingBlockerSeat = turn.blocker;
    prompt.pendingBlockRole = turn.blockRole;
    let pending = turn.action;
    if (pending is ActionChoice) {
        prompt.pendingAction = masked_action(pending, turn.actor, viewer);
    }
    match (phase) {
        TurnPhase.AwaitAction => {
            prompt.message = "Choose your action.";
            prompt.legalActions = legal_actions(game.table.seats[seat].coins);
            prompt.legalTargets = legal_targets(game.table.seats, seat);
        },
        TurnPhase.AwaitReactions => {
            let action = required(pending, "Action missing");
            prompt.message = "React to the declared action.";
            prompt.legalReactions = legal_reactions(action, seat, false);
            prompt.legalBlockRoles = legal_block_roles(action, seat);
        },
        TurnPhase.AwaitBlockChallenge => {
            prompt.message = "Challenge the block or pass.";
            prompt.legalReactions = [ReactionKind.Pass, ReactionKind.Challenge];
        },
        TurnPhase.AwaitLoseCard => {
            prompt.message = "Choose one live card to reveal.";
        },
        TurnPhase.AwaitExchange => {
            prompt.message = "Choose which cards to keep.";
            prompt.exchangeKeepCount = live_cards(game.table.seats[seat]).length();
            if (seat == viewer) {
                prompt.exchangeOptions = exchange_options(game);
            }
        },
        TurnPhase.Finished => {},
    };
    prompt
}

function public_history(game: LiveSession) -> string[] {
    game.turns.slice(-5, game.turns.length()).map((turn) -> {
        `Turn ${turn.turn}: ${turn.summary}`
    })
}

function decision_request(game: LiveSession, seat: int) -> DecisionRequest {
    let view = seat_perspective(game.table.seats, seat, public_history(game));
    game.work.integrity.redactionVerified =
        game.work.integrity.redactionVerified && perspective_is_masked(view);
    DecisionRequest {
        perspective: view,
        prompt: make_prompt(game, seat, seat),
        turn: game.turns.length() + 1,
    }
}

/// baml:$trace=trace.span
function reaction_fanout(
    agents: PlayerAgent[],
    inputs: DecisionRequest[],
    limit: baml.time.Duration,
) -> DecisionResult[] {
    let jobs: baml.future.Future<DecisionResult, never>[] = inputs.map((input) -> {
        let agent = agents[input.perspective.seatId];
        spawn {
            configured_decision(agent, input, limit)
        }
    });
    let settled: (
        baml.future.Success<DecisionResult> | baml.future.Failure<never> | baml.future.Panicked
    )[] = await baml.future.all_settled(jobs);
    let results: DecisionResult[] = [];
    for (let i in baml.iter.Range.new(0, settled.length())) {
        let result = match (settled[i]) {
            let ok: baml.future.Success<DecisionResult> => ok.value,
            _ => rejected_decision(inputs[i]),
        };
        results.push(result);
    }
    results
}

function complete_window(game: LiveSession) -> null {
    if (pending_reactors(game).length() > 0) {
        return null;
    }
    let results = current_reactions(game);
    let ordered = reaction_order(game).map((id) -> {
        required(
            results.find((result) -> { result.seatId == id }),
            "Missing reaction",
        )
    });
    if (game.phase == TurnPhase.AwaitBlockChallenge) {
        game.work.blockReactions = ordered;
        resolve_block_window(game);
    } else {
        game.work.reactions = ordered;
        resolve_action_window(game);
    }
    null
}

function apply_decision(game: LiveSession, seat: int, decision: DecisionResult) -> null {
    let result = if (game.progressMode && game.table.seats[seat].agentKind == AgentKind.Llm) {
        // The progress referee takes over stalled matches without making a model request.
        DecisionResult {
            choice: decision.choice,
            checked: 0,
            matched: 0,
            rejected: 0,
            retries: 0,
            latencyMs: decision.latencyMs,
            timeouts: 0,
            fallback: true,
        }
    } else {
        decision
    };
    measure_decision(game, seat, result);
    let choice = result.choice;
    match (game.phase) {
        TurnPhase.AwaitAction => declare_action(game, required(choice.action, "Action missing")),
        TurnPhase.AwaitReactions => {
            game.work.reactions.push(reaction_record(seat, result));
            complete_window(game)
        },
        TurnPhase.AwaitBlockChallenge => {
            game.work.blockReactions.push(reaction_record(seat, result));
            complete_window(game)
        },
        TurnPhase.AwaitLoseCard =>
            resolve_loss(game, required(choice.cards, "Card loss missing").indices[0]),
        TurnPhase.AwaitExchange =>
            resolve_exchange(game, required(choice.cards, "Exchange missing").indices),
        TurnPhase.Finished => baml.sys.panic("Finished match cannot accept decisions"),
    }
}

function step_bots(game: LiveSession) -> null {
    let limit = baml.time.Duration.from_milliseconds(bot_decision_ms);
    if (game.phase == TurnPhase.AwaitReactions || game.phase == TurnPhase.AwaitBlockChallenge) {
        let inputs = pending_reactors(game).map((seat) -> { decision_request(game, seat) });
        let start = baml.time.Instant.now();
        let results = reaction_fanout(game.agents, inputs, limit);
        game.work.integrity.parallelWindowMs += elapsed_ms(start);
        for (let i in baml.iter.Range.new(0, inputs.length())) {
            apply_decision(game, inputs[i].perspective.seatId, results[i]);
        }
    } else {
        let seat = next_decider(game);
        apply_decision(
            game,
            seat,
            configured_decision(game.agents[seat], decision_request(game, seat), limit),
        );
    }
    null
}

function drive_bots(game: LiveSession) -> null {
    while (game.phase != TurnPhase.Finished && next_decider(game) != game.human) {
        // Keep bot turns moving if the match has gone on for 100 turns.
        if (!game.progressMode && game.turns.length() >= progress_turn_limit) {
            game.progressMode = true;
            game.agents = seat_ids.map((_) -> PlayerAgent { ProgressAgent {} });
        }
        step_bots(game);
    }
    null
}

function export_live(game: LiveSession, handle: int) -> LiveView {
    let finished = game.phase == TurnPhase.Finished;
    let turns = if (finished) {
        game.turns
    } else {
        game.turns.map((turn) -> { masked_turn(turn, 0) })
    };
    LiveView {
        handle: handle,
        turn: game.turns.length() + if (finished) { 0 } else { 1 },
        phase: game.phase,
        winnerSeat: game.winner,
        seats: seat_snapshot(game.table.seats, if (finished) { null } else { 0 }),
        deckRemaining: game.table.deck.length(),
        prompt: make_prompt(game, next_decider(game), 0),
        recentTurns: turns,
        integrity: summarize_turns(game.turns),
        finalReplay: if (finished) {
            export_replay(game)
        } else {
            null
        },
    }
}

function run_match_with_agents(
    seed: int,
    title: string,
    profiles: SeatPublic[],
    agents: PlayerAgent[],
) -> MatchReplay {
    let game = new_session(seed, title, profiles, agents, null);
    drive_bots(game);
    export_replay(game)
}
