function claimed_role(kind: ActionKind) -> Role? {
    match (kind) {
        ActionKind.Tax => Role.Duke,
        ActionKind.Assassinate => Role.Assassin,
        ActionKind.Steal => Role.Captain,
        ActionKind.Exchange => Role.Ambassador,
        _ => null,
    }
}

function requires_target(kind: ActionKind) -> bool {
    kind == ActionKind.Coup || kind == ActionKind.Assassinate || kind == ActionKind.Steal
}

function legal_actions(coins: int) -> ActionKind[] {
    if (coins >= 10) {
        return [ActionKind.Coup];
    }
    let kinds: ActionKind[] = [
        ActionKind.Income,
        ActionKind.ForeignAid,
        ActionKind.Tax,
        ActionKind.Steal,
        ActionKind.Exchange,
    ];
    if (coins >= 3) {
        kinds.push(ActionKind.Assassinate);
    }
    if (coins >= 7) {
        kinds.push(ActionKind.Coup);
    }
    kinds
}

function legal_targets(seats: SeatPublic[], actor: int) -> int[] {
    seats.filter_map((seat) -> {
        if (seat.alive && seat.seatId != actor) {
            seat.seatId
        } else {
            null
        }
    })
}

function opponents_clockwise(seats: SeatPublic[], from: int) -> int[] {
    [1, 2, 3]
        .map((offset) -> { (from + offset) % 4 })
        .filter((id) -> { seats[id].alive })
}

function legal_block_roles(action: ActionChoice, seat: int) -> Role[] {
    if (action.kind == ActionKind.ForeignAid) {
        return [Role.Duke];
    }
    if (action.targetSeat != seat) {
        return [];
    }
    match (action.kind) {
        ActionKind.Assassinate => [Role.Contessa],
        ActionKind.Steal => [Role.Captain, Role.Ambassador],
        _ => [],
    }
}

function legal_reactions(action: ActionChoice, seat: int, block_window: bool) -> ReactionKind[] {
    let kinds: ReactionKind[] = [ReactionKind.Pass];
    if (block_window || action.claimedRole != null) {
        kinds.push(ReactionKind.Challenge);
    }
    if (!block_window && legal_block_roles(action, seat).length() > 0) {
        kinds.push(ReactionKind.Block);
    }
    kinds
}

function validate_card_echo(actual_live: Role[], echoed: Role[]) -> bool {
    if (actual_live.length() != echoed.length()) {
        return false;
    }
    if (actual_live.length() == 0) {
        return true;
    }
    if (actual_live.length() == 1) {
        return actual_live[0] == echoed[0];
    }
    court_roles.every((role) -> {
        count_role(actual_live, role) == count_role(echoed, role)
    })
}

function require_echo(actual: Role[], echoed: Role[]) -> null throws IllegalDecision {
    if (!validate_card_echo(actual, echoed)) {
        throw IllegalDecision {
            message: `echoedCards must contain exactly your live hand: ${actual.join(", ")}.`,
        };
    }
    null
}

function require_talk(talk: string) -> null throws IllegalDecision {
    if (talk.length() > 160) {
        throw IllegalDecision {
            message: "tableTalk may contain at most 160 characters.",
        };
    }
    null
}

function validate_action(prompt: PendingPrompt, action: ActionChoice) -> null
    throws IllegalDecision
{
    if (!prompt.legalActions.includes(action.kind)) {
        throw IllegalDecision {
            message: `Action ${action.kind} is illegal. Choose one of: ${prompt.legalActions.join(", ")}.`,
        };
    }
    if (action.claimedRole != claimed_role(action.kind)) {
        throw IllegalDecision {
            message: `${action.kind} requires claimedRole ${(claimed_role(action.kind) ?? "null")}.`,
        };
    }
    let target = action.targetSeat;
    if (requires_target(action.kind)) {
        if (!(target is int) || !prompt.legalTargets.includes(target)) {
            throw IllegalDecision {
                message: `Choose a living opponent as targetSeat: ${prompt.legalTargets.map((id) -> { `${id}` }).join(", ")}.`,
            };
        }
    } else if (target != null) {
        throw IllegalDecision {
            message: `${action.kind} requires a null targetSeat.`,
        };
    }
    require_talk(action.tableTalk)
}

