import { useEffect, useState } from "react";
import { Pin, X, ZoomIn, ZoomOut, ChevronDown } from "lucide-react";
import type { Me } from "../App";
import { api } from "../api";
import { Page, Spinner, ErrorBox, go } from "../ui";

type Img = { id: string; w: number; h: number; url: string };
type A = { id: string; title: string; body: string; pinned: boolean; updated_at: string; images: Img[] };
export const CAT = { rules: "艾格森の小約定", rewards: "獎勵活動" } as const;

export default function Articles({ category }: { me: Me; category: "rules" | "rewards" }) {
  const [list, setList] = useState<A[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<Img | null>(null);
  useEffect(() => {
    // 從多頁訊息點進來會帶 ?id=，直接打開那一篇
    const want = new URLSearchParams(location.search).get("id");
    api<A[]>("listArticles", { category }).then((l) => {
      setList(l);
      const hit = want && l.find((a) => a.id === want);
      setOpen(hit ? hit.id : l[0]?.id ?? null);
      if (hit) requestAnimationFrame(() => document.getElementById(`a-${hit.id}`)?.scrollIntoView({ block: "start" }));
    }).catch((e) => setErr(e.message));
  }, [category]);
  return (
    <Page title={CAT[category]}>
      {category === "rules" && (
        <button className="card flex w-full items-center gap-3 bg-[#2B4A36] text-left text-white" onClick={() => go("/sop")}>
          <span className="text-3xl">📘</span>
          <span className="flex-1"><span className="block font-bold">工作站 SOP・學習進度</span><span className="block text-sm text-white/75">7 個工作站重點、自我評量、送店長考核</span></span>
          <span className="text-white/70">→</span>
        </button>
      )}
      {err && <ErrorBox text={err} />}
      {!list ? !err && <Spinner /> : list.length === 0 ? (
        <div className="card text-center text-[var(--mute)]">店長還沒有發布{CAT[category]}內容</div>
      ) : list.map((a) => (
        <div key={a.id} id={`a-${a.id}`} className="card scroll-mt-16 overflow-hidden p-0">
          <button className="flex w-full items-center gap-2 px-4 py-3 text-left" onClick={() => setOpen(open === a.id ? null : a.id)}>
            {a.pinned && <Pin size={16} className="text-[var(--accent)]" />}
            <span className="flex-1 font-bold">{a.title}</span>
            <span className="text-xs text-[var(--mute)]">{new Date(a.updated_at).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" })}</span>
            <ChevronDown size={18} className={`text-[var(--mute)] transition ${open === a.id ? "rotate-180" : ""}`} />
          </button>
          {open === a.id && (
            <div className="border-t border-[var(--line)]">
              {a.images.map((i) => (
                <button key={i.id} className="block w-full" onClick={() => setView(i)} aria-label="放大圖片">
                  <img src={i.url} width={i.w} height={i.h} loading="lazy" alt="" className="block h-auto w-full bg-[var(--bg)]" />
                </button>
              ))}
              {/* 備註：純文字顯示，不解析 HTML */}
              {a.body && (
                <div className={`whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed ${a.images.length ? "bg-[var(--bg)]/60 text-[var(--ink)]" : ""}`}>
                  {a.images.length > 0 && <div className="mb-1 text-xs font-semibold text-[var(--mute)]">備註</div>}
                  {a.body}
                </div>
              )}
              {a.images.length > 0 && <p className="px-4 pb-3 pt-1 text-center text-xs text-[var(--mute)]">點圖片可以放大</p>}
            </div>
          )}
        </div>
      ))}
      {view && <Viewer img={view} onClose={() => setView(null)} />}
    </Page>
  );
}

/** 全螢幕看圖：點一下放大兩倍，可以上下左右滑動 */
function Viewer({ img, onClose }: { img: Img; onClose: () => void }) {
  const [zoom, setZoom] = useState(false);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="flex h-14 shrink-0 items-center justify-end gap-1 px-2 text-white" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <button className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/10" onClick={() => setZoom(!zoom)} aria-label={zoom ? "縮小" : "放大"}>{zoom ? <ZoomOut size={22} /> : <ZoomIn size={22} />}</button>
        <button className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/10" onClick={onClose} aria-label="關閉"><X size={24} /></button>
      </div>
      <div className="flex-1 overflow-auto overscroll-contain" onClick={() => setZoom(!zoom)}>
        <img src={img.url} alt="" className={`mx-auto block h-auto max-w-none ${zoom ? "w-[200%]" : "w-full"}`} />
      </div>
    </div>
  );
}
