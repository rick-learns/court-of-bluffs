class SessionRegistry {
    next: int,
    games: map<int, LiveSession>,
}

const LiveRegistry: SessionRegistry = SessionRegistry { next: 1, games: {} };

function profile(seat: int, name: string, kind: AgentKind, model: string) -> SeatPublic {
    SeatPublic {
        seatId: seat,
        name: name,
        modelLabel: model,
        agentKind: kind,
        coins: 2,
        alive: true,
        cards: [],
    }
}

function match_profiles(human: string?, llm: int[]) -> SeatPublic[] {
    let names = ["Marquis Sol", "Viper Neon", "Duchess Opus", "Baron Qwen"];
    let styles = [
        AgentKind.CardCounter,
        AgentKind.Bluffer,
        AgentKind.Skeptic,
        AgentKind.Opportunist,
    ];
    seat_ids.map((id) -> {
        if (human is string && id == 0) {
            profile(
                id,
                required(human, "Human name missing"),
                AgentKind.Human,
                "Human",
            )
        } else if (llm.includes(id)) {
            profile(id, names[id], AgentKind.Llm, `${local_model()} (LLM)`)
        } else {
            profile(id, names[id], styles[id], `${styles[id]} (Bot)`)
        }
    })
}

function match_agents(profiles: SeatPublic[]) -> PlayerAgent[] {
    profiles.map((seat) -> PlayerAgent {
        if (seat.agentKind == AgentKind.Llm) {
            LlmAgent {
                client: null,
                processClient: false,
            }
        } else {
            HeuristicAgent {
                style: seat.agentKind,
            }
        }
    })
}

function run_demo_match(seed: int, title: string) -> MatchReplay {
    let profiles = match_profiles(null, []);
    run_match_with_agents(seed, title, profiles, match_agents(profiles))
}

function run_llm_match(seed: int, title: string, llm_seats_csv: string) -> MatchReplay
    throws InvalidSeat
{
    let seats: int[] = [];
    if (llm_seats_csv.trim().length() > 0) {
        for (let token in llm_seats_csv.split(",")) {
            let id = int.parse(token.trim()) catch (_) {
                _ => throw InvalidSeat {
                    message: "Expected comma-separated seat IDs from 0 to 3.",
                },
            };
            if (!seat_ids.includes(id)) {
                throw InvalidSeat {
                    message: "LLM seat ID must be between 0 and 3.",
                };
            }
            seats.push(id);
        }
    }
    let profiles = match_profiles(null, seats);
    run_match_with_agents(seed, title, profiles, match_agents(profiles))
}

function run_arena_match(seed: int, title: string, lineup_csv: string) -> MatchReplay
    throws InvalidSeat
{
    let lineup = arena_lineup(lineup_csv);
    run_match_with_agents(
        seed,
        title,
        lineup.map((seat) -> { seat.profile }),
        lineup.map((seat) -> { seat.agent }),
    )
}

function live_create(seed: int, human_name: string) -> int {
    let profiles = match_profiles(human_name, []);
    let game = new_session(
        seed,
        "Court of Bluffs — Live",
        profiles,
        match_agents(profiles),
        0,
    );
    baml.sync.atomic(LiveRegistry, () -> {
        let handle = LiveRegistry.next;
        LiveRegistry.next += 1;
        LiveRegistry.games.set(handle, game);
        handle
    })
}

function live_view(handle: int) -> LiveView throws InvalidHandle {
    let game = LiveRegistry.games.get(handle)
        ?? throw InvalidHandle {
            message: "No live session for this handle.",
        };
    baml.sync.atomic(game, () -> { export_live(game, handle) })
}

function live_step_ai(handle: int) -> LiveView throws InvalidHandle {
    let game = LiveRegistry.games.get(handle)
        ?? throw InvalidHandle {
            message: "No live session for this handle.",
        };
    baml.sync.atomic(game, () -> {
        drive_bots(game);
        export_live(game, handle)
    })
}

