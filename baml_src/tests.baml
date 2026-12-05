function fixture_game(human: int?) -> LiveSession {
    let profiles = match_profiles(null, []);
    new_session(42, "Fixture", profiles, match_agents(profiles), human)
}

function fixture_arrange(game: LiveSession, preferred: Role[][]) -> null {
    let deck = court_roles.flat_map((role) -> { [role, role, role] });
    for (let hand in preferred) {
        for (let role in hand) {
            let index = required(deck.index_of(role), "Fixture exceeded three copies");
            deck.remove_at(index);
        }
    }
    for (let id in seat_ids) {
        let hand = preferred[id];
        for (let i in [0, 1]) {
            game.table.seats[id].cards[i].role = hand.at(i) ?? deck.pop();
        }
    }
    game.table.deck = deck;
    null
}

function fixture_decision(game: LiveSession, seat: int, choice: AgentDecision) -> null
    throws IllegalDecision
{
    let request = decision_request(game, seat);
    apply_decision(game, seat, accepted_decision(request, choice))
}

function fixture_action(game: LiveSession, kind: ActionKind, target: int?) -> null
    throws IllegalDecision
{
    let seat = game.work.actor;
    fixture_decision(
        game,
        seat,
        action_decision(
            kind,
            target,
            "The motion is made.",
            "",
            live_cards(game.table.seats[seat]),
        ),
    )
}

function fixture_react(game: LiveSession, seat: int, kind: ReactionKind, role: Role?) -> null
    throws IllegalDecision
{
    let hand = live_cards(game.table.seats[seat]);
    fixture_decision(
        game,
        seat,
        reaction_decision(kind, role, "The court has heard me.", "", hand),
    )
}

function fixture_window(game: LiveSession, seat: int, kind: ReactionKind, role: Role?) -> null
    throws IllegalDecision
{
    let order = pending_reactors(game);
    for (let id in order) {
        if (id == seat) {
            fixture_react(game, id, kind, role);
        } else {
            fixture_react(game, id, ReactionKind.Pass, null);
        }
    }
    null
}

function fixture_card(game: LiveSession, indices: int[]) -> null throws IllegalDecision {
    let seat = next_decider(game);
    fixture_decision(
        game,
        seat,
        card_decision(indices, live_cards(game.table.seats[seat])),
    )
}

test "seeded court conserves all fifteen cards and reproduces the deal" {
    let first = fixture_game(null);
    let second = fixture_game(null);
    assert.is_true(deck_invariant(first.table, []));
    assert.is_true(coin_invariant(first.table));
    assert.equal(first.table.deck, second.table.deck);
    assert.is_true(same_seats(first.initial, second.initial));
    let other = new_table(43, match_profiles(null, []));
    assert.is_true(
        !same_seats(first.initial, other.seats) || first.table.deck != other.deck,
    );
    assert.equal(first.table.deck.length(), 7);
    assert.equal(first.table.treasury, 42);
}

test "Coup is mandatory from ten coins and charges exactly seven" {
    let game = fixture_game(null);
    transfer_treasury(game.table, 0, 8);
    assert.equal(make_prompt(game, 0, 0).legalActions, [ActionKind.Coup]);
    assert.equal(legal_actions(12), [ActionKind.Coup]);
    let rejected = {
        fixture_action(game, ActionKind.Income, null);
        false
    } catch (_) {
        IllegalDecision => true,
    };
    assert.is_true(rejected);
    assert.equal(game.table.seats[0].coins, 10);
    fixture_action(game, ActionKind.Coup, 1);
    assert.equal(game.table.seats[0].coins, 3);
    assert.equal(game.phase, TurnPhase.AwaitLoseCard);
    fixture_card(game, [1]);
    assert.equal(game.turns[0].reactions.length(), 0);
    assert.is_true(game.turns[0].integrity.coinInvariantOk);
}

