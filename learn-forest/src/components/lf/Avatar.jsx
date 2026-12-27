// 原創簡筆頭像（不使用 Emoji）
const ART = {
  leaf: <path d="M32 12c12 4 18 14 16 28-12 2-24-4-26-16 0-5 4-10 10-12zm-6 34c6-8 10-16 14-26" fill="hsl(156 40% 44%)" stroke="hsl(156 26% 19%)" strokeWidth="2" strokeLinecap="round" />,
  acorn: <g stroke="hsl(156 26% 19%)" strokeWidth="2"><path d="M18 28h28c0 14-6 22-14 22s-14-8-14-22z" fill="hsl(28 55% 55%)" /><path d="M16 28c0-8 7-12 16-12s16 4 16 12z" fill="hsl(28 35% 35%)" /><path d="M32 16v-5" strokeLinecap="round" /></g>,
  mushroom: <g stroke="hsl(156 26% 19%)" strokeWidth="2"><path d="M12 32c0-12 9-18 20-18s20 6 20 18z" fill="hsl(21 81% 67%)" /><rect x="25" y="32" width="14" height="16" rx="5" fill="hsl(50 30% 96%)" /><circle cx="24" cy="24" r="3" fill="#fff" /><circle cx="38" cy="22" r="2.5" fill="#fff" /></g>,
  bird: <g stroke="hsl(156 26% 19%)" strokeWidth="2"><ellipse cx="32" cy="34" rx="16" ry="13" fill="hsl(41 89% 69%)" /><circle cx="37" cy="30" r="2" fill="hsl(156 26% 19%)" /><path d="M47 33l7 2-7 3" fill="hsl(21 81% 67%)" /><path d="M22 34c4 4 10 4 12 0" fill="none" /></g>,
  fox: <g stroke="hsl(156 26% 19%)" strokeWidth="2" strokeLinejoin="round"><path d="M14 18l8 10h20l8-10 2 18c-4 10-12 14-20 14s-16-4-20-14z" fill="hsl(21 81% 62%)" /><path d="M24 40c4 4 12 4 16 0" fill="hsl(50 30% 96%)" /><circle cx="26" cy="33" r="2" fill="hsl(156 26% 19%)" /><circle cx="38" cy="33" r="2" fill="hsl(156 26% 19%)" /></g>,
  deer: <g stroke="hsl(156 26% 19%)" strokeWidth="2" strokeLinecap="round"><path d="M22 14l4 8M42 14l-4 8M18 18l6 2M46 18l-6 2" /><ellipse cx="32" cy="36" rx="12" ry="14" fill="hsl(30 45% 60%)" /><circle cx="28" cy="34" r="2" fill="hsl(156 26% 19%)" /><circle cx="36" cy="34" r="2" fill="hsl(156 26% 19%)" /><ellipse cx="32" cy="42" rx="3" ry="2" fill="hsl(156 26% 19%)" /></g>,
}
export default function Avatar({ name = 'leaf', size = 48, className = '' }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`shrink-0 rounded-full bg-secondary/40 ${className}`} aria-hidden="true">
      {ART[name] ?? ART.leaf}
    </svg>
  )
}
