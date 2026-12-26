/** 品牌標誌：家（屋頂）＋ 愛心 ＋ 一雙承接的手 */
export function Logo({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role="img" aria-label="長輩安心照護管家">
      <rect width="64" height="64" rx="18" fill="#246B5A" />
      <path d="M15.5 29.5 32 16l16.5 13.5" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 44.5c-9.6-6.2-10.8-13.4-5.8-14.9 2.9-.9 4.8.9 5.8 2.9 1-2 2.9-3.8 5.8-2.9 5 1.5 3.8 8.7-5.8 14.9Z" fill="#F2B885" />
      <path d="M17.5 38.5c1.6 7.6 7.6 12.3 14.5 12.3s12.9-4.7 14.5-12.3" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  )
}

/**
 * 原創插畫：成年子女陪伴年邁的爸媽散步。
 * 低飽和自然色、日系扁平風格；寬度隨容器、高度約 160–220px。
 */
export function FamilyWalk({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 210" className={className} role="img" aria-label="插畫：子女陪著年邁的爸媽在住家附近的綠地散步，陽光溫暖">
      {/* 天空與陽光 */}
      <rect width="360" height="210" rx="26" fill="#EEF5F0" />
      <circle cx="292" cy="50" r="34" fill="#FBE6CF" />
      <circle cx="292" cy="50" r="22" fill="#F6CFA3" />
      {/* 遠山 */}
      <path d="M0 132c40-26 78-34 118-20s70 8 104-10 86-22 138 6v102H0Z" fill="#D5E6DA" />
      <path d="M0 148c52-18 96-16 140-4s92 10 132-6 66-14 88-6v78H0Z" fill="#BFD7C7" />
      {/* 住宅 */}
      <g>
        <rect x="34" y="96" width="62" height="52" rx="3" fill="#FBF7F0" />
        <path d="M28 100 65 72l37 28Z" fill="#C98F6E" />
        <rect x="44" y="108" width="15" height="14" rx="2" fill="#CFE0EA" />
        <rect x="70" y="108" width="15" height="14" rx="2" fill="#CFE0EA" />
        <rect x="58" y="126" width="14" height="22" rx="2" fill="#B08A6C" />
        <rect x="80" y="78" width="8" height="14" fill="#B9806A" />
      </g>
      {/* 樹 */}
      <g>
        <rect x="118" y="112" width="5" height="34" rx="2" fill="#8A6F58" />
        <circle cx="120.5" cy="104" r="18" fill="#9DC1AA" />
        <circle cx="111" cy="112" r="11" fill="#8DB59C" />
        <rect x="318" y="104" width="5" height="40" rx="2" fill="#8A6F58" />
        <circle cx="320.5" cy="96" r="20" fill="#9DC1AA" />
        <circle cx="331" cy="106" r="12" fill="#8DB59C" />
      </g>
      {/* 草地與步道 */}
      <path d="M0 160c70-10 140-12 210-6s110 4 150-2v58H0Z" fill="#DDEBDF" />
      <path d="M120 210c18-22 52-40 104-46 40-4 80-2 136 6v40Z" fill="#EFE8DA" />
      <g fill="#A8C8B5">
        <ellipse cx="44" cy="176" rx="14" ry="5" />
        <ellipse cx="96" cy="190" rx="10" ry="4" />
      </g>

      {/* 長輩（拄拐杖、灰髮、針織外套） */}
      <g>
        <path d="M200 186c0-6 1-16 2-22h8c1 6 1 16 1 22Z" fill="#5E6F68" />
        <path d="M212 186c0-6 0-15 1-22h7c1 7 1 16 0 22Z" fill="#52665E" />
        <ellipse cx="205" cy="187" rx="7" ry="2.6" fill="#3E4A45" />
        <ellipse cx="218" cy="187" rx="6.5" ry="2.6" fill="#3E4A45" />
        <path d="M198 168c-1-16 2-30 12-34 9-3 16 2 17 12 1 9 0 16-1 22Z" fill="#7FA68F" />
        <path d="M205 140c3 6 3 16 1 26" stroke="#6E9580" strokeWidth="2" fill="none" />
        <path d="M224 146c4 8 6 16 8 24" stroke="#7FA68F" strokeWidth="7" strokeLinecap="round" fill="none" />
        <path d="M233 168 238 188" stroke="#8A6F58" strokeWidth="3" strokeLinecap="round" />
        <circle cx="214" cy="122" r="11" fill="#EED3BA" />
        <path d="M203.5 120c0-8 5-12.5 11-12.5s10.5 4 10.5 10.5c-3-3.5-8-5-12.5-4-4 1-6.5 3.5-9 6Z" fill="#D9DCD6" />
        <circle cx="219" cy="122" r="1.1" fill="#3E4A45" />
        <path d="M216.5 127c1.4.9 3 .9 4.3 0" stroke="#B9806A" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      </g>

      {/* 成年子女（扶著長輩的手臂） */}
      <g>
        <path d="M166 186c0-8 0-18 2-26h9c1 8 1 18 1 26Z" fill="#3E5A50" />
        <path d="M179 186c0-8 1-18 2-26h8c1 8 0 18 0 26Z" fill="#344C44" />
        <ellipse cx="172" cy="187" rx="7.5" ry="2.6" fill="#2A3A35" />
        <ellipse cx="185" cy="187" rx="7" ry="2.6" fill="#2A3A35" />
        <path d="M164 164c-1-20 3-36 15-40 11-3 18 4 19 16 1 9 0 18-2 24Z" fill="#F2C9A1" />
        <path d="M168 132c-4 2-6 8-6 14" stroke="#E7B88E" strokeWidth="2" fill="none" />
        <path d="M193 136c7 4 11 8 14 14" stroke="#F2C9A1" strokeWidth="7" strokeLinecap="round" fill="none" />
        <circle cx="207.5" cy="150.5" r="3.6" fill="#EED3BA" />
        <circle cx="182" cy="108" r="11.5" fill="#EED3BA" />
        <path d="M170.5 107c-.5-9 5-14.5 12-14.5 7 0 12 5 11.5 12-4.5-1-8.5-3.5-11-7-2.5 4-7 7.5-12.5 9.5Z" fill="#3E4A45" />
        <circle cx="187" cy="109" r="1.1" fill="#2A3A35" />
        <path d="M184.5 114c1.5 1 3.2 1 4.6 0" stroke="#B9806A" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      </g>

      {/* 小鳥 */}
      <path d="M232 52c3-3 6-3 8 0 2-3 5-3 8 0" stroke="#7FA68F" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M252 66c2-2 4-2 6 0 1.5-2 3.5-2 5.5 0" stroke="#7FA68F" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  )
}

/** Google 官方「G」標誌（依品牌規範保留原色） */
export function GoogleG({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z" />
    </svg>
  )
}