test "Foreign Aid resolves correctly when a Duke block is proved or caught" {
    for (let truthful in [true, false]) {
        let game = fixture_game(null);
        let role = if (truthful) { Role.Duke } else { Role.Assassin };
        fixture_arrange(game, [[], [role, Role.Contessa], [], []]);
        fixture_action(game, ActionKind.ForeignAid, null);
        fixture_window(game, 1, ReactionKind.Block, Role.Duke);
        assert.equal(game.phase, TurnPhase.AwaitBlockChallenge);
        fixture_window(game, 0, ReactionKind.Challenge, null);
        assert.equal(next_decider(game), if (truthful) { 0 } else { 1 });
        fixture_card(game, [0]);
        let turn = game.turns[0];
        assert.equal(turn.succeeded, !truthful);
        assert.equal(turn.blockChallenge?.bluffCaught, !truthful);
        assert.equal(game.table.seats[0].coins, if (truthful) { 2 } else { 4 });
        assert.is_true(turn.integrity.deckInvariantOk);
    }
}

test "a proved Contessa blocks Assassinate with the payment kept" {
    let game = fixture_game(null);
    fixture_arrange(game, [[Role.Assassin], [Role.Contessa], [], []]);
    transfer_treasury(game.table, 0, 1);
    fixture_action(game, ActionKind.Assassinate, 1);
    assert.equal(game.table.seats[0].coins, 0);
    fixture_window(game, 1, ReactionKind.Block, Role.Contessa);
    fixture_window(game, 0, ReactionKind.Challenge, null);
    fixture_card(game, [0]);
    assert.equal(game.table.seats[0].coins, 0);
    assert.equal(live_cards(game.table.seats[1]).length(), 2);
    assert.equal(game.turns[0].succeeded, false);
}

test "both forms of assassination double loss and Assassin refund" {
    for (let block_bluff in [false, true]) {
        let game = fixture_game(null);
        fixture_arrange(game, [[Role.Assassin], [Role.Captain, Role.Duke], [], []]);
        transfer_treasury(game.table, 0, 1);
        fixture_action(game, ActionKind.Assassinate, 1);
        if (block_bluff) {
            fixture_window(game, 1, ReactionKind.Block, Role.Contessa);
            fixture_window(game, 0, ReactionKind.Challenge, null);
        } else {
            fixture_window(game, 1, ReactionKind.Challenge, null);
        }
        assert.equal(next_decider(game), 1);
        fixture_card(game, [0]);
        assert.equal(next_decider(game), 1);
        fixture_card(game, [0]);
        assert.equal(game.table.seats[0].coins, 0);
        assert.equal(game.table.seats[1].alive, false);
        assert.equal(game.table.seats[1].coins, 0);
        assert.is_true(game.turns[0].succeeded);
        assert.is_true(game.turns[0].integrity.coinInvariantOk);
    }
    let lied = fixture_game(null);
    fixture_arrange(lied, [[Role.Duke, Role.Captain], [], [], []]);
    transfer_treasury(lied.table, 0, 1);
    fixture_action(lied, ActionKind.Assassinate, 1);
    fixture_window(lied, 1, ReactionKind.Challenge, null);
    fixture_card(lied, [0]);
    assert.equal(lied.table.seats[0].coins, 3);
    assert.equal(lied.turns[0].succeeded, false);
}

test "Steal handles zero and one coin and either legal block" {
    for (let coins in [0, 1, 2]) {
        let game = fixture_game(null);
        transfer_treasury(game.table, 1, coins - 2);
        fixture_action(game, ActionKind.Steal, 1);
        fixture_window(game, -1, ReactionKind.Pass, null);
        assert.equal(game.table.seats[0].coins, 2 + coins);
        assert.equal(game.table.seats[1].coins, 0);
    }
    for (let role in [Role.Captain, Role.Ambassador]) {
        let game = fixture_game(null);
        fixture_action(game, ActionKind.Steal, 1);
        fixture_window(game, 1, ReactionKind.Block, role);
        fixture_window(game, -1, ReactionKind.Pass, null);
        assert.equal(game.turns[0].blockRole, role);
        assert.equal(game.table.seats[1].coins, 2);
        assert.equal(game.turns[0].succeeded, false);
    }
}

test "Exchange conserves the court during the draw and restores the two returned cards" {
    let game = fixture_game(null);
    lose_influence(game.table, 0, 0);
    fixture_action(game, ActionKind.Exchange, null);
    fixture_window(game, -1, ReactionKind.Pass, null);
    let prompt = make_prompt(game, 0, 0);
    assert.equal(prompt.exchangeKeepCount, 1);
    assert.equal(prompt.exchangeOptions.length(), 3);
    assert.equal(game.table.deck.length(), 5);
    assert.is_true(deck_invariant(game.table, game.work.drawn));
    fixture_card(game, [2]);
    assert.equal(live_cards(game.table.seats[0]), [prompt.exchangeOptions[2]]);
    assert.equal(game.table.deck.length(), 7);
    assert.is_true(game.turns[0].integrity.deckInvariantOk);
}

