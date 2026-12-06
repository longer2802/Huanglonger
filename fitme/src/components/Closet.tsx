/** 我的衣櫃（已擁有的衣服）與購物收藏 */
import { ExternalLink, Pencil, Plus, Search, Shirt, Trash2 } from "lucide-react";
import { useState } from "react";
import type { BuyStatus, Category, Garment, Look } from "../lib/types";
import { BUY_LABEL, CATEGORY_LABEL, SUPPORTED } from "../lib/types";
import { Sheet, TextField, askConfirm, useBlobURL } from "./ui";

function Img({ blob, alt, className }: { blob?: Blob; alt: string; className?: string }) {
  const url = useBlobURL(blob);
  return url ? <img src={url} alt={alt} className={className} /> : <Shirt className="m-auto h-8 w-8 text-slate-300" />;
}

export function EditGarment({ g, onClose, onSave }: { g: Garment; onClose: () => void; onSave: (g: Garment) => void }) {
  const [x, setX] = useState(g);
  const f = (k: "name" | "color" | "size" | "brand" | "price" | "url" | "note", label: string) => <TextField label={label} value={x[k]} onChange={(v) => setX({ ...x, [k]: v })} />;
  return (
    <Sheet title="編輯衣物" onClose={onClose} footer={<button className="btn-primary w-full" onClick={() => (onSave(x), onClose())}>儲存</button>}>
      <div className="space-y-3">
        <div className="checker mx-auto h-40 w-32 overflow-hidden rounded-xl"><Img blob={x.cutout} alt={x.name} className="h-full w-full object-contain" /></div>
        {f("name", "商品名稱")}
        <label className="block">
          <span className="label">商品類型</span>
          <select className="field" value={x.category} onChange={(e) => setX({ ...x, category: e.target.value as Category })}>
            {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}{SUPPORTED.includes(c) ? "" : "（試穿尚未支援）"}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">{f("color", "顏色")}{f("size", "尺寸")}{f("brand", "品牌")}{f("price", "購買價格")}</div>
        {f("url", "商品網址")}
        <label className="block"><span className="label">備註</span><textarea className="field h-20 py-2" value={x.note} onChange={(e) => setX({ ...x, note: e.target.value })} /></label>
      </div>
    </Sheet>
  );
}

