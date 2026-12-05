// Hand-drawn inline SVG art-deco crests, one per Court role (viewBox 0 0 100 100).
import type { JSX } from "react";
import type { Role } from "../types";

function star(cx: number, cy: number, outer: number, inner: number, points: number, rot = 0): string {
  const out: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = ((Math.PI * i) / points) + rot - Math.PI / 2;
    out.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return out.join(" ");
}

function Medallion({ fill, ring }: { fill: string; ring: string }) {
  return (
    <g>
      <circle cx="50" cy="50" r="44" fill="none" stroke={ring} strokeWidth="0.8" strokeDasharray="1.5 2.5" />
      <circle cx="50" cy="50" r="40" fill={fill} stroke={ring} strokeWidth="2" />
      <circle cx="50" cy="50" r="36.5" fill="none" stroke={ring} strokeWidth="0.6" opacity="0.7" />
    </g>
  );
}

function Duke() {
  return (
    <g>
      <Medallion fill="#3b1f5c" ring="#d4af37" />
      <polygon points={star(50, 50, 34, 30, 16)} fill="#5b2a86" opacity="0.55" />
      <polygon points="27,47 22,25 37,37 50,17 63,37 78,25 73,47" fill="#d4af37" stroke="#8a6a1c" strokeWidth="1" strokeLinejoin="round" />
      <polygon points="37,37 50,17 63,37 50,31" fill="#f1d77a" opacity="0.6" />
      <circle cx="22" cy="23" r="3" fill="#f1d77a" stroke="#8a6a1c" strokeWidth="0.8" />
      <circle cx="50" cy="15" r="3.6" fill="#f1d77a" stroke="#8a6a1c" strokeWidth="0.8" />
      <circle cx="78" cy="23" r="3" fill="#f1d77a" stroke="#8a6a1c" strokeWidth="0.8" />
      <rect x="26" y="46" width="48" height="9" rx="1.5" fill="#c59b38" stroke="#8a6a1c" strokeWidth="1" />
      <circle cx="36" cy="50.5" r="2.2" fill="#b91c1c" />
      <rect x="47.6" y="48.1" width="4.8" height="4.8" transform="rotate(45 50 50.5)" fill="#7c3aed" />
      <circle cx="64" cy="50.5" r="2.2" fill="#b91c1c" />
      {[33, 50, 67].map((x, i) => (
        <g key={x} transform={`translate(${x} ${71 - (i === 1 ? 2 : 0)})`}>
          <circle r="8" fill="#d4af37" stroke="#8a6a1c" strokeWidth="1.2" />
          <circle r="5.6" fill="none" stroke="#8a6a1c" strokeWidth="0.7" />
          <polygon points={star(0, 0, 3.4, 1.3, 4)} fill="#8a6a1c" />
        </g>
      ))}
    </g>
  );
}

function Dagger({ angle }: { angle: number }) {
  return (
    <g transform={`translate(50 50) rotate(${angle})`}>
      <polygon points="0,-38 4.6,-9 0,-6 -4.6,-9" fill="url(#cb-steel)" stroke="#3a3a3a" strokeWidth="0.6" />
      <line x1="0" y1="-34" x2="0" y2="-9" stroke="#6b7280" strokeWidth="0.7" />
      <rect x="-12" y="-8" width="24" height="4" rx="2" fill="#d4af37" stroke="#8a6a1c" strokeWidth="0.6" />
      <circle cx="-12" cy="-6" r="2.2" fill="#d4af37" />
      <circle cx="12" cy="-6" r="2.2" fill="#d4af37" />
      <rect x="-2.6" y="-4" width="5.2" height="15" rx="1.2" fill="#3b0d0d" stroke="#b91c1c" strokeWidth="0.6" />
      <line x1="-2.6" y1="0" x2="2.6" y2="2" stroke="#b91c1c" strokeWidth="0.6" />
      <line x1="-2.6" y1="4" x2="2.6" y2="6" stroke="#b91c1c" strokeWidth="0.6" />
      <circle cx="0" cy="13.5" r="3.4" fill="#d4af37" stroke="#8a6a1c" strokeWidth="0.6" />
    </g>
  );
}

function Assassin() {
  return (
    <g>
      <Medallion fill="#151112" ring="#b91c1c" />
      <polygon points={star(50, 50, 35, 14, 8, Math.PI / 8)} fill="#2a0f12" />
      <circle cx="50" cy="50" r="27" fill="none" stroke="#b91c1c" strokeWidth="0.8" strokeDasharray="3 2" opacity="0.8" />
      <Dagger angle={-38} />
      <Dagger angle={38} />
      <path d="M50,70 C47,75 46,78 50,81 C54,78 53,75 50,70 Z" fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.6" />
    </g>
  );
}