test "parallel reaction fanout preserves order and applies a timeout fallback" {
    let game = fixture_game(null);
    fixture_action(game, ActionKind.ForeignAid, null);
    let inputs = reaction_order(game).map((id) -> { decision_request(game, id) });
    let slow: PlayerAgent = ScriptedAgent {
        replies: [],
        delayMs: 60,
    };
    let fast: PlayerAgent = ScriptedAgent {
        replies: [],
        delayMs: 0,
    };
    let agents = [fast, slow, fast, fast];
    let decisions = reaction_fanout(agents, inputs, baml.time.Duration.from_milliseconds(15));
    assert.equal(decisions.length(), 3);
    assert.equal(decisions[0].timeouts, 1);
    assert.equal(decisions[0].choice.reaction?.kind, ReactionKind.Pass);
    assert.equal(decisions[0].rejected, 1);
    assert.equal(decisions[0].checked, 1);
    assert.equal(decisions[0].matched, 0);
    assert.is_true(decisions[0].fallback);
    assert.is_true(!reaction_record(1, decisions[0]).cardEchoValid);
    assert.equal(decisions[1].timeouts, 0);
    assert.equal(
        decisions[2].choice.reaction?.echoedCards,
        inputs[2].perspective.own.cards,
    );
}

test "perspectives hide opponents including in prior turns and count impossible fourth copies" {
    let game = fixture_game(null);
    fixture_arrange(game, [
        [Role.Captain],
        [Role.Duke, Role.Duke],
        [Role.Duke],
        [],
    ]);
    lose_influence(game.table, 2, 0);
    fixture_action(game, ActionKind.Tax, null);
    let request = decision_request(game, 1);
    let view = request.perspective;
    assert.is_true(perspective_is_masked(view));
    assert.equal(view.seats[1].name, "YOU");
    assert.equal(view.own.cards, [Role.Duke, Role.Duke]);
    assert.equal(view.seats[0].cards[0].role, null);
    assert.equal(view.seats[2].cards[0].role, Role.Duke);
    assert.equal(
        heuristic_decision(request, AgentKind.CardCounter).reaction?.kind,
        ReactionKind.Challenge,
    );
    assert.equal(game.table.seats[0].cards[0].role, Role.Captain);
    let game2 = fixture_game(0);
    fixture_action(game2, ActionKind.Income, null);
    fixture_action(game2, ActionKind.Income, null);
    let live = export_live(game2, 1);
    assert.equal(live.recentTurns[1].action.echoedCards, []);
    assert.equal(live.recentTurns[1].seatsAfter[1].cards[0].role, null);
}

test "hallucinated card and illegal Coup are rejected and recover on retry" {
    let game = fixture_game(null);
    let request = decision_request(game, 0);
    let hand = request.perspective.own.cards;
    let good = action_decision(ActionKind.Income, null, "My due.", "", hand.reverse());
    let wrong_echo = action_decision(ActionKind.Income, null, "My due.", "", [
        Role.Duke,
        Role.Duke,
        Role.Duke,
    ]);
    let wrong_move = action_decision(ActionKind.Coup, 1, "The vote is final.", "", hand);
    for (let bad in [wrong_echo, wrong_move]) {
        let agent: PlayerAgent = ScriptedAgent {
            replies: [bad, good],
            delayMs: 0,
        };
        let decision =
            checked_agent_decision(agent, request, baml.time.Duration.from_milliseconds(60), 0);
        assert.equal(decision.checked, 2);
        assert.equal(decision.rejected, 1);
        assert.equal(decision.retries, 1);
        assert.equal(decision.choice.action?.kind, ActionKind.Income);
        assert.equal(decision.matched, if (bad == wrong_echo) { 1 } else { 2 });
    }
    assert.is_true(
        !validate_card_echo([Role.Duke, Role.Duke], [Role.Duke, Role.Contessa]),
    );
}

