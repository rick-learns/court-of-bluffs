// Tactile control deck for the human in Seat 0 (Play Live mode).
import { useState } from "react";
import { ACTION_BLURB, ACTION_CLAIM, ACTION_LABEL, ACTION_NEEDS_TARGET } from "../lib/rules";
import type { ActionKind, LiveView, ReactionKind, Role } from "../types";
import { RoleCard } from "./RoleCard";

export interface HumanHandlers {
  onAction: (kind: ActionKind, target: number | null, talk: string) => void;
  onReaction: (kind: ReactionKind, role: Role | null, talk: string) => void;
  onLoseCard: (liveIndex: number) => void;
  onExchange: (keepIndices: number[]) => void;
}

interface HumanDeckProps extends HumanHandlers {
  view: LiveView;
  busy: boolean;
}

const CORE: ActionKind[] = ["Income", "ForeignAid", "Coup"];
const MANDATORY_COUP_COINS = 10;
const CLAIMS: ActionKind[] = ["Tax", "Assassinate", "Steal", "Exchange"];
const HUMAN = 0;

function TalkInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="talk-input">
      <span>table talk</span>
      <input value={value} maxLength={160} placeholder="Say something in character… (optional)" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function HumanDeck({ view, busy, onAction, onReaction, onLoseCard, onExchange }: HumanDeckProps) {
  const [talk, setTalk] = useState("");
  const [pendingKind, setPendingKind] = useState<ActionKind | null>(null);
  const [keep, setKeep] = useState<number[]>([]);
  const p = view.prompt;
  const me = view.seats[HUMAN];
  const hand: Role[] = me ? me.cards.filter((c) => !c.revealed && c.role).map((c) => c.role as Role) : [];
  const nameOf = (i: number | null) => (i === null ? "?" : (view.seats[i]?.name ?? `Seat ${i}`));

  const fire = <T,>(fn: () => T) => {
    fn();
    setTalk("");
    setPendingKind(null);
    setKeep([]);
  };

  if (p.phase === "AwaitAction") {
    const mustCoup = (me?.coins ?? 0) >= MANDATORY_COUP_COINS;
    const renderAction = (kind: ActionKind) => {
      const legal = p.legalActions.includes(kind);
      const claim = ACTION_CLAIM[kind];
      const bluff = claim !== null && !hand.includes(claim);
      return (
        <button
          key={kind}
          type="button"
          disabled={!legal || busy}
          className={`action-btn action-btn--${kind.toLowerCase()}${pendingKind === kind ? " is-on" : ""}`}
          onClick={() => (ACTION_NEEDS_TARGET[kind] ? setPendingKind(kind) : fire(() => onAction(kind, null, talk)))}
        >
          <span className="action-btn__name">{ACTION_LABEL[kind]}</span>
          <span className="action-btn__blurb">{ACTION_BLURB[kind]}</span>
          {claim && <span className="action-btn__claim">as {claim}</span>}
          {bluff && legal && <span className="bluff-badge">BLUFF!</span>}
        </button>
      );
    };
    return (
      <div className="dock dock--live">
        <div className="human-deck">
          <div className="human-deck__prompt">
            <span className="eyebrow">Your move · {me?.coins ?? 0} coins</span>
            {mustCoup && (
              <span className="pill pill--mandatory" role="note">
                10+ coins — Coup is mandatory
              </span>
            )}
            <p>{p.message}</p>
            <TalkInput value={talk} onChange={setTalk} />
          </div>
          <div className="human-deck__actions">
            <div className="action-group">
              <span className="action-group__label">Core actions</span>
              <div className="action-group__row">{CORE.map(renderAction)}</div>
            </div>
            <div className="action-group action-group--claims">
              <span className="action-group__label">Role claims</span>
              <div className="action-group__row">{CLAIMS.map(renderAction)}</div>
            </div>
          </div>
          {pendingKind && (
            <div className="target-picker">
              <span className="eyebrow">{ACTION_LABEL[pendingKind]} whom?</span>
              <div className="target-picker__row">
                {p.legalTargets.map((t) => (
                  <button key={t} type="button" className="btn btn--target" disabled={busy} onClick={() => fire(() => onAction(pendingKind, t, talk))}>
                    {nameOf(t)}
                    <small className="mono">{view.seats[t]?.coins ?? 0}◎</small>
                  </button>
                ))}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPendingKind(null)}>
                  cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (p.phase === "AwaitReactions" || p.phase === "AwaitBlockChallenge") {
    const isBlockWindow = p.phase === "AwaitBlockChallenge";
    return (
      <div className="dock dock--live">
        <div className="human-deck human-deck--react">
          <div className="human-deck__prompt">
            <span className="eyebrow">{isBlockWindow ? "Block window" : "Reaction window"} · spawn() awaits you</span>
            <p>{p.message}</p>
            <TalkInput value={talk} onChange={setTalk} />
          </div>
          <div className="reaction-buttons">
            {p.legalReactions.includes("Pass") && (
              <button type="button" className="react-btn react-btn--pass" disabled={busy} onClick={() => fire(() => onReaction("Pass", null, talk))}>
                Pass
                <small>let it stand</small>
              </button>
            )}
            {p.legalReactions.includes("Challenge") && (
              <button type="button" className="react-btn react-btn--challenge" disabled={busy} onClick={() => fire(() => onReaction("Challenge", null, talk))}>
                Challenge!
                <small>
                  call {isBlockWindow ? nameOf(p.pendingBlockerSeat) : nameOf(p.activeActorSeat)}&rsquo;s{" "}
                  {isBlockWindow ? p.pendingBlockRole : p.pendingAction?.claimedRole}
                </small>
              </button>
            )}
            {p.legalReactions.includes("Block") &&
              p.legalBlockRoles.map((role) => (
                <button key={role} type="button" className="react-btn react-btn--block" disabled={busy} onClick={() => fire(() => onReaction("Block", role, talk))}>
                  Block as {role}
                  <small>{hand.includes(role) ? "you hold it" : "claim it anyway"}</small>
                  {!hand.includes(role) && <span className="bluff-badge">BLUFF!</span>}
                </button>
              ))}
          </div>
        </div>
      </div>
    );
  }

  if (p.phase === "AwaitLoseCard") {
    return (
      <div className="dock dock--live">
        <div className="human-deck human-deck--cards">
          <div className="human-deck__prompt">
            <span className="eyebrow eyebrow--crimson">Lose an influence</span>
            <p>{p.message || "Choose which tarot card to turn face-up."}</p>
          </div>
          <div className="card-picker">
            {/* live_submit_lose_card takes an index into the seat's *live* cards. */}
            {(me?.cards.filter((c) => !c.revealed) ?? []).map((c, liveIndex) => (
              <RoleCard
                key={liveIndex}
                role={c.role}
                size="md"
                onClick={busy ? undefined : () => fire(() => onLoseCard(liveIndex))}
                title={`Sacrifice ${c.role ?? "card"}`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (p.phase === "AwaitExchange") {
    const need = p.exchangeKeepCount;
    const toggle = (i: number) =>
      setKeep((k) => (k.includes(i) ? k.filter((x) => x !== i) : k.length < need ? [...k, i] : [...k.slice(1), i]));
    return (
      <div className="dock dock--live">
        <div className="human-deck human-deck--cards">
          <div className="human-deck__prompt">
            <span className="eyebrow">Ambassador exchange · keep {need}</span>
            <p>{p.message || "Choose the cards you keep; the rest return to the Court."}</p>
            <button type="button" className="btn btn--brass" disabled={keep.length !== need || busy} onClick={() => fire(() => onExchange([...keep].sort()))}>
              Keep {keep.length}/{need}
            </button>
          </div>
          <div className="card-picker">
            {p.exchangeOptions.map((role, i) => (
              <RoleCard key={`${role}${i}`} role={role} size="md" selected={keep.includes(i)} onClick={() => toggle(i)} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
