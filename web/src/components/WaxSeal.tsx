import type { Seal } from "../lib/scene";

export function WaxSeal({ seal }: { seal: Seal }) {
  return <span className={`wax-seal wax-seal--${seal.tone}`}>{seal.label}</span>;
}
