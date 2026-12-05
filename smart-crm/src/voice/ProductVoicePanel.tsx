// 商品語音建檔：口述（或貼上 DM／OCR 文字）→ 整理成欄位草稿 → 使用者勾選後填入表單（仍需按「儲存」）。
import { useRef, useState } from "react";
import { Mic, Square, Wand2 } from "lucide-react";
import { errToast, toast } from "../components/ui";
import { createTag } from "../lib/store";
import type { ProductInput } from "../lib/store";
import type { Tag } from "../lib/types";
import { parseProductText, type ProductDraft } from "./product";
import { REC_ERROR_TEXT, Recognizer, speechSupported } from "./speech";
import type { TagMatch } from "./classify";

const LABEL: Partial<Record<keyof ProductDraft, string>> = {
  name: "商品名稱",
  category: "商品類別",
  price: "價格",
  pros: "優點",
  cons: "缺點",
  limits: "限制條件",
  risks: "風險提醒",
  solves: "可解決的問題",
};

export function ProductVoicePanel({ form, tags, categories, consent, onApply }: { form: ProductInput; tags: Tag[]; categories: string[]; consent: boolean; onApply: (patch: Partial<ProductInput>) => void }) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [pick, setPick] = useState<Record<string, boolean>>({});
  const rec = useRef(new Recognizer());

  const mic = () => {
    if (listening) {
      rec.current.stop();
      return;
    }
    if (!speechSupported()) return errToast(REC_ERROR_TEXT.unsupported);
    if (!consent) return errToast("尚未同意使用瀏覽器語音辨識（可到「系統設定 → 語音秘書」開啟），也可以直接打字或貼上文字。");
    setListening(true);
    rec.current.start({
      onInterim: () => {},
      onFinal: (s) => setText((t) => (t ? `${t}，${s}` : s)),
      onError: (e) => e !== "aborted" && errToast(REC_ERROR_TEXT[e]),
      onEnd: () => setListening(false),
    });
  };

  const analyze = () => {
    const d = parseProductText(text, "", tags, categories);
    setDraft(d);
    const p: Record<string, boolean> = {};
    for (const k of Object.keys(LABEL)) {
      const v = d[k as keyof ProductDraft];
      if (v != null && v !== "") p[k] = true;
    }
    for (const m of [...d.needs, ...d.segments, ...d.notSuitableSegments]) p[`tag:${m.group}:${m.name}`] = !m.suggestNew;
    setPick(p);
  };

  const apply = async () => {
    if (!draft) return;
    try {
      const patch: Partial<ProductInput> = {};
      const txt = (k: "pros" | "cons" | "limits" | "risks" | "solves") => {
        if (!pick[k] || !draft[k]) return;
        const cur = (form[k] as string | undefined) ?? "";
        patch[k] = cur ? `${cur}\n${draft[k]}` : draft[k];
      };
      if (pick.name && draft.name) patch.name = draft.name;
      if (pick.category && draft.category) patch.category = draft.category;
      if (pick.price && draft.price != null) {
        patch.price = draft.price;
        patch.pricePeriod = draft.pricePeriod;
      }
      (["pros", "cons", "limits", "risks", "solves"] as const).forEach(txt);
      const resolve = async (ms: TagMatch[], kind: string) => {
        const ids: string[] = [];
        for (const m of ms) {
          if (!pick[`tag:${m.group}:${m.name}`]) continue;
          ids.push(m.tagId ?? (await createTag(m.name, m.group)).id);
          if (!m.tagId) toast(`已新增${kind}標籤「${m.name}」`);
        }
        return ids;
      };
      const needs = await resolve(draft.needs, "需求");
      const segs = await resolve(draft.segments, "族群");
      const notSegs = await resolve(draft.notSuitableSegments, "族群");
      if (needs.length) patch.needTagIds = [...new Set([...form.needTagIds, ...needs])];
      if (segs.length) patch.segmentTagIds = [...new Set([...form.segmentTagIds, ...segs])];
      if (notSegs.length) patch.notSuitableSegmentTagIds = [...new Set([...form.notSuitableSegmentTagIds, ...notSegs])];
      onApply(patch);
      toast("已填入表單，請檢查後按「儲存」");
      setDraft(null);
      setText("");
    } catch (e) {
      errToast(e);
    }
  };

  const row = (k: string, label: string, value: string) => (
    <label key={k} className="check">
      <input type="checkbox" checked={!!pick[k]} onChange={(e) => setPick({ ...pick, [k]: e.target.checked })} />
      <span>
        <b>{label}</b>：{value}
      </span>
    </label>
  );

  return (
    <fieldset>
      <legend>語音快速建檔</legend>
      <p className="small muted" style={{ margin: 0 }}>
        用說的或貼上 DM 文字，例如「商品名稱是安心醫療險，類別保險，每月保費一千五百元，優點是住院有日額，缺點是有等待期，適合新手父母」。沒有提到的欄位會留空，不會自動猜測。
      </p>
      <div className="voice-text" style={{ marginTop: 8 }}>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="商品口述內容" placeholder="說明商品，或貼上照片辨識出來的文字" />
        <button type="button" className={`icon-btn ${listening ? "on" : ""}`} onClick={mic} aria-label={listening ? "停止聆聽" : "語音輸入商品"}>
          {listening ? <Square size={18} /> : <Mic size={20} />}
        </button>
      </div>
      <div className="inline" style={{ marginTop: 8 }}>
        <button type="button" className="btn btn-sm" onClick={analyze} disabled={!text.trim()}>
          <Wand2 size={16} /> 整理成欄位
        </button>
      </div>
      {draft && (
        <div className="card" style={{ marginTop: 8 }}>
          {Object.entries(LABEL).map(([k, label]) => {
            const v = draft[k as keyof ProductDraft];
            if (v == null || v === "") return null;
            return row(k, label!, k === "price" ? `${v}（${{ once: "一次性", month: "每月", year: "每年" }[draft.pricePeriod]}）` : String(v));
          })}
          {[...draft.needs, ...draft.segments].map((m) => row(`tag:${m.group}:${m.name}`, m.group === "need" ? "可解決需求" : "適合族群", `${m.name}${m.suggestNew ? "（新標籤，需確認）" : ""}`))}
          {draft.notSuitableSegments.map((m) => row(`tag:${m.group}:${m.name}`, "不適合族群", `${m.name}${m.suggestNew ? "（新標籤，需確認）" : ""}`))}
          {draft.missing.length > 0 && <p className="small voice-warn">還缺：{draft.missing.join("、")}（請補充或手動填寫）</p>}
          <button type="button" className="btn btn-sm btn-primary" onClick={apply} style={{ marginTop: 8 }}>
            填入勾選的欄位
          </button>
        </div>
      )}
    </fieldset>
  );
}
