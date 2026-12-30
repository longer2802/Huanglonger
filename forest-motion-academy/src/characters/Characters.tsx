import type { JSX } from 'react'

/**
 * 原創森林角色（SVG）。之後要換成正式品牌 IP，只需要在 CHARACTERS 註冊表中替換 render 函式
 * 或改成 <img src="/characters/xxx.svg">，其他畫面不用修改。
 */
export type CharacterId = 'bear' | 'owl' | 'squirrel' | 'fox' | 'frog' | 'parrot'
export type Mood = 'idle' | 'wave' | 'cheer' | 'encourage' | 'victory'

export interface CharacterDef {
  id: CharacterId
  name: string
  role: string
  subject: string | null
  color: string
  render: (p: { waving: boolean }) => JSX.Element
}

const INK = '#193E32'

/** 共用的眼睛（會眨眼） */
const Eyes = ({ x1, x2, y, r = 6 }: { x1: number; x2: number; y: number; r?: number }) => (
  <g className="eyes">
    <ellipse cx={x1} cy={y} rx={r} ry={r * 1.15} fill={INK} />
    <ellipse cx={x2} cy={y} rx={r} ry={r * 1.15} fill={INK} />
    <circle cx={x1 + r * 0.35} cy={y - r * 0.45} r={r * 0.35} fill="#fff" />
    <circle cx={x2 + r * 0.35} cy={y - r * 0.45} r={r * 0.35} fill="#fff" />
  </g>
)

const Shadow = () => <ellipse cx="100" cy="212" rx="58" ry="7" fill={INK} opacity="0.12" />

function Bear({ waving }: { waving: boolean }) {
  return (
    <>
      <Shadow />
      <defs>
        <radialGradient id="bearBody" cx="40%" cy="30%" r="75%">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E4DED2" />
        </radialGradient>
      </defs>
      {/* 身體 */}
      <ellipse cx="100" cy="160" rx="52" ry="50" fill="url(#bearBody)" />
      <ellipse cx="100" cy="168" rx="30" ry="28" fill="#F7F3EA" />
      {/* 腳 */}
      <ellipse cx="74" cy="205" rx="18" ry="9" fill="#E9E3D7" />
      <ellipse cx="126" cy="205" rx="18" ry="9" fill="#E9E3D7" />
      {/* 左手 */}
      <ellipse cx="54" cy="160" rx="13" ry="24" fill="#EDE7DB" transform="rotate(18 54 160)" />
      {/* 右手（揮手） */}
      <g className={waving ? 'arm-wave' : undefined}>
        <ellipse cx="148" cy="138" rx="13" ry="25" fill="#EDE7DB" transform="rotate(-35 148 138)" />
      </g>
      {/* 頭 */}
      <circle cx="62" cy="52" r="17" fill="#EDE7DB" />
      <circle cx="138" cy="52" r="17" fill="#EDE7DB" />
      <circle cx="62" cy="52" r="8" fill="#F6C9C0" />
      <circle cx="138" cy="52" r="8" fill="#F6C9C0" />
      <ellipse cx="100" cy="80" rx="50" ry="45" fill="url(#bearBody)" />
      <ellipse cx="100" cy="96" rx="22" ry="16" fill="#F7F1E5" />
      <ellipse cx="100" cy="89" rx="8" ry="6" fill={INK} />
      <path d="M92 101 Q100 108 108 101" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Eyes x1={80} x2={120} y={76} />
      <ellipse cx="70" cy="94" rx="7" ry="4" fill="#FFB4A6" opacity="0.6" />
      <ellipse cx="130" cy="94" rx="7" ry="4" fill="#FFB4A6" opacity="0.6" />
      {/* 森林綠領巾 */}
      <path d="M58 118 Q100 136 142 118 L144 130 Q100 150 56 130 Z" fill="#287653" />
      <path d="M116 132 L132 168 L118 164 L110 136 Z" fill="#1F5F42" />
      <circle cx="113" cy="134" r="5" fill="#FFD66B" />
    </>
  )
}

