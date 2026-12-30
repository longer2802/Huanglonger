import * as I from "lucide-react";
import type { ReactNode } from "react";

type LI = (p: { size?: number; strokeWidth?: number }) => ReactNode;

/** 簡潔的自繪工具圖示（lucide 沒有的金融圖表工具） */
const svg = (d: ReactNode) => ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);

const C = {
  ray: svg(<><circle cx="5" cy="17" r="1.6" fill="currentColor" /><path d="M5 17 21 5" /></>),
  xline: svg(<><path d="M2 19 22 5" /><circle cx="8" cy="15" r="1.6" fill="currentColor" /><circle cx="16" cy="9" r="1.6" fill="currentColor" /></>),
  hline: svg(<><path d="M2 12h20" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></>),
  vline: svg(<><path d="M12 2v20" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></>),
  channel: svg(<><path d="M3 16 19 6M5 20 21 10" /><path d="M4 18 20 8" strokeDasharray="2 2" opacity=".6" /></>),
  hchannel: svg(<><path d="M3 7h18M3 17h18" /><rect x="3" y="7" width="18" height="10" fill="currentColor" opacity=".12" stroke="none" /></>),
  regch: svg(<><path d="M3 17 21 7" strokeDasharray="3 2" /><path d="M3 13 21 3M3 21 21 11" /></>),
  zone: svg(<><rect x="3" y="8" width="18" height="8" fill="currentColor" opacity=".2" /><path d="M3 8h18M3 16h18" /></>),
  gap: svg(<><path d="M6 4v8M6 6h0" /><rect x="4" y="12" width="4" height="7" /><rect x="15" y="4" width="4" height="6" /><path d="M17 10v3" /><path d="M2 12h20" strokeDasharray="2 2" opacity=".6" /></>),
  fib: svg(<><path d="M3 4h18M3 9h18M3 13h18M3 20h18" /><path d="M5 20 19 4" strokeDasharray="2 2" opacity=".6" /></>),
  fibext: svg(<><path d="M3 19 8 8 12 14" /><path d="M12 6h9M12 10h9M12 14h9" opacity=".8" /></>),
  fibtime: svg(<><path d="M4 3v18M7 3v18M10 3v18M15 3v18M22 3v18" /></>),
  gann: svg(<><path d="M3 21 21 3M3 21 21 12M3 21 12 3M3 21 21 18M3 21 6 3" /></>),
  pitchfork: svg(<><path d="M3 12h7M10 12 21 12M10 6l11 0M10 18h11M10 6v12" /></>),
  elliott: svg(<><path d="M2 20 6 10 9 15 15 3 18 9 22 4" /></>),
  abc: svg(<><path d="M3 5 9 17 14 10 21 21" /></>),
  measure: svg(<><path d="M5 19 19 5" /><path d="M15 5h4v4" /><path d="M5 15v4h4" /></>),
  pct: svg(<><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>),
  days: svg(<><path d="M3 12h18M3 8v8M21 8v8" /><path d="M7 12h0M11 12h0M15 12h0" strokeWidth="3" /></>),
  ptm: svg(<><rect x="4" y="6" width="16" height="12" fill="currentColor" opacity=".12" /><path d="M4 6h16v12H4z" /><path d="M4 18 20 6" /></>),
  long: svg(<><rect x="4" y="4" width="16" height="8" fill="#EF5350" opacity=".35" stroke="none" /><rect x="4" y="12" width="16" height="7" fill="#26A69A" opacity=".35" stroke="none" /><path d="M4 12h16" /></>),
  short: svg(<><rect x="4" y="5" width="16" height="7" fill="#EF5350" opacity=".35" stroke="none" /><rect x="4" y="12" width="16" height="8" fill="#26A69A" opacity=".35" stroke="none" /><path d="M4 12h16" /></>),
  bull: svg(<><path d="M3 18 9 14 14 15 21 5" strokeDasharray="3 2.5" stroke="#EF5350" /></>),
  bear: svg(<><path d="M3 6 9 10 14 9 21 19" strokeDasharray="3 2.5" stroke="#26A69A" /></>),
  range: svg(<><path d="M3 12 7 9 11 14 15 10 21 12" strokeDasharray="3 2.5" stroke="#FBBF24" /></>),
  simbar: svg(<><path d="M8 3v18M16 6v14" strokeDasharray="2 2" /><rect x="5" y="7" width="6" height="9" strokeDasharray="2 2" /><rect x="13" y="10" width="6" height="6" strokeDasharray="2 2" /></>),
  plabel: svg(<><path d="M3 12 8 7h13v10H8z" /><path d="M12 12h5" /></>),
  dlabel: svg(<><path d="M12 22V12" strokeDasharray="2 2" /><rect x="5" y="3" width="14" height="8" rx="1.5" /></>),
  diverge: svg(<><path d="M3 8 21 4M3 16l18 4" strokeDasharray="3 2" /></>),
  simch: svg(<><path d="M3 15 21 7" strokeDasharray="3 2" /><path d="M3 10 21 2M3 20 21 12" strokeDasharray="1.5 2.5" /></>),
  neck: svg(<><path d="M2 14 6 8 10 14 14 8 18 14" opacity=".55" /><path d="M2 14h20" strokeDasharray="3 2" /></>),
  curve: svg(<><path d="M3 18C8 2 16 2 21 18" /></>),
  polyline: svg(<><path d="M3 18 9 8 14 14 21 5" /></>),
  trendup: svg(<><path d="M3 19 21 5" stroke="#EF5350" /><circle cx="7" cy="16" r="1.6" fill="currentColor" /><circle cx="17" cy="8" r="1.6" fill="currentColor" /></>),
  trenddn: svg(<><path d="M3 5 21 19" stroke="#26A69A" /><circle cx="7" cy="8" r="1.6" fill="currentColor" /><circle cx="17" cy="16" r="1.6" fill="currentColor" /></>),
  support: svg(<><path d="M2 16h20" stroke="#26A69A" /><path d="M5 12 8 8 11 13 15 6 19 12" opacity=".55" /></>),
  resist: svg(<><path d="M2 8h20" stroke="#EF5350" /><path d="M5 12 8 16 11 11 15 18 19 12" opacity=".55" /></>),
  channelup: svg(<><path d="M3 17 19 9M5 21 21 13" stroke="#EF5350" /></>),
  channeldn: svg(<><path d="M3 7 19 15M5 3 21 11" stroke="#26A69A" /></>),
  fibch: svg(<><path d="M3 18 21 8M3 14 21 4M3 21 21 11" opacity=".8" /></>),
  ellipse: svg(<><ellipse cx="12" cy="12" rx="9" ry="6" /></>),
};