function Captain() {
  return (
    <g>
      <Medallion fill="#14306b" ring="#c59b38" />
      <polygon points={star(50, 50, 34, 5, 4, Math.PI / 4)} fill="#c59b38" opacity="0.45" />
      <polygon points={star(50, 50, 37, 6, 4)} fill="#e8d7a6" opacity="0.85" stroke="#8a6a1c" strokeWidth="0.5" />
      <polygon points="50,13 53,44 50,50" fill="#c59b38" opacity="0.9" />
      <polygon points="87,50 56,53 50,50" fill="#c59b38" opacity="0.9" />
      <polygon points="50,87 47,56 50,50" fill="#c59b38" opacity="0.9" />
      <polygon points="13,50 44,47 50,50" fill="#c59b38" opacity="0.9" />
      <circle cx="50" cy="50" r="22" fill="#1e4fa3" stroke="#c59b38" strokeWidth="1.4" />
      <g stroke="#f5efe0" strokeWidth="3.2" fill="none" strokeLinecap="round">
        <circle cx="50" cy="35" r="3.6" strokeWidth="2.2" />
        <line x1="50" y1="39" x2="50" y2="66" />
        <line x1="42" y1="44" x2="58" y2="44" strokeWidth="2.6" />
        <path d="M35,57 Q37,68 50,67 Q63,68 65,57" />
      </g>
      <polygon points="31,59 35,52 39,58" fill="#f5efe0" />
      <polygon points="69,59 65,52 61,58" fill="#f5efe0" />
    </g>
  );
}

const MASK = "M-20,0 C-21,-10 -9,-13 0,-6 C9,-13 21,-10 20,0 C19,8 9,12 0,6 C-9,12 -19,8 -20,0 Z";

function Mask({ x, y, rot, fill, trim }: { x: number; y: number; rot: number; fill: string; trim: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <path d={MASK} fill={fill} stroke={trim} strokeWidth="1.2" />
      <ellipse cx="-9" cy="-0.5" rx="5" ry="3" fill="#0b2a20" />
      <ellipse cx="9" cy="-0.5" rx="5" ry="3" fill="#0b2a20" />
      <path d="M-17,-5 C-12,-9 -6,-8 -3,-5" stroke={trim} strokeWidth="0.8" fill="none" />
      <path d="M17,-5 C12,-9 6,-8 3,-5" stroke={trim} strokeWidth="0.8" fill="none" />
      <path d="M14,-8 C20,-22 30,-26 34,-30 C28,-20 24,-14 17,-6 Z" fill={trim} opacity="0.85" />
    </g>
  );
}

function Ambassador() {
  return (
    <g>
      <Medallion fill="#0b4d39" ring="#d4af37" />
      <polygon points={star(50, 50, 34, 29, 12)} fill="#0f6b4f" opacity="0.6" />
      <g>
        <rect x="27" y="63" width="46" height="13" fill="#f5efe0" stroke="#8a6a1c" strokeWidth="0.8" />
        <circle cx="27" cy="69.5" r="6.5" fill="#e6dcc3" stroke="#8a6a1c" strokeWidth="0.8" />
        <circle cx="73" cy="69.5" r="6.5" fill="#e6dcc3" stroke="#8a6a1c" strokeWidth="0.8" />
        <circle cx="27" cy="69.5" r="2.4" fill="none" stroke="#8a6a1c" strokeWidth="0.7" />
        <circle cx="73" cy="69.5" r="2.4" fill="none" stroke="#8a6a1c" strokeWidth="0.7" />
        <line x1="36" y1="67" x2="64" y2="67" stroke="#8a6a1c" strokeWidth="0.6" />
        <line x1="36" y1="70" x2="60" y2="70" stroke="#8a6a1c" strokeWidth="0.6" />
        <line x1="36" y1="73" x2="56" y2="73" stroke="#8a6a1c" strokeWidth="0.6" />
        <circle cx="62" cy="73" r="2.6" fill="#b91c1c" />
      </g>
      <Mask x={41} y={45} rot={-14} fill="#d4af37" trim="#f1d77a" />
      <Mask x={60} y={40} rot={12} fill="#f5efe0" trim="#d4af37" />
    </g>
  );
}