function Owl({ waving }: { waving: boolean }) {
  return (
    <>
      <Shadow />
      <path d="M58 60 L66 30 L82 50 Z" fill="#7A5A3C" />
      <path d="M142 60 L134 30 L118 50 Z" fill="#7A5A3C" />
      <ellipse cx="100" cy="128" rx="62" ry="80" fill="#8E6B48" />
      <ellipse cx="100" cy="150" rx="40" ry="52" fill="#E9D6B5" />
      {[0, 1, 2].map((r) =>
        [-1, 0, 1].map((c) => <path key={`${r}${c}`} d={`M${100 + c * 18 - 7} ${132 + r * 18} q7 7 14 0`} stroke="#C7A979" strokeWidth="3" fill="none" strokeLinecap="round" />),
      )}
      <g className={waving ? 'arm-wave' : undefined}>
        <path d="M156 110 Q182 130 168 168 Q154 150 148 128 Z" fill="#7A5A3C" />
      </g>
      <path d="M44 110 Q18 130 32 168 Q46 150 52 128 Z" fill="#7A5A3C" />
      <circle cx="78" cy="82" r="22" fill="#FFF8E9" stroke="#C7A979" strokeWidth="4" />
      <circle cx="122" cy="82" r="22" fill="#FFF8E9" stroke="#C7A979" strokeWidth="4" />
      <Eyes x1={78} x2={122} y={84} r={8} />
      <path d="M92 100 L108 100 L100 114 Z" fill="#F0A23B" />
      {/* 小書本 */}
      <rect x="70" y="176" width="60" height="26" rx="4" fill="#287653" />
      <rect x="99" y="176" width="2" height="26" fill="#1C5A3E" />
      <path d="M76 184 h18 M106 184 h18 M76 192 h14 M106 192 h14" stroke="#FFF8E9" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="80" cy="206" rx="12" ry="5" fill="#F0A23B" />
      <ellipse cx="120" cy="206" rx="12" ry="5" fill="#F0A23B" />
    </>
  )
}

function Squirrel({ waving }: { waving: boolean }) {
  return (
    <>
      <Shadow />
      {/* 大尾巴 */}
      <path d="M140 190 Q200 170 186 100 Q176 40 128 54 Q160 80 150 120 Q140 160 120 180 Z" fill="#B8642E" />
      <path d="M150 170 Q186 150 178 104 Q170 70 146 66 Q164 92 158 124 Z" fill="#D88A4E" />
      <ellipse cx="92" cy="156" rx="44" ry="50" fill="#C9773A" />
      <ellipse cx="92" cy="166" rx="26" ry="32" fill="#F6E3C6" />
      <path d="M62 52 L66 26 L84 46 Z" fill="#B8642E" />
      <path d="M122 52 L118 26 L100 46 Z" fill="#B8642E" />
      <circle cx="92" cy="82" r="40" fill="#C9773A" />
      <ellipse cx="92" cy="98" rx="24" ry="17" fill="#F6E3C6" />
      <Eyes x1={76} x2={108} y={78} />
      <ellipse cx="92" cy="92" rx="6" ry="4.5" fill={INK} />
      <path d="M86 100 Q92 106 98 100" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <rect x="88" y="102" width="8" height="7" rx="2" fill="#fff" />
      <ellipse cx="64" cy="96" rx="6" ry="4" fill="#FF9D85" opacity="0.6" />
      <ellipse cx="120" cy="96" rx="6" ry="4" fill="#FF9D85" opacity="0.6" />
      {/* 橡果 */}
      <g className={waving ? 'arm-wave' : undefined}>
        <ellipse cx="128" cy="136" rx="10" ry="20" fill="#B8642E" transform="rotate(-40 128 136)" />
        <ellipse cx="140" cy="118" rx="11" ry="13" fill="#9C6B3C" />
        <path d="M128 112 Q140 100 152 112 Z" fill="#6E4524" />
      </g>
      <ellipse cx="62" cy="150" rx="10" ry="18" fill="#B8642E" transform="rotate(20 62 150)" />
      <ellipse cx="74" cy="204" rx="15" ry="7" fill="#A85A28" />
      <ellipse cx="112" cy="204" rx="15" ry="7" fill="#A85A28" />
    </>
  )
}