export const TOOL_ICON: Record<string, LI> = {
  select: I.MousePointer2, cross: I.Crosshair, pen: I.PenLine, ppen: I.PenTool, marker: I.Highlighter, eraser: I.Eraser,
  line: I.Slash, hline: C.hline, vline: C.vline, ray: C.ray, xline: C.xline, polyline: C.polyline, curve: C.curve, arrow: I.MoveRight,
  rect: I.Square, circle: I.Circle, ellipse: C.ellipse, triangle: I.Triangle, polygon: I.Hexagon, text: I.Type, note: I.StickyNote,
  plabel: C.plabel, dlabel: C.dlabel, pin: I.Pin,
  trendup: C.trendup, trenddn: C.trenddn, channel: C.channel, channelup: C.channelup, channeldn: C.channeldn, hchannel: C.hchannel, regch: C.regch,
  support: C.support, resist: C.resist, szone: C.zone, rzone: C.zone, neck: C.neck, gap: C.gap, diverge: C.diverge, simch: C.simch,
  fib: C.fib, fibext: C.fibext, fibch: C.fibch, fibtime: C.fibtime, gann: C.gann, pitchfork: C.pitchfork, elliott5: C.elliott, elliottabc: C.abc,
  pmeasure: C.measure, pctmeasure: C.pct, dmeasure: C.days, ptmeasure: C.ptm, long: C.long, short: C.short,
  bull: C.bull, bear: C.bear, range: C.range, simbar: C.simbar,
};

export function PatternIcon({ pts, size = 28 }: { pts: string; size?: number }) {
  const segs = pts.split("M").map((s) => s.trim()).filter(Boolean);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {segs.map((s, i) => (
        <polyline key={i} points={s} />
      ))}
    </svg>
  );
}

export { I };
