function seat_snapshot(seats: SeatPublic[], viewer: int?) -> SeatPublic[] {
    let snapshot = baml.deep_copy(seats);
    if (viewer == null) {
        return snapshot;
    }
    for (let seat in snapshot) {
        if (seat.seatId == viewer) {
            continue;
        }
        for (let card in live_slots(seat)) {
            card.role = null;
        }
    }
    snapshot
}

function masked_action(action: ActionChoice, actor: int, viewer: int) -> ActionChoice {
    let copy = baml.deep_copy(action);
    if (actor != viewer) {
        copy.echoedCards = [];
        copy.privateThought = "";
    }
    copy
}

function masked_turn(turn: TurnRecord, viewer: int) -> TurnRecord {
    let copy = baml.deep_copy(turn);
    copy.action = masked_action(turn.action, turn.actorSeat, viewer);
    copy.seatsAfter = seat_snapshot(turn.seatsAfter, viewer);
    if (turn.actorSeat != viewer && turn.actionChallenge == null) {
        copy.wasBluff = false;
    }
    if (turn.blockerSeat != viewer && turn.blockChallenge == null) {
        copy.blockWasBluff = false;
    }
    for (let reaction in copy.reactions.concat(copy.blockReactions)) {
        if (reaction.seatId != viewer) {
            reaction.echoedCards = [];
            reaction.privateThought = "";
        }
    }
    copy
}

/// baml:$trace=trace.span
function seat_perspective(seats: SeatPublic[], acting: int, history: string[]) -> SeatPerspective {
    let masked = seat_snapshot(seats, acting);
    masked[acting].name = "YOU";
    SeatPerspective {
        seatId: acting,
        own: SeatSecret {
            cards: live_cards(seats[acting]),
        },
        seats: masked,
        history: history,
    }
}

function perspective_is_masked(view: SeatPerspective) -> bool {
    view.seats.every((seat) -> {
        seat.seatId == view.seatId
            || seat.cards.every((card) -> { card.revealed || card.role == null })
    })
}