export function Wardrobe({ garments, onAdd, onTry, onSave, onDelete }: { garments: Garment[]; onAdd: () => void; onTry: (g: Garment) => void; onSave: (g: Garment) => void; onDelete: (g: Garment) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | "all">("all");
  const [edit, setEdit] = useState<Garment | null>(null);
  const owned = garments.filter((g) => g.owned);
  const list = owned.filter((g) => (cat === "all" || g.category === cat) && `${g.name}${g.brand}${g.color}${g.note}`.toLowerCase().includes(q.toLowerCase()));
  const cats = [...new Set(owned.map((g) => g.category))];
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="field pl-9" placeholder="搜尋名稱、品牌、顏色" aria-label="搜尋衣櫃" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button className="btn-primary" onClick={onAdd}><Plus className="h-4 w-4" /> 新增</button>
      </div>
      {cats.length > 1 ? (
        <div className="flex flex-wrap gap-1.5">
          {(["all", ...cats] as (Category | "all")[]).map((c) => (
            <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)} className={`chip min-h-[32px] border px-3 ${cat === c ? "border-forest-600 bg-forest-600 text-white" : "border-slate-300 bg-white text-slate-600"}`}>{c === "all" ? "全部" : CATEGORY_LABEL[c]}</button>
          ))}
        </div>
      ) : null}
      {!owned.length ? <Empty text="衣櫃還是空的。把已經有的衣服拍照存進來，就能和新商品混搭。" /> : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {list.map((g) => (
          <div key={g.id} className="card overflow-hidden p-0" aria-label={`衣櫃 ${g.name}`}>
            <div className="checker h-36"><Img blob={g.cutout} alt={g.name} className="h-full w-full object-contain p-2" /></div>
            <div className="space-y-1.5 p-2.5">
              <p className="truncate text-sm font-bold">{g.name}</p>
              <p className="truncate text-[11px] text-slate-500">{[CATEGORY_LABEL[g.category], g.size, g.brand, g.color].filter(Boolean).join("・")}</p>
              <div className="flex gap-1">
                <button className="btn-soft h-9 min-h-0 flex-1 px-1 text-xs" disabled={!SUPPORTED.includes(g.category)} onClick={() => onTry(g)}>試穿</button>
                <button className="btn-ghost h-9 min-h-0 px-2" aria-label={`編輯 ${g.name}`} onClick={() => setEdit(g)}><Pencil className="h-3.5 w-3.5" /></button>
                <button className="btn-danger h-9 min-h-0 px-2" aria-label={`刪除 ${g.name}`} onClick={async () => (await askConfirm(`刪除「${g.name}」？`, "刪除", true)) && onDelete(g)}><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {edit ? <EditGarment g={edit} onClose={() => setEdit(null)} onSave={onSave} /> : null}
    </div>
  );
}

export function Favorites({ garments, looks = [], onDeleteLook, onSave, onDelete, onTry }: { garments: Garment[]; looks?: Look[]; onDeleteLook?: (l: Look) => void; onSave: (g: Garment) => void; onDelete: (g: Garment) => void; onTry: (g: Garment) => void }) {
  const favs = garments.filter((g) => g.fav).sort((a, b) => b.fav!.savedAt - a.fav!.savedAt);
  return (
    <div className="space-y-3">
      {looks.length ? (
        <div className="card space-y-2 p-3">
          <p className="text-sm font-bold">我的 AI 穿搭</p>
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
            {looks.slice().sort((a, b) => b.createdAt - a.createdAt).map((l) => (
              <div key={l.id} className="relative h-40 w-28 shrink-0 overflow-hidden rounded-xl bg-cream-100" aria-label="儲存的 AI 穿搭">
                <Img blob={l.blob} alt={`AI 穿搭 ${new Date(l.createdAt).toLocaleDateString("zh-TW")}`} className="h-full w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-white/85 text-center text-[9px] font-semibold text-forest-800">AI 穿搭視覺模擬</span>
                {onDeleteLook ? <button className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-red-600" aria-label="刪除這張 AI 穿搭" onClick={async () => (await askConfirm("刪除這張 AI 穿搭？", "刪除", true)) && onDeleteLook(l)}><Trash2 className="h-3.5 w-3.5" /></button> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {!favs.length ? <Empty text="還沒有收藏。在試衣間試穿後按「收藏」，商品、穿搭預覽與推薦尺寸都會存在這裡。" /> : null}
      {favs.map((g) => (
        <div key={g.id} className="card flex gap-3 p-3" aria-label={`收藏 ${g.name}`}>
          <div className="relative h-32 w-24 shrink-0 overflow-hidden rounded-xl bg-cream-100">
            <Img blob={g.fav!.preview ?? g.cutout} alt={`${g.name} 穿搭預覽`} className="h-full w-full object-cover" />
            {g.fav!.preview ? <span className="absolute inset-x-0 bottom-0 bg-white/85 text-center text-[9px] font-semibold text-forest-800">{g.fav!.ai ? "AI 穿搭視覺模擬" : "2D 穿搭視覺模擬"}</span> : null}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate font-bold">{g.name}</p>
            <p className="text-xs text-slate-500">
              {CATEGORY_LABEL[g.category]}{g.price ? `・$${g.price}` : ""}{g.recommended ? `・推薦 ${g.recommended}` : ""}
            </p>
            <p className="text-[11px] text-slate-400">收藏於 {new Date(g.fav!.savedAt).toLocaleDateString("zh-TW")}</p>
            <select className="field h-9 text-sm" aria-label={`${g.name} 購買狀態`} value={g.fav!.status} onChange={(e) => onSave({ ...g, fav: { ...g.fav!, status: e.target.value as BuyStatus } })}>
              {(Object.keys(BUY_LABEL) as BuyStatus[]).map((s) => <option key={s} value={s}>{BUY_LABEL[s]}</option>)}
            </select>
            <div className="flex flex-wrap gap-1">
              {g.url ? <a className="btn-ghost h-9 min-h-0 px-2 text-xs" href={g.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" /> 商品頁</a> : null}
              <button className="btn-soft h-9 min-h-0 px-2 text-xs" onClick={() => onTry(g)}>試穿</button>
              {g.fav!.status === "bought" && !g.owned ? <button className="btn-primary h-9 min-h-0 px-2 text-xs" onClick={() => onSave({ ...g, owned: true, size: g.size || g.recommended || "" })}>移入衣櫃</button> : null}
              {g.owned ? <span className="chip self-center bg-forest-50 text-forest-700">已在衣櫃</span> : null}
              <button className="btn-danger h-9 min-h-0 px-2" aria-label={`移除收藏 ${g.name}`} onClick={() => (g.owned ? onSave({ ...g, fav: undefined }) : onDelete(g))}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-cream-300 bg-white/60 p-6 text-center text-sm text-slate-500">{text}</p>;
}
