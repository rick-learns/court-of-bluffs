interface PlayerAgent {
    function decide(self, input: DecisionRequest, attempt: int, feedback: string) -> AgentDecision
        throws IllegalDecision | baml.errors.Timeout;
    function process_timeout(self) -> bool throws never {
        false
    }
    function is_llm(self) -> bool throws never {
        false
    }
}

class HeuristicAgent {
    style: AgentKind,
}

class LlmAgent {
    client: ai.Client?,
    processClient: bool,
}

class ScriptedAgent {
    replies: AgentDecision[],
    delayMs: int,
}

implement PlayerAgent for HeuristicAgent {
    function decide(self, input: DecisionRequest, attempt: int, feedback: string) -> AgentDecision {
        heuristic_decision(input, self.style)
    }
}

implement PlayerAgent for ScriptedAgent {
    function decide(self, input: DecisionRequest, attempt: int, feedback: string) -> AgentDecision {
        if (self.delayMs > 0) {
            baml.sys.sleep(baml.time.Duration.from_milliseconds(self.delayMs));
        }
        self.replies.at(attempt) ?? heuristic_decision(input, AgentKind.CardCounter)
    }
}

implement PlayerAgent for LlmAgent {
    function decide(self, input: DecisionRequest, attempt: int, feedback: string) -> AgentDecision
        throws IllegalDecision | baml.errors.Timeout
    {
        ask_llm(self.client, input, feedback)
    }
    function process_timeout(self) -> bool throws never {
        self.processClient
    }
    function is_llm(self) -> bool throws never {
        true
    }
}

function action_decision(
    kind: ActionKind,
    target: int?,
    talk: string,
    thought: string,
    hand: Role[],
) -> AgentDecision {
    AgentDecision {
        action: ActionChoice {
            kind: kind,
            targetSeat: target,
            claimedRole: claimed_role(kind),
            tableTalk: talk,
            privateThought: thought,
            echoedCards: hand,
        },
        reaction: null,
        cards: null,
    }
}

function reaction_decision(
    kind: ReactionKind,
    role: Role?,
    talk: string,
    thought: string,
    hand: Role[],
) -> AgentDecision {
    AgentDecision {
        action: null,
        reaction: ReactionChoice {
            kind: kind,
            claimedBlockRole: role,
            tableTalk: talk,
            privateThought: thought,
            echoedCards: hand,
        },
        cards: null,
    }
}

function card_decision(indices: int[], hand: Role[]) -> AgentDecision {
    AgentDecision {
        action: null,
        reaction: null,
        cards: CardChoice {
            indices: indices,
            echoedCards: hand,
            tableTalk: "The court can wait.",
            privateThought: "Keep the strongest influence.",
        },
    }
}

function visible_copies(view: SeatPerspective, role: Role) -> int {
    let dead = view.seats.flat_map((seat) -> {
        seat.cards.filter_map((slot) -> {
            if (slot.revealed) {
                slot.role
            } else {
                null
            }
        })
    });
    count_role(view.own.cards, role) + count_role(dead, role)
}

function preferred_target(input: DecisionRequest) -> int {
    let view = input.perspective;
    let ordered = input.prompt.legalTargets.slice(0, input.prompt.legalTargets.length());
    ordered.sort_by_key((id) -> {
        live_slots(view.seats[id]).length() * 51 - view.seats[id].coins
    });
    ordered[0]
}

function heuristic_action_kind(
    input: DecisionRequest,
    style: AgentKind,
    target: int,
) -> ActionKind {
    let prompt = input.prompt;
    let view = input.perspective;
    let hand = view.own.cards;
    let victim = view.seats[target];
    if (prompt.legalActions.includes(ActionKind.Coup)) {
        return ActionKind.Coup;
    }
    if (
        prompt.legalActions.includes(ActionKind.Assassinate)
            && hand.includes(Role.Assassin)
            && (live_slots(victim).length() == 1 || style != AgentKind.CardCounter)
    ) {
        return ActionKind.Assassinate;
    }
    if (hand.includes(Role.Duke)) {
        return ActionKind.Tax;
    }
    if (hand.includes(Role.Captain) && victim.coins > 0) {
        return ActionKind.Steal;
    }
    if (style == AgentKind.Bluffer && visible_copies(view, Role.Duke) < 2 && input.turn % 3 != 0) {
        return ActionKind.Tax;
    }
    if (
        style == AgentKind.Opportunist
            && prompt.legalActions.includes(ActionKind.Assassinate)
            && live_slots(victim).length() == 1
            && visible_copies(view, Role.Assassin) < 2
    ) {
        return ActionKind.Assassinate;
    }
    if (hand.includes(Role.Ambassador) && input.turn <= 8) {
        return ActionKind.Exchange;
    }
    if (visible_copies(view, Role.Duke) == 3 || input.turn % 3 == 0) {
        return ActionKind.ForeignAid;
    }
    ActionKind.Income
}

