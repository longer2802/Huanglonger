export function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-2" aria-label="森友體感學堂">
      <svg viewBox="0 0 48 48" width={small ? 32 : 42} height={small ? 32 : 42} aria-hidden>
        <circle cx="24" cy="24" r="22" fill="#287653" />
        <path d="M24 36 V22" stroke="#FFF8E9" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M24 24 C14 24 12 16 13 11 C19 11 24 15 24 24 Z" fill="#82C86A" />
        <path d="M24 28 C33 28 36 20 35 15 C29 15 24 19 24 28 Z" fill="#FFD66B" />
        <circle cx="24" cy="38" r="2.5" fill="#FFF8E9" />
      </svg>
      <div className="leading-tight">
        <div className={`${small ? 'text-base' : 'text-xl'} font-black tracking-wider text-forest-deep`}>森友體感學堂</div>
        {!small && <div className="text-[11px] font-bold tracking-wide text-forest">Forest Motion Academy</div>}
      </div>
    </div>
  )
}
