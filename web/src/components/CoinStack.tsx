// Stacked gold coin indicator with a tabular count and a turn delta badge.
interface CoinStackProps {
  coins: number;
  delta?: number;
  compact?: boolean;
}

export function CoinStack({ coins, delta = 0, compact }: CoinStackProps) {
  const shown = Math.min(coins, compact ? 8 : 12);
  return (
    <div className={`coin-stack${compact ? " coin-stack--compact" : ""}`} aria-label={`${coins} coins`}>
      <div className="coin-stack__pile" aria-hidden="true">
        {Array.from({ length: shown }, (_, i) => (
          <span key={i} className="coin-stack__coin" style={{ bottom: `${i * 3}px` }} />
        ))}
      </div>
      <span className="coin-stack__count">{coins}</span>
      {delta !== 0 && (
        <span key={`${coins}:${delta}`} className={`coin-stack__delta ${delta > 0 ? "is-up" : "is-down"}`}>
          {delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}
        </span>
      )}
    </div>
  );
}