function human_request(game: LiveSession, phase: TurnPhase) -> DecisionRequest
    throws IllegalDecision
{
    if (game.phase != phase || next_decider(game) != 0) {
        throw IllegalDecision {
            message: "There is no human decision of that kind pending.",
        };
    }
    decision_request(game, 0)
}

function submit_human(
    game: LiveSession,
    handle: int,
    input: DecisionRequest,
    choice: AgentDecision,
) -> LiveView throws IllegalDecision {
    let accepted = accepted_decision(input, choice);
    apply_decision(game, 0, accepted);
    export_live(game, handle)
}

function live_submit_action(
    handle: int,
    kind: ActionKind,
    target_seat: int?,
    table_talk: string,
) -> LiveView throws InvalidHandle | IllegalDecision {
    let game = LiveRegistry.games.get(handle)
        ?? throw InvalidHandle {
            message: "No live session for this handle.",
        };
    baml.sync.atomic(game, () -> {
        let request = human_request(game, TurnPhase.AwaitAction);
        let choice = action_decision(
            kind,
            target_seat,
            table_talk,
            "",
            request.perspective.own.cards,
        );
        submit_human(game, handle, request, choice)
    })
}

function live_submit_reaction(
    handle: int,
    kind: ReactionKind,
    block_role: Role?,
    table_talk: string,
) -> LiveView throws InvalidHandle | IllegalDecision {
    let game = LiveRegistry.games.get(handle)
        ?? throw InvalidHandle {
            message: "No live session for this handle.",
        };
    baml.sync.atomic(game, () -> {
        let phase = if (game.phase == TurnPhase.AwaitBlockChallenge) {
            TurnPhase.AwaitBlockChallenge
        } else {
            TurnPhase.AwaitReactions
        };
        let request = human_request(game, phase);
        let choice = reaction_decision(
            kind,
            block_role,
            table_talk,
            "",
            request.perspective.own.cards,
        );
        submit_human(game, handle, request, choice)
    })
}

function live_submit_lose_card(handle: int, card_index: int) -> LiveView
    throws InvalidHandle | IllegalDecision
{
    let game = LiveRegistry.games.get(handle)
        ?? throw InvalidHandle {
            message: "No live session for this handle.",
        };
    baml.sync.atomic(game, () -> {
        let request = human_request(game, TurnPhase.AwaitLoseCard);
        submit_human(
            game,
            handle,
            request,
            card_decision([card_index], request.perspective.own.cards),
        )
    })
}

function live_submit_exchange(handle: int, keep_indices_csv: string) -> LiveView
    throws InvalidHandle | IllegalDecision
{
    let game = LiveRegistry.games.get(handle)
        ?? throw InvalidHandle {
            message: "No live session for this handle.",
        };
    baml.sync.atomic(game, () -> {
        let request = human_request(game, TurnPhase.AwaitExchange);
        let indices = keep_indices_csv.split(",").map((token) -> {
            int.parse(token.trim()) catch (_) {
                _ => throw IllegalDecision {
                    message: "Enter comma-separated card indices.",
                },
            }
        });
        submit_human(
            game,
            handle,
            request,
            card_decision(indices, request.perspective.own.cards),
        )
    })
}

function live_free(handle: int) -> void throws InvalidHandle {
    baml.sync.atomic(LiveRegistry, () -> {
        if (LiveRegistry.games.delete(handle) == null) {
            throw InvalidHandle {
                message: "No live session for this handle.",
            };
        }
        null
    })
}

/// baml:$trace=trace.empty_span
function verify_replay_json(replay_json: string) -> IntegritySummary throws IllegalDecision {
    let replay = baml.json.decode<MatchReplay>(replay_json) catch (_) {
        _ => throw IllegalDecision {
            message: "Input must be a court-of-bluffs/1 match replay.",
        },
    };
    verify_replay(replay)
}