function test_live_step(handle: int, view: LiveView, turn: int) -> LiveView
    throws InvalidHandle | IllegalDecision
{
    if (view.prompt.promptSeat != 0) {
        return live_step_ai(handle);
    }
    match (view.phase) {
        TurnPhase.AwaitAction => {
            let available = view.prompt.legalActions;
            if (turn == 1) {
                return live_submit_action(handle, ActionKind.Exchange, null, "A fresh alliance.");
            }
            if (available.includes(ActionKind.Coup)) {
                return live_submit_action(
                    handle,
                    ActionKind.Coup,
                    view.prompt.legalTargets[0],
                    "The court agrees.",
                );
            }
            live_submit_action(handle, ActionKind.Income, null, "My due.")
        },
        TurnPhase.AwaitReactions => live_submit_reaction(handle, ReactionKind.Pass, null, ""),
        TurnPhase.AwaitBlockChallenge => live_submit_reaction(handle, ReactionKind.Pass, null, ""),
        TurnPhase.AwaitLoseCard => live_submit_lose_card(handle, 0),
        TurnPhase.AwaitExchange => live_submit_exchange(
            handle,
            if (view.prompt.exchangeKeepCount == 2) {
                "0,2"
            } else {
                "1"
            },
        ),
        TurnPhase.Finished => view,
    }
}

test "live session drives human actions, reactions, influence losses, and exchange" {
    let handle = live_create(42, "Player");
    let view = live_view(handle);
    let human_phases: TurnPhase[] = [];
    let steps = 0;
    while (view.phase != TurnPhase.Finished && steps < 200) {
        if (view.prompt.promptSeat == 0) {
            human_phases.push(view.phase);
        }
        assert.is_true(
            view.seats.slice(1, 4).every((seat) -> {
                seat.cards.every((card) -> { card.revealed || card.role == null })
            }),
        );
        assert.equal(view.finalReplay, null);
        view = test_live_step(handle, view, view.turn);
        steps += 1;
    }
    assert.equal(view.phase, TurnPhase.Finished);
    assert.is_true(human_phases.includes(TurnPhase.AwaitAction));
    assert.is_true(human_phases.includes(TurnPhase.AwaitReactions));
    assert.is_true(human_phases.includes(TurnPhase.AwaitBlockChallenge));
    assert.is_true(human_phases.includes(TurnPhase.AwaitLoseCard));
    assert.is_true(human_phases.includes(TurnPhase.AwaitExchange));
    let replay = required(view.finalReplay, "Finished replay missing");
    assert.equal(verify_replay(replay).illegalMovesPassed, 0);
    live_free(handle);
    let freed = {
        live_view(handle);
        false
    } catch (_) {
        InvalidHandle => true,
    };
    assert.is_true(freed);
}

test "ten seeds finish and pass independent replay verification" {
    for (let seed in [-17, -1, 0, 1, 2, 3, 7, 21, 42, 99]) {
        let replay = run_demo_match(seed, "Fuzz");
        let check = verify_replay(replay);
        assert.is_true(check.coinInvariantAllOk);
        assert.is_true(check.deckInvariantAllOk);
        assert.equal(check.illegalMovesPassed, 0);
        assert.equal(check.secretCardLeaks, 0);
        assert.equal(check.cardEchoAccuracyPct, 100.0);
        assert.is_true(seat_ids.includes(replay.winnerSeat));
    }
}

function rejected_live_submit(call: () -> LiveView throws InvalidHandle | IllegalDecision) -> bool {
    {
        call();
        false
    } catch (_) {
        IllegalDecision => true,
        InvalidHandle => false,
    }
}

test "live input rejects wrong phases and invalid indices before accepting legal input" {
    let handle = live_create(42, "Player");
    assert.is_true(
        rejected_live_submit(() -> { live_submit_lose_card(handle, 0) }),
    );
    assert.is_true(
        rejected_live_submit(() -> { live_submit_exchange(handle, "0,1") }),
    );
    assert.is_true(rejected_live_submit(() -> {
        live_submit_reaction(handle, ReactionKind.Pass, null, "")
    }));
    let view = live_submit_action(handle, ActionKind.Exchange, null, "");
    let loss_checked = false;
    let exchange_checked = false;
    let steps = 0;
    while (
        (!loss_checked || !exchange_checked) && view.phase != TurnPhase.Finished && steps < 200
    ) {
        if (view.prompt.promptSeat == 0 && view.phase == TurnPhase.AwaitLoseCard && !loss_checked) {
            for (let index in [-1, 2]) {
                assert.is_true(
                    rejected_live_submit(() -> { live_submit_lose_card(handle, index) }),
                );
            }
            assert.equal(live_view(handle), view);
            loss_checked = true;
        }
        if (
            view.prompt.promptSeat == 0
                && view.phase == TurnPhase.AwaitExchange
                && !exchange_checked
        ) {
            for (let indices in ["0,0", ""]) {
                assert.is_true(
                    rejected_live_submit(() -> { live_submit_exchange(handle, indices) }),
                );
            }
            assert.equal(live_view(handle), view);
            exchange_checked = true;
        }
        view = test_live_step(handle, view, view.turn);
        steps += 1;
    }
    assert.is_true(loss_checked && exchange_checked);
    live_free(handle);
    let double_free = {
        live_free(handle);
        false
    } catch (_) {
        InvalidHandle => true,
    };
    assert.is_true(double_free);
}

