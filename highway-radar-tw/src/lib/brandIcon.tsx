/** 國道先知品牌圖示：深海軍藍底、高速公路綠盾牌、雷達弧線與道路（純圖形，不含文字） */
export function BrandIcon({ size }: { size: number }) {
  const s = size
  return (
    <div style={{ width: s, height: s, display: 'flex', background: '#102A43', alignItems: 'center', justifyContent: 'center' }}>
      <svg width={s * 0.78} height={s * 0.78} viewBox="0 0 100 100">
        <path d="M50 6 C66 6 82 10 88 14 C90 40 84 70 50 94 C16 70 10 40 12 14 C18 10 34 6 50 6 Z" fill="#087F5B" stroke="#FFFFFF" strokeWidth="4" />
        <path d="M40 86 L46 40 M60 86 L54 40" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
        <path d="M50 80 L50 72 M50 64 L50 56 M50 48 L50 42" stroke="#EAB308" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M30 34 A24 24 0 0 1 70 34" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <path d="M38 30 A14 14 0 0 1 62 30" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <circle cx="50" cy="28" r="4" fill="#FFFFFF" />
      </svg>
    </div>
  )
}
