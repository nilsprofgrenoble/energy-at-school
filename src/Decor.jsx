// Décors communs des ateliers Energy@School : paillasse, métal, eau, verre, cadrans. Chaque <svg> qui les utilise inclut <DefsEnergie/>.
export const DefsEnergie = () => (
  <defs>
    <linearGradient id="ee-mur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fffaf3"/><stop offset="1" stopColor="#f1e6d6"/></linearGradient>
    <linearGradient id="ee-bois" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ecd3a0"/><stop offset="1" stopColor="#c49a5c"/></linearGradient>
    <linearGradient id="ee-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f1f5f9"/><stop offset="0.5" stopColor="#cbd5e1"/><stop offset="1" stopColor="#8b9bb0"/></linearGradient>
    <linearGradient id="ee-metal-h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8b9bb0"/><stop offset="0.35" stopColor="#f1f5f9"/><stop offset="1" stopColor="#7b8aa0"/></linearGradient>
    <linearGradient id="ee-eau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe3ff"/><stop offset="1" stopColor="#4aa3e8"/></linearGradient>
    <linearGradient id="ee-eau-fonce" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7cc0f5"/><stop offset="1" stopColor="#1d6fc0"/></linearGradient>
    <linearGradient id="ee-verre" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0.8"/><stop offset="0.35" stopColor="#fff" stopOpacity="0.1"/><stop offset="1" stopColor="#64748b" stopOpacity="0.22"/></linearGradient>
    <linearGradient id="ee-rouge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fca5a5"/><stop offset="1" stopColor="#b91c1c"/></linearGradient>
    <linearGradient id="ee-bleu" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c7d2fe"/><stop offset="1" stopColor="#6366f1"/></linearGradient>
    <linearGradient id="ee-vert" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#bbf7d0"/><stop offset="1" stopColor="#16a34a"/></linearGradient>
    <linearGradient id="ee-ecran" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1e293b"/><stop offset="1" stopColor="#020617"/></linearGradient>
    <radialGradient id="ee-bille" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#fff"/><stop offset="0.5" stopColor="#cbd5e1"/><stop offset="1" stopColor="#64748b"/></radialGradient>
    <radialGradient id="ee-cadran" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stopColor="#fff"/><stop offset="1" stopColor="#e2e8f0"/></radialGradient>
    <radialGradient id="ee-ombre"><stop offset="0" stopColor="#0f172a" stopOpacity="0.35"/><stop offset="1" stopColor="#0f172a" stopOpacity="0"/></radialGradient>
  </defs>);
// Fond de laboratoire : mur et paillasse en bois (ySol = haut de la paillasse).
export const FondLabo = ({ W, H, ySol }) => (
  <g>
    <rect x="0" y="0" width={W} height={H} fill="url(#ee-mur)"/>
    <rect x="0" y={ySol} width={W} height={H - ySol} fill="url(#ee-bois)"/>
    <rect x="0" y={ySol} width={W} height="4" fill="#8a6430" opacity="0.45"/>
  </g>);
export const Ombre = ({ cx, cy, rx = 40, ry = 6 }) => <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#ee-ombre)"/>;
// Cadran de manomètre : aiguille à `angle` (radians, 0 = vers le haut).
export function Cadran({ cx, cy, r = 24, angle = 0, graduations = 9 }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r + 4} fill="url(#ee-metal)" stroke="#475569" strokeWidth="1.5"/>
      <circle cx={cx} cy={cy} r={r} fill="url(#ee-cadran)" stroke="#64748b" strokeWidth="1"/>
      {Array.from({ length: graduations }, (_, k) => { const a = (-120 + 240 * k / (graduations - 1)) * Math.PI / 180; return <line key={k} x1={cx + (r - 6) * Math.sin(a)} y1={cy - (r - 6) * Math.cos(a)} x2={cx + (r - 2) * Math.sin(a)} y2={cy - (r - 2) * Math.cos(a)} stroke="#334155" strokeWidth="1.5"/>; })}
      <line x1={cx} y1={cy} x2={cx + (r - 6) * Math.sin(angle)} y2={cy - (r - 6) * Math.cos(angle)} stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round"/>
      <circle cx={cx} cy={cy} r="3" fill="#0f172a"/>
      <path d={`M ${cx - r + 4} ${cy - 4} A ${r - 4} ${r - 4} 0 0 1 ${cx + 4} ${cy - r + 4}`} fill="none" stroke="#fff" strokeWidth="3" opacity="0.6" strokeLinecap="round"/>
    </g>);
}