test "replay audit independently rejects tampered decisions, snapshots, and metrics" {
    let replay = run_demo_match(42, "Audit");
    let invalid_metrics = baml.deep_copy(replay);
    invalid_metrics.turns[0].integrity.cardEchoChecked = int.max_value();
    assert.equal(verify_replay(invalid_metrics).illegalMovesPassed, 1);

    let invalid_echo = baml.deep_copy(replay);
    invalid_echo.turns[0].action.echoedCards = [];
    assert.equal(verify_replay(invalid_echo).illegalMovesPassed, 1);

    let invalid_coins = baml.deep_copy(replay);
    invalid_coins.turns[0].seatsAfter[0].coins = 51;
    assert.equal(verify_replay(invalid_coins).coinInvariantAllOk, false);

    let invalid_role = baml.deep_copy(replay);
    invalid_role.turns[0].seatsAfter[1].cards[0].role = null;
    assert.equal(verify_replay(invalid_role).deckInvariantAllOk, false);

    let flipped_result = baml.deep_copy(replay);
    flipped_result.turns[0].succeeded = !flipped_result.turns[0].succeeded;
    assert.equal(verify_replay(flipped_result).illegalMovesPassed, 1);

    let edited_summary = baml.deep_copy(replay);
    edited_summary.turns[0].summary = "An invented outcome.";
    assert.equal(verify_replay(edited_summary).illegalMovesPassed, 1);

    let wrong_winner = baml.deep_copy(replay);
    wrong_winner.winnerName = "The wrong winner";
    assert.equal(verify_replay(wrong_winner).illegalMovesPassed, 1);

    let edited_integrity = baml.deep_copy(replay);
    edited_integrity.integrity.totalDecisions += 1;
    assert.equal(verify_replay(edited_integrity).illegalMovesPassed, 1);

    let laundered_rejections = baml.deep_copy(replay);
    laundered_rejections.turns[0].integrity.illegalAttemptsBlocked += 1;
    laundered_rejections.integrity.illegalAttemptsBlocked += 1;
    assert.equal(verify_replay(laundered_rejections).illegalMovesPassed, 1);

    let laundered_accuracy = baml.deep_copy(replay);
    laundered_accuracy.stats[0].cardEchoAccuracyPct = 99.0;
    assert.equal(verify_replay(laundered_accuracy).illegalMovesPassed, 1);

    let laundered_retries = baml.deep_copy(replay);
    let turn = required(
        laundered_retries.turns.find((entry) -> { entry.reactions.length() > 0 }),
        "Demo reaction missing",
    );
    turn.reactions[0].retries = 1;
    assert.equal(verify_replay(laundered_retries).illegalMovesPassed, 1);

    let dropped_turn = baml.deep_copy(replay);
    dropped_turn.turns.pop();
    dropped_turn.integrity = summarize_turns(dropped_turn.turns);
    assert.equal(verify_replay(dropped_turn).illegalMovesPassed, 1);
}

class TimeoutFixtureAgent {
    recover: bool,
}

implement PlayerAgent for TimeoutFixtureAgent {
    function decide(self, input: DecisionRequest, attempt: int, feedback: string) -> AgentDecision
        throws baml.errors.Timeout
    {
        if (self.recover && attempt > 0) {
            return heuristic_decision(input, AgentKind.CardCounter);
        }
        throw baml.errors.Timeout {
            message: "Fixture timeout",
            duration: null,
            timeout_type: "fixture",
        };
    }
}

