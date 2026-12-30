/** 原創人體動作示意圖（畫面方向：「左手」指畫面左邊那隻手） */
export type Glyph = 'neutral' | 'left' | 'right' | 'both' | 'out' | 'cross' | 'leanL' | 'leanR' | 'squat' | 'tap'

export function PoseGlyph({ g, size = 56, color = '#193E32', className = '' }: { g: Glyph; size?: number; color?: string; className?: string }) {
  const lean = g === 'leanL' ? -14 : g === 'leanR' ? 14 : 0
  const squat = g === 'squat'
  const hipY = squat ? 78 : 66
  // 手臂端點（相對於肩膀）
  const arm = (side: -1 | 1) => {
    const up = g === 'both' || (g === 'left' && side === -1) || (g === 'right' && side === 1) || (g === 'tap' && side === 1)
    if (g === 'out') return { e: [side * 14, 2], w: [side * 28, 0] }
    if (g === 'cross') return { e: [side * 8, 14], w: [-side * 8, 10] }
    if (g === 'tap' && up) return { e: [side * 12, -8], w: [side * 24, -16] }
    if (up) return { e: [side * 3, -14], w: [side * 4, -28] }
    if (squat) return { e: [side * 12, 6], w: [side * 20, 10] }
    return { e: [side * 4, 15], w: [side * 6, 29] }
  }
  const sx = 50
  const sy = squat ? 46 : 36
  const L = arm(-1)
  const R = arm(1)
  return (
    <svg viewBox="0 0 100 110" width={size} height={size * 1.1} className={className} aria-hidden>
      <g transform={`rotate(${lean} 50 ${hipY})`} stroke={color} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <circle cx={sx} cy={sy - 16} r="9" fill={color} stroke="none" />
        <line x1={sx} y1={sy - 4} x2={sx} y2={hipY} />
        <line x1={sx - 9} y1={sy} x2={sx + 9} y2={sy} />
        <polyline points={`${sx - 9},${sy} ${sx - 9 + L.e[0]},${sy + L.e[1]} ${sx - 9 + L.w[0]},${sy + L.w[1]}`} />
        <polyline points={`${sx + 9},${sy} ${sx + 9 + R.e[0]},${sy + R.e[1]} ${sx + 9 + R.w[0]},${sy + R.w[1]}`} />
        {squat ? (
          <>
            <polyline points={`${sx},${hipY} ${sx - 16},${hipY + 6} ${sx - 10},${hipY + 24}`} />
            <polyline points={`${sx},${hipY} ${sx + 16},${hipY + 6} ${sx + 10},${hipY + 24}`} />
          </>
        ) : (
          <>
            <line x1={sx} y1={hipY} x2={sx - 9} y2={hipY + 36} />
            <line x1={sx} y1={hipY} x2={sx + 9} y2={hipY + 36} />
          </>
        )}
      </g>
      {g === 'tap' && <circle cx="86" cy="12" r="9" fill="#FFD66B" stroke={color} strokeWidth="3" />}
    </svg>
  )
}

export const OPTION_GLYPHS: Glyph[] = ['left', 'right', 'both', 'out']
export const GLYPH_TEXT: Record<Glyph, string> = {
  neutral: '雙手放下',
  left: '舉起左手',
  right: '舉起右手',
  both: '雙手舉高',
  out: '雙手張開',
  cross: '雙手交叉胸前',
  leanL: '身體向左傾',
  leanR: '身體向右傾',
  squat: '輕輕蹲下',
  tap: '伸手碰答案',
}