function Fox({ waving }: { waving: boolean }) {
  return (
    <>
      <Shadow />
      <path d="M134 188 Q196 182 184 128 Q172 160 138 160 Z" fill="#E5793A" />
      <path d="M176 140 Q190 150 184 128 Q178 136 170 140 Z" fill="#FFF8E9" />
      <ellipse cx="98" cy="160" rx="44" ry="46" fill="#E5793A" />
      <path d="M70 140 Q98 210 126 140 Q98 160 70 140 Z" fill="#FFF8E9" />
      <path d="M54 66 L58 18 L92 50 Z" fill="#E5793A" />
      <path d="M142 66 L138 18 L104 50 Z" fill="#E5793A" />
      <path d="M62 56 L64 32 L82 50 Z" fill="#7A3B1C" />
      <path d="M134 56 L132 32 L114 50 Z" fill="#7A3B1C" />
      <path d="M52 76 Q98 34 144 76 Q140 112 98 124 Q56 112 52 76 Z" fill="#E5793A" />
      <path d="M62 88 Q98 140 134 88 Q120 112 98 120 Q76 112 62 88 Z" fill="#FFF8E9" />
      <Eyes x1={80} x2={116} y={80} />
      <ellipse cx="98" cy="104" rx="7" ry="5" fill={INK} />
      {/* 探險地圖 */}
      <g className={waving ? 'arm-wave' : undefined}>
        <ellipse cx="142" cy="140" rx="11" ry="22" fill="#D46A2E" transform="rotate(-38 142 140)" />
        <rect x="140" y="104" width="34" height="26" rx="3" fill="#FFF3D6" stroke="#B97A48" strokeWidth="2" transform="rotate(-10 157 117)" />
        <path d="M146 116 q8 -6 14 2 t12 -2" stroke="#287653" strokeWidth="2" fill="none" transform="rotate(-10 157 117)" />
      </g>
      <ellipse cx="58" cy="152" rx="10" ry="20" fill="#D46A2E" transform="rotate(22 58 152)" />
      <ellipse cx="78" cy="204" rx="14" ry="7" fill="#7A3B1C" />
      <ellipse cx="118" cy="204" rx="14" ry="7" fill="#7A3B1C" />
    </>
  )
}

function Frog({ waving }: { waving: boolean }) {
  return (
    <>
      <Shadow />
      <ellipse cx="100" cy="156" rx="58" ry="50" fill="#5FAE5C" />
      <ellipse cx="100" cy="168" rx="38" ry="32" fill="#D8EFB8" />
      <ellipse cx="100" cy="96" rx="60" ry="40" fill="#6BB86A" />
      <circle cx="70" cy="62" r="24" fill="#6BB86A" />
      <circle cx="130" cy="62" r="24" fill="#6BB86A" />
      <circle cx="70" cy="62" r="15" fill="#FFFDF5" />
      <circle cx="130" cy="62" r="15" fill="#FFFDF5" />
      <Eyes x1={70} x2={130} y={64} r={7} />
      <path d="M66 104 Q100 128 134 104" stroke={INK} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <ellipse cx="58" cy="104" rx="8" ry="5" fill="#FF9D85" opacity="0.55" />
      <ellipse cx="142" cy="104" rx="8" ry="5" fill="#FF9D85" opacity="0.55" />
      {/* 放大鏡 */}
      <g className={waving ? 'arm-wave' : undefined}>
        <ellipse cx="150" cy="140" rx="11" ry="22" fill="#5FAE5C" transform="rotate(-40 150 140)" />
        <rect x="160" y="108" width="6" height="26" rx="3" fill="#B97A48" transform="rotate(30 163 121)" />
        <circle cx="170" cy="100" r="15" fill="#BFE3F7" fillOpacity="0.7" stroke="#193E32" strokeWidth="4" />
      </g>
      <ellipse cx="50" cy="152" rx="10" ry="20" fill="#5FAE5C" transform="rotate(25 50 152)" />
      <ellipse cx="72" cy="204" rx="20" ry="8" fill="#4E9A4C" />
      <ellipse cx="128" cy="204" rx="20" ry="8" fill="#4E9A4C" />
    </>
  )
}

