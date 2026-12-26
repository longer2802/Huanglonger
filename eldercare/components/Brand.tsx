import type { ElderGender } from '@/lib/elder'
export { elderGender } from '@/lib/elder'
/** 品牌標誌：家（屋頂）＋ 愛心 ＋ 一雙承接的手 */
export function Logo({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role="img" aria-label="安心照護管家">
      <rect width="64" height="64" rx="18" fill="#246B5A" />
      <path d="M15.5 29.5 32 16l16.5 13.5" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 44.5c-9.6-6.2-10.8-13.4-5.8-14.9 2.9-.9 4.8.9 5.8 2.9 1-2 2.9-3.8 5.8-2.9 5 1.5 3.8 8.7-5.8 14.9Z" fill="#F2B885" />
      <path d="M17.5 38.5c1.6 7.6 7.6 12.3 14.5 12.3s12.9-4.7 14.5-12.3" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  )
}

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

/** 登入頁主視覺：長輩插畫照片（已裁掉原圖文字） */
export function ElderHero({ className = '' }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-[24px] bg-[#f3eadb] ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/elders-640.jpg"
        srcSet="/elders-640.jpg 640w, /elders.jpg 887w"
        sizes="(min-width: 1024px) 560px, 100vw"
        alt="插畫：一對長輩在海邊山坡的果樹下開心採收橘子"
        className="w-full h-full object-cover object-[70%_60%]"
        decoding="async"
      />
    </div>
  )
}

/** 卡通長輩大頭貼：男生阿公、女生阿嬤 */
export function ElderAvatar({ gender, size = 64, className = '' }: { gender: ElderGender; size?: number; className?: string }) {
  const female = gender === 'female'
  const male = gender === 'male'
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role="img" aria-label={female ? '阿嬤大頭貼' : male ? '阿公大頭貼' : '長輩大頭貼'}>
      <circle cx="32" cy="32" r="32" fill={female ? '#FBE3DC' : '#DCEAF3'} />
      {/* 衣服 */}
      <path d="M12 60c2-10 10-15 20-15s18 5 20 15a32 32 0 0 1-40 0Z" fill={female ? '#D9897A' : '#6F98B8'} />
      <path d="M26 46l6 6 6-6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity=".9" />
      {/* 脖子、耳朵、臉 */}
      <rect x="28" y="40" width="8" height="7" rx="3" fill="#EBC09F" />
      <circle cx="17.5" cy="30" r="3.6" fill="#F2C9A8" />
      <circle cx="46.5" cy="30" r="3.6" fill="#F2C9A8" />
      <ellipse cx="32" cy="29" rx="14.5" ry="15.5" fill="#F6D4B8" />
      {female ? (
        <g fill="#D7D9DE">
          {/* 髮髻與捲髮 */}
          <circle cx="32" cy="9.5" r="6" />
          <path d="M17 27c-1-10 6-16 15-16s16 6 15 16c-2-5-6-8-10-9-3 3-9 4-14 3-3 2-5 4-6 6Z" />
          <circle cx="18.5" cy="22" r="3.6" />
          <circle cx="45.5" cy="22" r="3.6" />
        </g>
      ) : (
        <g fill="#D7D9DE">
          {/* 稀疏白髮：兩側 */}
          <path d="M17 29c-1.5-6 0-11 3.5-13 1 4 1 8 .5 13Z" />
          <path d="M47 29c1.5-6 0-11-3.5-13-1 4-1 8-.5 13Z" />
          <path d="M24 15c3-2.5 13-2.5 16 0-4-.8-12-.8-16 0Z" />
        </g>
      )}
      {/* 眉毛 */}
      <path d="M22.5 22.5c1.8-1.2 4-1.2 5.8 0M35.7 22.5c1.8-1.2 4-1.2 5.8 0" stroke="#A9A9AE" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      {/* 眼鏡與笑眼 */}
      <g fill="none" stroke="#6B5444" strokeWidth="1.6">
        <circle cx="25.5" cy="28" r="4.6" />
        <circle cx="38.5" cy="28" r="4.6" />
        <path d="M30.1 28h3.8" />
      </g>
      <path d="M23.6 28.6c1.2-1.2 2.6-1.2 3.8 0M36.6 28.6c1.2-1.2 2.6-1.2 3.8 0" stroke="#4A3A30" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      {/* 腮紅 */}
      <circle cx="21" cy="35" r="2.6" fill="#F0A99A" opacity=".55" />
      <circle cx="43" cy="35" r="2.6" fill="#F0A99A" opacity=".55" />
      {male && <path d="M26.5 36.5c2-1.6 3.8-1.6 5.5-.4 1.7-1.2 3.5-1.2 5.5.4-2 1.6-9 1.6-11 0Z" fill="#D7D9DE" />}
      <path d={male ? 'M28.5 39.5c2.2 1.6 4.8 1.6 7 0' : 'M27.5 37.5c2.6 2.4 6.4 2.4 9 0'} stroke="#B5584A" strokeWidth="1.7" strokeLinecap="round" fill="none" />
    </svg>
  )
}
