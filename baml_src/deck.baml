const court_roles: Role[] = [
    Role.Duke,
    Role.Assassin,
    Role.Captain,
    Role.Ambassador,
    Role.Contessa,
];
const seat_ids: int[] = [0, 1, 2, 3];

function seeded_rng(seed: int) -> baml.random.Xoshiro256PlusPlus {
    let bytes = uint8array.zeroes(0) catch (_) {
        _ => baml.sys.panic("Empty seed allocation failed"),
    };
    let index = 0;
    while (index < 32) {
        bytes.push(if (index < 8) {
            (seed >> (index * 8)) & 255
        } else {
            index
        });
        index += 1;
    }
    baml.random.Xoshiro256PlusPlus.new(seed = bytes)
}

function shuffle_court(cards: Role[], rng: baml.random.Xoshiro256PlusPlus) -> null {
    let i = cards.length() - 1;
    while (i > 0) {
        let j = int.random(0, i + 1, rng = rng) catch (_) {
            _ => baml.sys.panic("Invalid shuffle range"),
        };
        let saved = cards[i];
        cards[i] = cards[j];
        cards[j] = saved;
        i -= 1;
    }
    null
}

function new_court(rng: baml.random.Xoshiro256PlusPlus) -> Role[] {
    let cards = court_roles.flat_map((role) -> { [role, role, role] });
    shuffle_court(cards, rng);
    cards
}

function count_role(cards: Role[], role: Role) -> int {
    cards.filter((card) -> { card == role }).length()
}

function live_cards(seat: SeatPublic) -> Role[] {
    seat.cards.filter_map((slot) -> {
        if (slot.revealed) {
            null
        } else {
            slot.role
        }
    })
}

function live_slots(seat: SeatPublic) -> CardSlot[] {
    seat.cards.filter((slot) -> { !slot.revealed })
}

function new_table(seed: int, profiles: SeatPublic[]) -> TableState {
    let rng = seeded_rng(seed);
    let deck = new_court(rng);
    let seats = baml.deep_copy(profiles);
    for (let seat in seats) {
        seat.coins = 2;
        seat.alive = true;
        seat.cards = [
            CardSlot {
                role: deck.pop(),
                revealed: false,
            },
            CardSlot {
                role: deck.pop(),
                revealed: false,
            },
        ];
    }
    TableState {
        seats: seats,
        deck: deck,
        treasury: 42,
        rng: rng,
    }
}