function Parrot({ waving }: { waving: boolean }) {
  return (
    <>
      <Shadow />
      <path d="M96 196 L84 216 L100 206 L116 216 L104 196 Z" fill="#3E9FE0" />
      <ellipse cx="100" cy="146" rx="46" ry="58" fill="#E85B4A" />
      <ellipse cx="100" cy="160" rx="28" ry="38" fill="#FFB36B" />
      <circle cx="100" cy="76" r="42" fill="#E85B4A" />
      <path d="M86 30 Q92 12 104 24 Q110 10 118 30" fill="#FFD66B" />
      <circle cx="86" cy="72" r="13" fill="#FFF8E9" />
      <circle cx="120" cy="72" r="13" fill="#FFF8E9" />
      <Eyes x1={86} x2={120} y={73} r={6} />
      <path d="M96 86 Q118 86 116 106 Q108 98 98 100 Z" fill="#FFD66B" stroke="#C99A2C" strokeWidth="2" />
      <path d="M58 120 Q34 160 62 192 Q74 160 72 130 Z" fill="#46A86C" />
      <g className={waving ? 'arm-wave' : undefined}>
        <path d="M142 120 Q170 150 160 190 Q130 166 128 130 Z" fill="#46A86C" />
      </g>
      {/* ABC 對話框 */}
      <g transform="translate(138 18)">
        <rect width="52" height="30" rx="12" fill="#FFFDF7" stroke="#287653" strokeWidth="2.5" />
        <path d="M10 30 L6 40 L20 30 Z" fill="#FFFDF7" stroke="#287653" strokeWidth="2.5" strokeLinejoin="round" />
        <text x="26" y="21" textAnchor="middle" fontSize="15" fontWeight="800" fill="#287653" fontFamily="system-ui">ABC</text>
      </g>
      <ellipse cx="86" cy="206" rx="10" ry="5" fill="#C99A2C" />
      <ellipse cx="114" cy="206" rx="10" ry="5" fill="#C99A2C" />
    </>
  )
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  bear: { id: 'bear', name: '艾格熊', role: '遊戲主持人', subject: null, color: '#287653', render: Bear },
  owl: { id: 'owl', name: '智慧貓頭鷹', role: '國語老師', subject: 'chinese', color: '#8E6B48', render: Owl },
  squirrel: { id: 'squirrel', name: '算數松鼠', role: '數學老師', subject: 'math', color: '#C9773A', render: Squirrel },
  fox: { id: 'fox', name: '探險狐狸', role: '社會老師', subject: 'social', color: '#E5793A', render: Fox },
  frog: { id: 'frog', name: '科學青蛙', role: '自然老師', subject: 'science', color: '#5FAE5C', render: Frog },
  parrot: { id: 'parrot', name: '英語鸚鵡', role: '英文老師', subject: 'english', color: '#E85B4A', render: Parrot },
}

export function characterForSubject(subject: string): CharacterId {
  if (subject === 'life') return 'frog'
  return (Object.values(CHARACTERS).find((c) => c.subject === subject)?.id ?? 'bear') as CharacterId
}

export function Character({ id, mood = 'idle', size = 160, className = '' }: { id: CharacterId; mood?: Mood; size?: number; className?: string }) {
  const def = CHARACTERS[id] ?? CHARACTERS.bear
  const anim = mood === 'cheer' ? 'char-cheer' : mood === 'encourage' ? 'char-encourage' : mood === 'victory' ? 'char-victory' : 'char-idle'
  return (
    <svg viewBox="0 0 200 220" width={size} height={size * 1.1} className={className} role="img" aria-label={`${def.name}（${def.role}）`}>
      <g key={mood} className={anim}>
        {def.render({ waving: mood === 'wave' || mood === 'victory' })}
      </g>
    </svg>
  )
}
