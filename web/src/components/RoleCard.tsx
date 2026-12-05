// Tarot-style influence card: face (crest), redacted back, or exiled (revealed) state.
import { ROLE_NUMERAL, ROLE_TAGLINE } from "../lib/rules";
import type { Role } from "../types";
import { CardBackArt, RoleCrest } from "./RoleCrests";

export type CardSize = "xs" | "sm" | "md" | "lg";

interface RoleCardProps {
  role: Role | null;
  revealed?: boolean;
  size?: CardSize;
  /** Face-up but secret to everyone except the viewer (own hand in a seat perspective). */
  secret?: boolean;
  selected?: boolean;
  fresh?: boolean;
  onClick?: () => void;
  title?: string;
}

export function RoleCard({ role, revealed = false, size = "md", secret, selected, fresh, onClick, title }: RoleCardProps) {
  const classes = [
    "role-card",
    `role-card--${size}`,
    role ? `role-card--${role.toLowerCase()}` : "role-card--back",
    revealed ? "is-exiled" : "",
    secret ? "is-secret" : "",
    selected ? "is-selected" : "",
    fresh ? "is-fresh" : "",
    onClick ? "is-clickable" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const label = role ? `${role}${revealed ? " (exiled)" : ""}` : "Hidden card (redacted)";
  const Tag = onClick ? "button" : "div";

  return (
    <Tag className={classes} onClick={onClick} title={title ?? label} aria-label={label} {...(onClick ? { type: "button" as const } : {})}>
      {role ? (
        <div className="role-card__face">
          <span className="role-card__numeral">{ROLE_NUMERAL[role]}</span>
          <span className="role-card__corner role-card__corner--tl" />
          <span className="role-card__corner role-card__corner--tr" />
          <span className="role-card__corner role-card__corner--bl" />
          <span className="role-card__corner role-card__corner--br" />
          <div className="role-card__rays" />
          <RoleCrest role={role} className="role-card__crest" />
          <span className="role-card__name">{role}</span>
          <span className="role-card__tagline">{ROLE_TAGLINE[role]}</span>
          {revealed && (
            <>
              <svg className="role-card__cracks" viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true">
                <path d="M62,0 L55,28 L66,44 L48,70 L58,92 L40,118 L46,150" />
                <path d="M55,28 L34,36 M48,70 L74,82 M40,118 L18,126" />
              </svg>
              <span className="role-card__stamp">EXILED</span>
            </>
          )}
        </div>
      ) : (
        <div className="role-card__back">
          <CardBackArt className="role-card__back-art" />
          <span className="role-card__redacted">[REDACTED]</span>
          <span className="role-card__trace">@trace.redact</span>
        </div>
      )}
    </Tag>
  );
}
