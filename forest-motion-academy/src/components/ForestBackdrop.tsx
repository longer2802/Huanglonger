/** 原創森林場景（純 SVG，柔和平面色塊＋陰影，避免大面積漸層） */
export function ForestBackdrop({ variant = 'day', className = '' }: { variant?: 'day' | 'lake' | 'cave' | 'night' | 'final'; className?: string }) {
  const sky = { day: '#CFEAF8', lake: '#BFE3F2', cave: '#5B4A44', night: '#263C5C', final: '#4B3A5E' }[variant]
  const far = { day: '#A9D79A', lake: '#9ECF9A', cave: '#4A3C37', night: '#2E5A4E', final: '#3A3252' }[variant]
  const mid = { day: '#82C86A', lake: '#79BD6A', cave: '#6B5A50', night: '#2B6A4E', final: '#463C66' }[variant]
  const near = { day: '#5FAE5C', lake: '#5AA65A', cave: '#7A6A5E', night: '#287653', final: '#2B5F4A' }[variant]
  return (
    <svg className={className} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="1600" height="900" fill={sky} />
      {variant === 'night' || variant === 'final'
        ? Array.from({ length: 40 }, (_, i) => <circle key={i} cx={(i * 397) % 1600} cy={(i * 131) % 420} r={(i % 3) + 1.5} fill="#FFF8E9" opacity={0.5 + (i % 4) * 0.12} />)
        : null}
      {variant === 'day' || variant === 'lake' ? (
        <>
          <circle cx="1320" cy="150" r="70" fill="#FFE59A" />
          <circle cx="1320" cy="150" r="98" fill="#FFE59A" opacity="0.35" />
          {[
            [0, 120, 1, 70],
            [1, 220, 0.8, 95],
            [2, 80, 0.65, 120],
          ].map(([k, y, s, d]) => (
            <g key={k} className="cloud" style={{ animationDuration: `${d}s`, animationDelay: `-${k * 30}s` }}>
              <g transform={`translate(0 ${y}) scale(${s})`}>
                <ellipse cx="0" cy="30" rx="90" ry="34" fill="#FFFFFF" />
                <ellipse cx="50" cy="10" rx="60" ry="40" fill="#FFFFFF" />
                <ellipse cx="-40" cy="16" rx="50" ry="32" fill="#FFFFFF" />
                <ellipse cx="0" cy="52" rx="96" ry="12" fill="#193E32" opacity="0.05" />
              </g>
            </g>
          ))}
        </>
      ) : null}
      {variant === 'night' && <circle cx="1280" cy="140" r="56" fill="#FFF3C4" />}
      <path d="M0 520 Q200 420 420 500 T860 480 T1300 470 T1600 500 V900 H0 Z" fill={far} />
      {/* 遠方樹林 */}
      {Array.from({ length: 16 }, (_, i) => {
        const x = 40 + i * 100 + ((i * 37) % 40)
        const h = 90 + ((i * 53) % 60)
        return (
          <g key={i}>
            <rect x={x - 5} y={500 - h * 0.25} width="10" height={h * 0.4} fill="#5B4636" opacity="0.6" />
            <ellipse cx={x} cy={500 - h * 0.55} rx={h * 0.32} ry={h * 0.5} fill={mid} />
            <ellipse cx={x - h * 0.08} cy={500 - h * 0.65} rx={h * 0.16} ry={h * 0.22} fill="#FFFFFF" opacity="0.12" />
          </g>
        )
      })}
      {variant === 'lake' && <ellipse cx="800" cy="700" rx="520" ry="90" fill="#83C9F4" />}
      <path d="M0 640 Q300 560 640 620 T1260 600 T1600 630 V900 H0 Z" fill={near} />
      {/* 森林小徑 */}
      {variant !== 'cave' && <path d="M700 900 Q760 760 820 700 Q860 660 900 660 Q880 700 900 760 Q940 840 1040 900 Z" fill="#E8D3A6" opacity="0.85" />}
      {/* 近景大樹 */}
      {[
        [110, 1],
        [1490, 1.15],
      ].map(([x, s]) => (
        <g key={x} transform={`translate(${x} 640) scale(${s})`}>
          <rect x="-16" y="-80" width="32" height="150" rx="10" fill="#8A5530" />
          <ellipse cx="0" cy="-150" rx="120" ry="110" fill="#3F9156" />
          <ellipse cx="-40" cy="-190" rx="70" ry="60" fill="#5FAE5C" />
          <ellipse cx="50" cy="-120" rx="60" ry="50" fill="#2F7A48" />
          <ellipse cx="-50" cy="-210" rx="28" ry="20" fill="#FFFFFF" opacity="0.14" />
        </g>
      ))}
      {/* 草叢 */}
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse key={i} cx={i * 140 + 60} cy={860 - (i % 3) * 14} rx="70" ry="26" fill={i % 2 ? '#4E9A4C' : '#5FAE5C'} />
      ))}
      {variant === 'cave' && <path d="M0 0 H1600 V160 Q1400 260 1200 180 Q1000 280 800 190 Q600 280 400 180 Q200 260 0 170 Z" fill="#3A2E2A" />}
    </svg>
  )
}
