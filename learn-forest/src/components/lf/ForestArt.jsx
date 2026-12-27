// 學習森林：依完成訂正題數成長（原創 SVG）
const G = 'hsl(156 40% 34%)', G2 = 'hsl(156 40% 46%)', INK = 'hsl(156 26% 19%)', TRUNK = 'hsl(28 40% 38%)'
function Tree({ x, s = 1, color = G }) {
  return (
    <g transform={`translate(${x} 0) scale(${s})`} style={{ transformOrigin: `${x}px 150px` }}>
      <rect x="-5" y="104" width="10" height="46" rx="4" fill={TRUNK} />
      <circle cx="0" cy="92" r="30" fill={color} />
      <circle cx="-18" cy="104" r="18" fill={color} />
      <circle cx="18" cy="104" r="18" fill={color} />
    </g>
  )
}
export default function ForestArt({ stage, className = '' }) {
  return (
    <svg viewBox="0 0 320 170" className={className} role="img" aria-label="學習森林插畫">
      <ellipse cx="160" cy="152" rx="150" ry="14" fill="hsl(41 89% 69% / 0.45)" />
      <circle cx="268" cy="34" r="16" fill="hsl(41 89% 69%)" />
      {!stage && <g><ellipse cx="160" cy="146" rx="10" ry="6" fill={TRUNK} /><path d="M160 140v-6" stroke={INK} strokeWidth="2" strokeLinecap="round" /></g>}
      {stage === 'seed' && <g><ellipse cx="160" cy="144" rx="12" ry="8" fill={TRUNK} /><path d="M160 136c0-8 6-12 12-12-1 7-6 11-12 12z" fill={G2} /></g>}
      {stage === 'sprout' && <g stroke={INK} strokeWidth="2"><path d="M160 150v-30" stroke={G} strokeWidth="4" strokeLinecap="round" /><path d="M160 126c-14 0-22-8-22-18 12 0 22 6 22 18zM160 120c12-2 20-10 20-20-12 0-20 8-20 20z" fill={G2} /></g>}
      {stage === 'sapling' && <Tree x={160} s={0.75} color={G2} />}
      {stage === 'tree' && <Tree x={160} s={1.05} />}
      {stage === 'forest' && <g><Tree x={90} s={0.8} color={G2} /><Tree x={160} s={1.05} /><Tree x={232} s={0.85} color={G2} /><Tree x={124} s={0.55} /><Tree x={200} s={0.6} color={G2} /></g>}
    </svg>
  )
}