function validate_reaction(prompt: PendingPrompt, reaction: ReactionChoice) -> null
    throws IllegalDecision
{
    if (!prompt.legalReactions.includes(reaction.kind)) {
        throw IllegalDecision {
            message: `Reaction ${reaction.kind} is illegal. Choose one of: ${prompt.legalReactions.join(", ")}.`,
        };
    }
    let role = reaction.claimedBlockRole;
    if (reaction.kind == ReactionKind.Block) {
        if (!(role is Role) || !prompt.legalBlockRoles.includes(role)) {
            throw IllegalDecision {
                message: `Choose a legal claimedBlockRole: ${prompt.legalBlockRoles.join(", ")}.`,
            };
        }
    } else if (role != null) {
        throw IllegalDecision {
            message: "Pass and Challenge require a null claimedBlockRole.",
        };
    }
    require_talk(reaction.tableTalk)
}

function validate_indices(indices: int[], count: int, length: int) -> null throws IllegalDecision {
    if (indices.length() != count) {
        throw IllegalDecision {
            message: `Choose exactly ${count} card indices.`,
        };
    }
    let seen: int[] = [];
    for (let index in indices) {
        if (index < 0 || index >= length || seen.includes(index)) {
            throw IllegalDecision {
                message: `Card indices must be distinct and between 0 and ${length - 1}.`,
            };
        }
        seen.push(index);
    }
    null
}

function coin_invariant(table: TableState) -> bool {
    table.treasury >= 0
        && table.seats.every((seat) -> { seat.coins >= 0 })
        && table.seats.reduce((total, seat) -> { total + seat.coins }, table.treasury) == 50
}

function deck_invariant(table: TableState, drawn: Role[]) -> bool {
    let cards = table.seats.flat_map((seat) -> { seat.cards.filter_map((slot) -> { slot.role }) });
    let all = cards.concat(table.deck).concat(drawn);
    cards.length() == 8
        && all.length() == 15
        && court_roles.every((role) -> { count_role(all, role) == 3 })
}

function transfer_treasury(table: TableState, seat_id: int, amount: int) -> null {
    let seat = table.seats[seat_id];
    seat.coins += amount;
    table.treasury -= amount;
    null
}

function pay_declaration(table: TableState, actor: int, kind: ActionKind) -> null {
    match (kind) {
        ActionKind.Coup => transfer_treasury(table, actor, -7),
        ActionKind.Assassinate => transfer_treasury(table, actor, -3),
        _ => null,
    }
}

function apply_coin_effect(table: TableState, actor: int, action: ActionChoice) -> null {
    match (action.kind) {
        ActionKind.Income => transfer_treasury(table, actor, 1),
        ActionKind.ForeignAid => transfer_treasury(table, actor, 2),
        ActionKind.Tax => transfer_treasury(table, actor, 3),
        ActionKind.Steal => {
            let target =
                table.seats[required(action.targetSeat, "Target missing after validation")];
            let amount = if (target.coins < 2) { target.coins } else { 2 };
            target.coins -= amount;
            table.seats[actor].coins += amount;
            null
        },
        _ => null,
    }
}

function lose_influence(table: TableState, loser: int, index: int) -> Role {
    let seat = table.seats[loser];
    let card = live_slots(seat)[index];
    card.revealed = true;
    seat.alive = live_slots(seat).length() > 0;
    if (!seat.alive) {
        transfer_treasury(table, loser, -seat.coins);
    }
    required(card.role, "Missing influence role")
}

function prove_influence(table: TableState, accused: int, role: Role) -> bool {
    let proof = live_slots(table.seats[accused]).find((slot) -> { slot.role == role });
    if (proof is CardSlot) {
        table.deck.push(role);
        shuffle_court(table.deck, table.rng);
        proof.role = table.deck.pop();
        return true;
    }
    false
}

function exchange_cards(table: TableState, actor: int, pool: Role[], indices: int[]) -> null {
    let slots = live_slots(table.seats[actor]);
    let kept: Role[] = [];
    let returned: Role[] = [];
    let i = 0;
    for (let card in pool) {
        if (indices.includes(i)) {
            kept.push(card);
        } else {
            returned.push(card);
        }
        i += 1;
    }
    i = 0;
    for (let slot in slots) {
        slot.role = kept[i];
        i += 1;
    }
    // Canonical order keeps equivalent selections of duplicate cards replayable.
    for (let role in court_roles) {
        for (let card in returned) {
            if (card == role) {
                table.deck.push(card);
            }
        }
    }
    shuffle_court(table.deck, table.rng)
}