function Contessa() {
  const petals = [0, 72, 144, 216, 288];
  return (
    <g>
      <Medallion fill="#3d0a17" ring="#d4af37" />
      <path
        d="M50,15 L77,23 L75,51 C73,67 61,77 50,84 C39,77 27,67 25,51 L23,23 Z"
        fill="#9f1239"
        stroke="#d4af37"
        strokeWidth="1.8"
      />
      <path d="M50,20 L72,27 L70,51 C68,64 59,72 50,78 C41,72 32,64 30,51 L28,27 Z" fill="none" stroke="#f5efe0" strokeWidth="0.6" opacity="0.6" />
      <path d="M50,56 C49,63 51,70 50,79" stroke="#1f4d2b" strokeWidth="2.2" fill="none" />
      <polygon points="49.4,62 45.5,60.5 49.2,59" fill="#1f4d2b" />
      <polygon points="50.6,68 54.5,66.5 50.8,65" fill="#1f4d2b" />
      <polygon points="49.5,74 45.8,73 49.4,71.4" fill="#1f4d2b" />
      <path d="M50,66 C55,62 61,63 63,66 C59,69 54,69 50,66 Z" fill="#2f6b3b" />
      <g transform="translate(50 42)">
        {petals.map((a) => (
          <ellipse key={a} cx="0" cy="-8" rx="7.5" ry="10" transform={`rotate(${a})`} fill="#f5efe0" stroke="#be123c" strokeWidth="0.8" />
        ))}
        <circle r="8.5" fill="#fde7ea" stroke="#be123c" strokeWidth="0.9" />
        <path d="M0,0 C3,-1 3,-4 0,-5 C-4,-5 -5,-1 -3,2 C-1,5 4,5 6,1" fill="none" stroke="#be123c" strokeWidth="1" />
      </g>
    </g>
  );
}

const CRESTS: Record<Role, () => JSX.Element> = { Duke, Assassin, Captain, Ambassador, Contessa };

export function RoleCrest({ role, className }: { role: Role; className?: string }) {
  const Crest = CRESTS[role];
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="cb-steel" x1="0" x2="1">
          <stop offset="0" stopColor="#f3f4f6" />
          <stop offset="0.5" stopColor="#c7ccd3" />
          <stop offset="1" stopColor="#7b828c" />
        </linearGradient>
      </defs>
      <Crest />
    </svg>
  );
}

/** Art-deco sunburst card back with the @trace.redact watermark. */
export function CardBackArt({ className }: { className?: string }) {
  const rays = Array.from({ length: 36 }, (_, i) => i * 10);
  return (
    <svg className={className} viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="cb-back" cx="50%" cy="50%" r="70%">
          <stop offset="0" stopColor="#123a30" />
          <stop offset="1" stopColor="#060d0b" />
        </radialGradient>
      </defs>
      <rect width="100" height="150" fill="url(#cb-back)" />
      <g transform="translate(50 75)" opacity="0.55">
        {rays.map((a) => (
          <polygon key={a} points="0,0 -1.6,-90 1.6,-90" fill={a % 20 === 0 ? "#d4af37" : "#8a6a1c"} transform={`rotate(${a})`} opacity={a % 20 === 0 ? 0.5 : 0.28} />
        ))}
      </g>
      <g fill="none" stroke="#d4af37" strokeWidth="0.7">
        <rect x="6" y="6" width="88" height="138" rx="3" />
        <rect x="9" y="9" width="82" height="132" rx="2" opacity="0.5" />
        <polygon points="50,30 78,75 50,120 22,75" />
        <polygon points="50,40 70,75 50,110 30,75" opacity="0.6" />
        <circle cx="50" cy="75" r="15" />
        <path d="M6,22 L22,6 M78,6 L94,22 M6,128 L22,144 M78,144 L94,128" />
      </g>
      <g transform="translate(50 75)">
        <path d={MASK} transform="scale(0.55)" fill="#d4af37" />
        <ellipse cx="-5" cy="-0.3" rx="2.8" ry="1.7" fill="#0b1f19" />
        <ellipse cx="5" cy="-0.3" rx="2.8" ry="1.7" fill="#0b1f19" />
      </g>
    </svg>
  );
}

/** Small brass emblem for the command bar. */
export function CourtEmblem({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={star(50, 50, 48, 38, 12)} fill="#1a1608" stroke="#d4af37" strokeWidth="2" />
      <circle cx="50" cy="50" r="30" fill="#0d211b" stroke="#d4af37" strokeWidth="1.5" />
      <path d={MASK} transform="translate(50 54) scale(1.05)" fill="#d4af37" />
      <ellipse cx="40.5" cy="53.5" rx="5" ry="3" fill="#0d211b" />
      <ellipse cx="59.5" cy="53.5" rx="5" ry="3" fill="#0d211b" />
      <polygon points="38,36 42,26 46,33 50,22 54,33 58,26 62,36" fill="#d4af37" />
    </svg>
  );
}