test "timeout retries can recover and a referee fallback contributes no matching echo" {
    let game = fixture_game(null);
    let request = decision_request(game, 0);
    let limit = baml.time.Duration.from_milliseconds(60);
    let agent: PlayerAgent = TimeoutFixtureAgent { recover: true };
    let retry = checked_agent_decision(agent, request, limit, 1);
    assert.equal(retry.timeouts, 1);
    assert.equal(retry.retries, 1);
    assert.equal(retry.checked, 2);
    assert.equal(retry.matched, 1);
    assert.is_true(!retry.fallback);
    let no_retry = checked_agent_decision(agent, request, limit, 0);
    assert.equal(no_retry.checked, 1);
    assert.equal(no_retry.matched, 0);
    assert.is_true(no_retry.fallback);

    game.agents[0] = TimeoutFixtureAgent { recover: false };
    drive_bots(game);
    let replay = export_replay(game);
    assert.equal(replay.stats[0].cardEchoAccuracyPct, 0.0);
    assert.is_true(replay.stats[0].illegalAttemptsBlocked > 0);
    assert.is_true(replay.integrity.cardEchoAccuracyPct < 100.0);
    assert.equal(verify_replay(replay).illegalMovesPassed, 0);

    let edited = baml.deep_copy(replay);
    edited.stats[0].cardEchoAccuracyPct = 100.0;
    assert.equal(verify_replay(edited).illegalMovesPassed, 1);
}

test "subscription CLI adapters flatten text and build isolated calls without running a process" {
    let messages = [
        ai.PromptMessage {
            role: "system",
            content: "Rules",
            parts: ["Ru", ai.CacheDelimiter { args: null }, "les"],
            metadata: {},
        },
        ai.PromptMessage {
            role: "user",
            content: "Choose.",
            parts: ["Choose."],
            metadata: {},
        },
    ];
    assert.is_true(
        cli_prompt_text(messages, "openai").ends_with("[system]\nRules\n\n[user]\nChoose."),
    );
    let codex = codex_cli_args("gpt-6.1-sol", "/tmp/space here/response.txt");
    assert.equal(codex.slice(0, 5), [
        "exec",
        "--ephemeral",
        "--sandbox",
        "read-only",
        "--skip-git-repo-check",
    ]);
    assert.equal(codex.slice(-3, codex.length()), [
        "-o",
        "/tmp/space here/response.txt",
        "-",
    ]);
    assert.is_true(codex.includes("gpt-6.1-sol"));
    assert.is_true(codex.includes("model_reasoning_effort=\"low\""));
    let agy = agy_cli_args("gemini-3-flash", "/tmp/space here/agy.log", "Choose.");
    assert.equal(agy.slice(0, 6), [
        "--model",
        "gemini-3-flash",
        "--sandbox",
        "--disable-slash-commands",
        "--output-format",
        "text",
    ]);
    assert.equal(agy.slice(-4, agy.length()), [
        "--log-file",
        "/tmp/space here/agy.log",
        "--print",
        "Choose.",
    ]);
    assert.equal(
        cli_output_text("  model output\n", "cli logs"),
        "model output",
    );
    assert.equal(cli_output_text(" ", "  stdout output\n"), "stdout output");
    assert.equal(cli_output_text(null, ""), null);
}

test "arena lineup routes four independent vendor specs without making a request" {
    let lineup = arena_lineup(
        "claude:haiku, codex:gpt-6.1-sol, agy:gemini-3-flash, local:qwen3.5:4b",
    );
    assert.equal(lineup.map((seat) -> { seat.profile.modelLabel }), [
        "haiku (claude)",
        "gpt-6.1-sol (codex)",
        "gemini-3-flash (agy)",
        "qwen3.5:4b (local)",
    ]);
    let mixed = arena_lineup("bot:CardCounter,bot:Bluffer,local,openai:gpt-4o-mini");
    assert.equal(mixed.map((seat) -> { seat.profile.agentKind }), [
        AgentKind.CardCounter,
        AgentKind.Bluffer,
        AgentKind.Llm,
        AgentKind.Llm,
    ]);
    assert.equal(mixed[2].profile.modelLabel, `${local_model()} (local)`);
    let rejected = {
        arena_lineup("bot:Human,local,local,local");
        false
    } catch (_) {
        InvalidSeat => true,
    };
    assert.is_true(rejected);
}
