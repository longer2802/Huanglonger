// 藥袋文字辨識：在手機本機用 Tesseract.js（開源、免費，不上傳圖片、不使用 AI 額度）
// 解析規則只擷取「明確出現」的欄位；沒把握的一律標記為待確認，不猜測
const CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
let loading;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  loading ||= new Promise((ok, bad) => {
    const s = document.createElement("script");
    s.src = CDN;
    s.async = true;
    s.onload = () => ok(window.Tesseract);
    s.onerror = () => { loading = null; bad(new Error("無法下載辨識元件，請確認網路後再試，或改用手動輸入")); };
    document.head.appendChild(s);
  });
  return loading;
}

export async function recognize(canvas, onProgress) {
  const T = await loadTesseract();
  const r = await T.recognize(canvas, "chi_tra+eng", { logger: (m) => m.status === "recognizing text" && onProgress?.(Math.round(m.progress * 100)) });
  return { text: r.data.text || "", confidence: r.data.confidence || 0 };
}

const CN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 半: 0.5 };
const num = (s) => (s == null ? null : CN[s] ?? (Number.isFinite(Number(s)) ? Number(s) : null));
const rocDate = (y, m, d) => {
  let yy = Number(y);
  if (yy < 1911) yy += 1911;
  const mm = String(m).padStart(2, "0"), dd = String(d).padStart(2, "0");
  return Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? `${yy}-${mm}-${dd}` : null;
};

/** 回傳 { fields, uncertain }：fields 只放有把握的值 */
export function parseBag(raw) {
  const text = raw.replace(/[ \t]+/g, " ").replace(/：/g, ":");
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const f = {};
  const pick = (re, i = 1) => { const m = text.match(re); return m ? m[i].trim() : null; };
  f.name = pick(/(?:藥\s*名|品\s*名|中文名)\s*:?\s*([^\n]{2,30})/);
  f.english_name = pick(/(?:英文名|學名|商品名)\s*:?\s*([A-Za-z][A-Za-z0-9 .\-/()]{2,60})/) || (lines.find((l) => /^[A-Z][A-Za-z0-9 .\-/()]{4,60}$/.test(l) && /[a-z]/i.test(l)) || null);
  f.strength = pick(/(\d+(?:\.\d+)?\s*(?:mg|mcg|μg|g|ml|mL|IU)(?:\s*\/\s*\d*\s*(?:mg|ml|mL|tab|cap))?)/i);
  f.hospital = lines.find((l) => /(醫院|診所|藥局|醫學中心|衛生所)/.test(l) && l.length <= 30) || null;
  const d = text.match(/(?:調劑|開立|處方|就診|領藥)?日期\s*:?\s*(\d{2,4})\s*[./\-年]\s*(\d{1,2})\s*[./\-月]\s*(\d{1,2})/);
  f.prescribed_date = d ? rocDate(d[1], d[2], d[3]) : null;
  const dose = text.match(/每次\s*([一二兩三四五六半\d.]+)\s*(顆|粒|錠|包|膠囊|ml|mL|c\.?c\.?|滴|匙|片)/);
  if (dose) { f.dose_amount = num(dose[1]); f.dose_unit = dose[2]; }
  const freq = text.match(/(?:每日|一天|每天)\s*([一二兩三四五六\d])\s*次/);
  if (freq) f.frequency_text = `每日 ${num(freq[1])} 次`;
  else if (/睡前/.test(text) && !/每日/.test(text)) f.frequency_text = "睡前";
  else if (/需要時|必要時|PRN/i.test(text)) { f.frequency_text = "需要時使用"; f.prn = true; }
  if (/飯前|餐前/.test(text)) f.meal_relation = "before";
  else if (/飯後|餐後/.test(text)) f.meal_relation = "after";
  else if (/睡前/.test(text)) f.meal_relation = "bedtime";
  const days = text.match(/(?:共|給藥|用藥)?\s*(\d{1,3})\s*天/);
  f.days = days ? Number(days[1]) : null;
  const total = text.match(/(?:總量|數量|共)\s*:?\s*(\d{1,4})\s*(?:顆|粒|錠|包|膠囊|片)/);
  f.total_quantity = total ? Number(total[1]) : null;
  const warn = lines.filter((l) => /(注意|警語|副作用|避免|勿|不可|小心)/.test(l)).slice(0, 4);
  f.warnings = warn.length ? warn.join("\n") : null;
  const ins = lines.filter((l) => /(服用|使用方法|用法|用途|適應症)/.test(l)).slice(0, 3);
  f.instructions = ins.length ? ins.join("\n") : null;
  const key = ["name", "dose_amount", "frequency_text", "meal_relation", "days", "total_quantity", "hospital", "prescribed_date", "english_name", "strength"];
  const uncertain = key.filter((k) => f[k] == null || f[k] === "");
  for (const k of Object.keys(f)) if (f[k] == null) delete f[k];
  return { fields: f, uncertain };
}
