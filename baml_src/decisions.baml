function decision_echo(choice: AgentDecision) -> Role[] {
    let action = choice.action;
    let reaction = choice.reaction;
    let cards = choice.cards;
    if (action is ActionChoice) {
        return action.echoedCards;
    }
    if (reaction is ReactionChoice) {
        return reaction.echoedCards;
    }
    if (cards is CardChoice) {
        return cards.echoedCards;
    }
    []
}

function require_action(choice: AgentDecision) -> ActionChoice throws IllegalDecision {
    choice.action
        ?? throw IllegalDecision {
            message: "Return an action decision.",
        }
}

function require_reaction(choice: AgentDecision) -> ReactionChoice throws IllegalDecision {
    choice.reaction
        ?? throw IllegalDecision {
            message: "Return a reaction decision.",
        }
}

function require_cards(choice: AgentDecision) -> CardChoice throws IllegalDecision {
    choice.cards
        ?? throw IllegalDecision {
            message: "Return a card decision.",
        }
}

function validate_decision(input: DecisionRequest, choice: AgentDecision) -> null
    throws IllegalDecision
{
    let hand = input.perspective.own.cards;
    let prompt = input.prompt;
    require_echo(hand, decision_echo(choice));
    match (prompt.phase) {
        TurnPhase.AwaitAction => validate_action(prompt, require_action(choice)),
        TurnPhase.AwaitReactions => validate_reaction(prompt, require_reaction(choice)),
        TurnPhase.AwaitBlockChallenge => validate_reaction(prompt, require_reaction(choice)),
        TurnPhase.AwaitLoseCard => {
            let cards = require_cards(choice);
            require_talk(cards.tableTalk);
            validate_indices(cards.indices, 1, hand.length())
        },
        TurnPhase.AwaitExchange => {
            let cards = require_cards(choice);
            require_talk(cards.tableTalk);
            validate_indices(
                cards.indices,
                prompt.exchangeKeepCount,
                prompt.exchangeOptions.length(),
            )
        },
        TurnPhase.Finished => throw IllegalDecision {
            message: "The match is finished.",
        },
    }
}

function accepted_decision(input: DecisionRequest, choice: AgentDecision) -> DecisionResult
    throws IllegalDecision
{
    validate_decision(input, choice);
    DecisionResult {
        choice: choice,
        checked: 1,
        matched: 1,
        rejected: 0,
        retries: 0,
        latencyMs: 0.0,
        timeouts: 0,
        fallback: false,
    }
}

function rejected_decision(input: DecisionRequest) -> DecisionResult {
    DecisionResult {
        choice: fallback_decision(input),
        checked: 1,
        matched: 0,
        rejected: 1,
        retries: 0,
        latencyMs: 0.0,
        timeouts: 0,
        fallback: true,
    }
}

/// baml:$trace=trace.empty_span
function checked_agent_decision(
    agent: PlayerAgent,
    input: DecisionRequest,
    limit: baml.time.Duration,
    timeout_retries: int,
) -> DecisionResult {
    let start = baml.time.Instant.now();
    let result = DecisionResult {
        choice: AgentDecision {
            action: null,
            reaction: null,
            cards: null,
        },
        checked: 0,
        matched: 0,
        rejected: 0,
        retries: 0,
        latencyMs: 0.0,
        timeouts: 0,
        fallback: false,
    };
    let feedback = "";
    for (let attempt in [0, 1, 2]) {
        result.retries = attempt;
        result.checked += 1;
        let response = invoke_agent(agent, input, attempt, feedback, limit) catch (error) {
            baml.errors.Timeout => {
                result.timeouts += 1;
                feedback = "The response timed out.";
                null
            },
            IllegalDecision => {
                feedback = error.message;
                null
            },
        };
        if (response is AgentDecision) {
            if (validate_card_echo(input.perspective.own.cards, decision_echo(response))) {
                result.matched += 1;
            }
            let violation = validate_decision(input, response) catch (error) {
                IllegalDecision => error,
            };
            if (violation == null) {
                result.choice = response;
                result.latencyMs = elapsed_ms(start);
                return result;
            }
            feedback = required(violation, "Rule violation missing").message;
        }
        result.rejected += 1;
        if (result.timeouts > timeout_retries) {
            break;
        }
    }
    result.choice = fallback_decision(input);
    result.fallback = true;
    result.latencyMs = elapsed_ms(start);
    result
}

function reaction_record(seat: int, result: DecisionResult) -> ReactionRecord {
    let reaction = required(result.choice.reaction, "Missing reaction");
    ReactionRecord {
        seatId: seat,
        kind: reaction.kind,
        claimedBlockRole: reaction.claimedBlockRole,
        tableTalk: reaction.tableTalk,
        privateThought: reaction.privateThought,
        echoedCards: reaction.echoedCards,
        latencyMs: result.latencyMs,
        timedOut: result.fallback && result.timeouts > 0,
        retries: result.retries,
        cardEchoValid: result.checked > 0 && result.matched == result.checked,
    }
}
