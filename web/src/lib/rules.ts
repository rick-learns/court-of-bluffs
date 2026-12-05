// Small, display-side rule tables (the authoritative referee lives in baml_src/rules.baml).
import type { ActionKind, Role } from "../types";

export const TOTAL_COINS = 50;
export const TOTAL_CARDS = 15;

export const ACTION_CLAIM: Record<ActionKind, Role | null> = {
  Income: null,
  ForeignAid: null,
  Coup: null,
  Tax: "Duke",
  Assassinate: "Assassin",
  Steal: "Captain",
  Exchange: "Ambassador",
};

export const ACTION_LABEL: Record<ActionKind, string> = {
  Income: "Income",
  ForeignAid: "Foreign Aid",
  Coup: "Coup",
  Tax: "Tax",
  Assassinate: "Assassinate",
  Steal: "Steal",
  Exchange: "Exchange",
};

export const ACTION_BLURB: Record<ActionKind, string> = {
  Income: "+1 · unblockable",
  ForeignAid: "+2 · Duke blocks",
  Coup: "pay 7 · exile a card",
  Tax: "+3 coins",
  Assassinate: "pay 3 · exile",
  Steal: "take 2",
  Exchange: "draw 2 · swap",
};

export const ACTION_NEEDS_TARGET: Record<ActionKind, boolean> = {
  Income: false,
  ForeignAid: false,
  Coup: true,
  Tax: false,
  Assassinate: true,
  Steal: true,
  Exchange: false,
};

export const ROLE_TAGLINE: Record<Role, string> = {
  Duke: "Tax · blocks Foreign Aid",
  Assassin: "Pay 3 to assassinate",
  Captain: "Steal 2 · blocks Steal",
  Ambassador: "Exchange · blocks Steal",
  Contessa: "Blocks assassination",
};

export const ROLE_NUMERAL: Record<Role, string> = {
  Duke: "I",
  Assassin: "II",
  Captain: "III",
  Ambassador: "IV",
  Contessa: "V",
};