function heuristic_reaction(input: DecisionRequest, style: AgentKind) -> AgentDecision {
    let prompt = input.prompt;
    let view = input.perspective;
    let hand = view.own.cards;
    let action = required(prompt.pendingAction, "Missing reaction action");
    let claim = if (prompt.phase == TurnPhase.AwaitBlockChallenge) {
        prompt.pendingBlockRole
    } else {
        action.claimedRole
    };
    let legal = prompt.legalReactions;
    if (
        claim is Role && legal.includes(ReactionKind.Challenge) && visible_copies(view, claim) >= 3
    ) {
        return reaction_decision(
            ReactionKind.Challenge,
            null,
            "The court has already counted all three.",
            `All three ${claim}s are in my hand or face up. The claim is impossible.`,
            hand,
        );
    }
    let truthful = prompt.legalBlockRoles.find((role) -> { hand.includes(role) });
    if (legal.includes(ReactionKind.Block) && truthful is Role) {
        return reaction_decision(
            ReactionKind.Block,
            truthful,
            "I invoke the court's protection.",
            "I can prove this block.",
            hand,
        );
    }
    if (
        style == AgentKind.Skeptic
            && claim is Role
            && legal.includes(ReactionKind.Challenge)
            && visible_copies(view, claim) >= 2
            && (input.turn + view.seatId) % 2 == 0
    ) {
        return reaction_decision(
            ReactionKind.Challenge,
            null,
            "Let's see the seal on that claim.",
            "I've accounted for two copies and can press this claim.",
            hand,
        );
    }
    let bluff = prompt.legalBlockRoles.find((role) -> { visible_copies(view, role) < 3 });
    if (
        legal.includes(ReactionKind.Block) && bluff is Role && action.kind == ActionKind.Assassinate
    ) {
        return reaction_decision(
            ReactionKind.Block,
            bluff,
            "You will have to go through my guard.",
            "A bluff gives me a chance to stop the hit.",
            hand,
        );
    }
    if (
        legal.includes(ReactionKind.Block)
            && bluff is Role
            && style == AgentKind.Bluffer
            && input.turn % 3 == 1
    ) {
        return reaction_decision(
            ReactionKind.Block,
            bluff,
            "The court's answer is no.",
            "This is a cheap place to bluff.",
            hand,
        );
    }
    reaction_decision(
        ReactionKind.Pass,
        null,
        "Proceed.",
        "Keep my influence for a better contest.",
        hand,
    )
}

function influence_value(role: Role) -> int {
    match (role) {
        Role.Duke => 5,
        Role.Assassin => 4,
        Role.Captain => 3,
        Role.Contessa => 2,
        Role.Ambassador => 1,
    }
}

function ranked_indices(cards: Role[]) -> int[] {
    let indices: int[] = [];
    for (let i in baml.iter.Range.new(0, cards.length())) {
        indices.push(i);
    }
    indices.sort_by_key((i) -> { -influence_value(cards[i]) })
}

function heuristic_decision(input: DecisionRequest, style: AgentKind) -> AgentDecision {
    let hand = input.perspective.own.cards;
    let prompt = input.prompt;
    match (prompt.phase) {
        TurnPhase.AwaitAction => {
            let target = preferred_target(input);
            let kind = heuristic_action_kind(input, style, target);
            let talk = match (style) {
                AgentKind.CardCounter => "The numbers favor me.",
                AgentKind.Bluffer => "Naturally, I have the proper authority.",
                AgentKind.Skeptic => "Bring out the ledger.",
                _ => "I see an opening.",
            };
            let claim = claimed_role(kind);
            let thought = if (claim is Role && !hand.includes(claim)) {
                `I'm bluffing ${claim}; the known copies leave room for the claim.`
            } else {
                `${kind} advances my position without a false claim.`
            };
            action_decision(
                kind,
                if (requires_target(kind)) {
                    target
                } else {
                    null
                },
                talk,
                thought,
                hand,
            )
        },
        TurnPhase.AwaitReactions => heuristic_reaction(input, style),
        TurnPhase.AwaitBlockChallenge => heuristic_reaction(input, style),
        TurnPhase.AwaitLoseCard => card_decision([ranked_indices(hand)[-1]], hand),
        TurnPhase.AwaitExchange => card_decision(
            ranked_indices(prompt.exchangeOptions).slice(0, prompt.exchangeKeepCount),
            hand,
        ),
        TurnPhase.Finished => baml.sys.panic("No decision is due in a finished match"),
    }
}

function fallback_decision(input: DecisionRequest) -> AgentDecision {
    let hand = input.perspective.own.cards;
    let prompt = input.prompt;
    if (prompt.phase == TurnPhase.AwaitReactions || prompt.phase == TurnPhase.AwaitBlockChallenge) {
        return reaction_decision(
            ReactionKind.Pass,
            null,
            "I yield the floor.",
            "The referee supplied a safe decision.",
            hand,
        );
    }
    heuristic_decision(input, AgentKind.CardCounter)
}

class ProgressAgent {}

implement PlayerAgent for ProgressAgent {
    function decide(self, input: DecisionRequest, attempt: int, feedback: string) -> AgentDecision {
        let prompt = input.prompt;
        if (prompt.phase != TurnPhase.AwaitAction) {
            return fallback_decision(input);
        }
        let hand = input.perspective.own.cards;
        if (prompt.legalActions.includes(ActionKind.Coup)) {
            return action_decision(
                ActionKind.Coup,
                preferred_target(input),
                "The vote is final.",
                "End the stalemate.",
                hand,
            );
        }
        action_decision(
            ActionKind.Income,
            null,
            "I'll take my due.",
            "Save for a coup.",
            hand,
        )
    }
}
