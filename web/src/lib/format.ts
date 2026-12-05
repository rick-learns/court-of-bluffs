export const pct = (n: number, d: number): string => (d > 0 ? `${Math.round((n / d) * 100)}%` : "—");
export const ms = (n: number): string => `${Math.round(n)}ms`;
export const fixed1 = (n: number): string => (Math.round(n * 10) / 10).toFixed(1);

export const AGENT_SIGIL: Record<string, string> = {
  Human: "♛",
  CardCounter: "∑",
  Bluffer: "♣",
  Skeptic: "?",
  Opportunist: "✦",
  Llm: "λ",
};
