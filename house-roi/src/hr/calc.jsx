import { useMemo, useRef, useState } from "react";
import { Plus, Trash2, Camera, Save } from "lucide-react";
import { NumField, TextField, Select, Seg, Card, Note, Metric, Sheet } from "./ui.jsx";
import { COUNTIES, TYPES } from "./market.js";
import { STATUSES, saveProperty } from "./store.js";
import { analyze, MODE_INFO } from "./finance.js";
import { money, pct, wan } from "./fmt.js";

export const STEPS = [
  { value: "basic", label: "1 基本" },
  { value: "cost", label: "2 購入" },
  { value: "loan", label: "3 貸款" },
  { value: "rent", label: "4 出租" },
  { value: "exit", label: "5 出售" },
];
export const MODES = [
  { value: "A", label: "A 價差型" },
  { value: "B", label: "B 收租型" },
  { value: "C", label: "C 雙收益" },
];

async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, 720 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.72);
  } finally { URL.revokeObjectURL(url); }
}

function ListEditor({ items, onChange, fields, addLabel, make }) {
  const upd = (i, k, v) => onChange(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className="hr-list">
      {items.map((it, i) => (
        <div className="hr-list-row" key={i}>
          {fields.map((f) => f.text
            ? <TextField key={f.k} label={f.t} value={it[f.k]} onChange={(v) => upd(i, f.k, v)} />
            : <NumField key={f.k} label={f.t} unit={f.u} wan={f.wan} value={it[f.k]} onChange={(v) => upd(i, f.k, v)} />)}
          <button className="hr-icon danger" aria-label="刪除" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={18} /></button>
        </div>
      ))}
      <button className="hr-btn ghost" onClick={() => onChange([...items, make()])}><Plus size={16} />{addLabel}</button>
    </div>
  );
}

const LOAN_TYPES = [{ value: "annuity", label: "本息平均攤還" }, { value: "principal", label: "本金平均攤還" }, { value: "interest", label: "只繳息、到期還本" }];

function ExtraLoans({ items, onChange, m }) {
  const upd = (i, k, v) => onChange(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className="hr-list">
      {items.map((it, i) => {
        const pay = m?.extraMonthlyPaymentEach?.[i];
        const preSum = (it.prepayments || []).reduce((s, q) => s + (+q.amount > 0 ? +q.amount : 0), 0);
        return (
          <div className="hr-extra" key={i}>
            <div className="hr-extra-h"><b>{it.name || `額外貸款 ${i + 1}`}</b><button className="hr-icon danger" aria-label="刪除額外貸款" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={18} /></button></div>
            <div className="hr-grid">
              <TextField label="貸款名稱" value={it.name} onChange={(v) => upd(i, "name", v)} placeholder="例如 自住屋增貸" />
              <NumField label="額外貸款金額" wan unit="萬" value={it.amount} min={0} onChange={(v) => upd(i, "amount", v)} hint={it.amount > 0 ? money(it.amount) : "單位：萬元"} />
              <NumField label="額外貸款年利率" unit="%" value={it.rate} min={0} onChange={(v) => upd(i, "rate", v)} />
              <NumField label="額外貸款年限" unit="年" value={it.years} min={0} max={50} onChange={(v) => upd(i, "years", v)} />
              {it.type !== "interest" && <NumField label="額外貸款寬限期" unit="年" value={it.graceYears} min={0} onChange={(v) => upd(i, "graceYears", v)} />}
              <Select label="還款方式" value={it.type || "annuity"} onChange={(v) => upd(i, "type", v)} options={LOAN_TYPES} />
            </div>
            {pay !== undefined && it.amount > 0 && <p className="hr-small">第 1 期月付 <b>{money(pay)}</b>{it.type === "interest" ? `，第 ${it.years} 年底需一次還本剩餘本金` : ""}</p>}
            <b className="hr-sub">此筆貸款的提前還款</b>
            <ListEditor items={it.prepayments || []} onChange={(v) => upd(i, "prepayments", v)} addLabel="新增此筆提前還款" make={() => ({ year: 3, amount: Math.min(500000, +it.amount || 500000) })}
              fields={[{ k: "year", t: "提前還款：第幾年底", u: "年" }, { k: "amount", t: "提前還款金額", u: "萬", wan: true }]} />
            {it.amount > 0 && preSum > it.amount && <Note kind="warn">提前還款合計 {money(preSum)} 超過此筆貸款金額 {money(it.amount)}，超過的部分不會計入（貸款還清即停止）。請確認金額，單位為「萬」。</Note>}
            {(it.prepayments || []).some((q) => q.amount > 0) && <p className="hr-small">提前還款於該年最後一期扣除，之後依剩餘期數重新攤還（期限不變、月付降低）；只繳息者之後利息降低、到期只還剩餘本金。</p>}
          </div>
        );
      })}
      <button className="hr-btn ghost" onClick={() => onChange([...items, { name: "", amount: 0, rate: 2.5, years: 20, graceYears: 0, type: "annuity" }])}><Plus size={16} />新增額外貸款</button>
    </div>
  );
}

export function Editor({ p, set, step, setStep, pro, goHome }) {
  const a = useMemo(() => analyze(p, { lite: true }), [p]);
  const [ask, setAsk] = useState(false);
  const [done, setDone] = useState(null);
  const pname = p.name || "未命名物件";
  const m = a.m;
  const sub = (key, k) => (v) => set({ [key]: { ...p[key], [k]: v } });
  const photoRef = useRef(null);
  const loanAmt = p.price > 0 ? p.price - (p.downPayment || 0) : 0;
  const ltv = p.price > 0 ? (loanAmt / p.price) * 100 : 0;
  const live = m && (
    <div className="hr-live">
      <span>月付 <b>{money(m.totalMonthlyPayment)}</b></span>
      <span>月現金流 <b className={m.monthlyCF >= 0 ? "pos" : "neg"}>{money(m.monthlyCF)}</b></span>
      <span>淨投報 <b>{pct(m.netYield)}</b></span>
    </div>
  );
  return (
    <div>
      <Seg options={STEPS} value={step} onChange={setStep} />
      {a.errors.length > 0 && <Note kind="warn">{a.errors.join("；")}</Note>}
      {live}
      {step === "basic" && (
        <Card title="物件基本資料">
          <div className="hr-grid">
            <TextField label="物件名稱" value={p.name} placeholder="例如：中山區兩房" onChange={(v) => set({ name: v })} />
            <Select label="物件狀態" value={p.status} onChange={(v) => set({ status: v })} options={STATUSES} />
            <div className="hr-mode-pick">
              <span className="hr-field-l">投資模式</span>
              <Seg options={MODES} value={p.mode || "C"} onChange={(v) => set({ mode: v })} />
              <p className="hr-small">{MODE_INFO[p.mode || "C"].name}：{MODE_INFO[p.mode || "C"].short}。投資模式會改變「投資評估」的判斷方式，結果顯示在現金流分析與報告的最上方。</p>
            </div>
            <Select label="縣市" value={p.county} onChange={(v) => set({ county: v, district: "" })} options={["", ...Object.keys(COUNTIES)]} />
            <Select label="行政區" value={p.district} onChange={(v) => set({ district: v })} options={["", ...(COUNTIES[p.county] || [])]} />
            <TextField label="地址或路段" value={p.address} onChange={(v) => set({ address: v })} />
            <Select label="房屋類型" value={p.type} onChange={(v) => set({ type: v })} options={TYPES} />
            <NumField label="屋齡" unit="年" value={p.age} onChange={(v) => set({ age: v })} min={0} />
            <NumField label="建物坪數" unit="坪" value={p.area} onChange={(v) => set({ area: v })} min={0} />
            {pro && <NumField label="主建物坪數" unit="坪" value={p.mainArea} onChange={(v) => set({ mainArea: v })} min={0} />}
            {pro && <NumField label="土地坪數" unit="坪" value={p.landArea} onChange={(v) => set({ landArea: v })} min={0} />}
            <TextField label="樓層" value={p.floor} onChange={(v) => set({ floor: v })} placeholder="例如 5/12" />
            <TextField label="格局" value={p.layout} onChange={(v) => set({ layout: v })} placeholder="例如 2房1廳1衛" />
            <TextField label="車位" value={p.parking} onChange={(v) => set({ parking: v })} placeholder="例如 坡道平面" />
            <TextField label="物件來源網址" value={p.url} onChange={(v) => set({ url: v })} />
          </div>
          <label className="hr-field"><span className="hr-field-l">備註</span><textarea rows={3} value={p.notes || ""} onChange={(e) => set({ notes: e.target.value })} /></label>
          <div className="hr-photos">
            {(p.photos || []).map((src, i) => (
              <div key={i} className="hr-photo"><img src={src} alt={"物件照片 " + (i + 1)} /><button className="hr-icon danger" aria-label="刪除照片" onClick={() => set({ photos: p.photos.filter((_, j) => j !== i) })}><Trash2 size={16} /></button></div>
            ))}
            {(p.photos || []).length < 4 && <button className="hr-photo add" onClick={() => photoRef.current?.click()}><Camera size={22} /><span>加照片</span></button>}
            <input ref={photoRef} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) set({ photos: [...(p.photos || []), await shrink(f)] }); }} />
          </div>
          <p className="hr-small">照片會縮小後只存在這台裝置。</p>
        </Card>
      )}
      {step === "cost" && (
        <>
          <Card title="價格">
            <div className="hr-grid">
              <NumField label="房屋開價" wan unit="萬" value={p.askingPrice} onChange={(v) => set({ askingPrice: v })} min={0} />
              <NumField label="預計成交價格" wan unit="萬" value={p.price} min={0} hint={p.price > 0 ? money(p.price) : "請輸入，單位：萬元"} onChange={(v) => set({ price: v, downPayment: p.price > 0 ? Math.max(0, v - loanAmt) : Math.round(v * 0.3), askingPrice: p.askingPrice || v })} />
            </div>
          </Card>
          <Card title="購入交易成本">
            <div className="hr-grid">
              <NumField label="仲介費" unit="元" value={p.buyCosts.agent} onChange={sub("buyCosts", "agent")} min={0} />
              <NumField label="契稅" unit="元" value={p.buyCosts.deedTax} onChange={sub("buyCosts", "deedTax")} min={0} />
              {pro && <NumField label="印花稅" unit="元" value={p.buyCosts.stampTax} onChange={sub("buyCosts", "stampTax")} min={0} />}
              {pro && <NumField label="地政登記費" unit="元" value={p.buyCosts.registration} onChange={sub("buyCosts", "registration")} min={0} />}
              <NumField label="代書費" unit="元" value={p.buyCosts.scrivener} onChange={sub("buyCosts", "scrivener")} min={0} />
              {pro && <NumField label="貸款設定費" unit="元" value={p.buyCosts.loanSetup} onChange={sub("buyCosts", "loanSetup")} min={0} />}
              <NumField label="其他購入成本" unit="元" value={p.buyCosts.other} onChange={sub("buyCosts", "other")} min={0} />
            </div>
          </Card>
          <Card title="初期裝潢及設備">
            <div className="hr-grid">
              <NumField label="裝潢費" unit="元" value={p.initCosts.renovation} onChange={sub("initCosts", "renovation")} min={0} />
              <NumField label="家具家電費" unit="元" value={p.initCosts.furniture} onChange={sub("initCosts", "furniture")} min={0} />
              <NumField label="初期修繕費" unit="元" value={p.initCosts.repair} onChange={sub("initCosts", "repair")} min={0} />
              <NumField label="預備金" help="reserve" unit="元" value={p.reserve} onChange={(v) => set({ reserve: v })} min={0} />
            </div>
          </Card>
          {m && <Card><div className="hr-metrics"><Metric label="初期實際投入資金" value={money(m.equity0)} big sub={m.extraTotal > 0 ? "已扣除額外貸款 " + money(m.extraTotal) : null} /><Metric label="總資金需求（含預備金）" value={money(m.totalCashNeed)} /></div></Card>}
        </>
      )}
      {step === "loan" && (
        <>
          <Card title="貸款條件">
            <div className="hr-grid">
              <NumField label="貸款金額" wan unit="萬" value={loanAmt} min={0} max={p.price > 0 ? p.price / 10000 : undefined} onChange={(v) => set({ downPayment: (p.price || 0) - v })} hint={p.price > 0 ? `${money(loanAmt)}・貸款成數 ${ltv.toFixed(1)}%（自動計算＝貸款金額÷成交價）・頭期款 ${money(p.price - loanAmt)}` : "請先在「成本」輸入預計成交價格"} />
              <NumField label="房貸年利率" unit="%" value={p.loanRate} min={0} onChange={(v) => set({ loanRate: v })} />
              <NumField label="貸款年限" unit="年" value={p.loanYears} min={0} max={50} onChange={(v) => set({ loanYears: v })} />
              <NumField label="寬限期" unit="年" value={p.graceYears} min={0} onChange={(v) => set({ graceYears: v })} />
            </div>
            <Seg small options={[{ value: "annuity", label: "本息平均攤還" }, { value: "principal", label: "本金平均攤還" }]} value={p.repayType} onChange={(v) => set({ repayType: v })} />
            <p className="hr-small">貸款成數及寬限期僅為試算條件，不代表銀行一定核准。</p>
          </Card>
          <Card title="房貸壽險">
            <p className="hr-small">保費由銀行貸款支付時填寫：輸入保費貸款金額、年期與年利率，以本息平均攤還，月付計入每月還款與現金流，出售時扣除剩餘餘額。沒有投保請留 0。</p>
            <div className="hr-grid">
              <NumField label="房貸壽險貸款金額" wan unit="萬" value={p.lifeIns?.amount || 0} min={0} onChange={(v) => set({ lifeIns: { years: 20, rate: 2.2, ...(p.lifeIns || {}), amount: v } })} hint={p.lifeIns?.amount > 0 ? money(p.lifeIns.amount) : "單位：萬元"} />
              <NumField label="房貸壽險年期" unit="年" value={p.lifeIns?.years ?? 20} min={0} max={40} onChange={(v) => set({ lifeIns: { amount: 0, rate: 2.2, ...(p.lifeIns || {}), years: v } })} />
              <NumField label="房貸壽險年利率" unit="%" value={p.lifeIns?.rate ?? 2.2} min={0} onChange={(v) => set({ lifeIns: { amount: 0, years: 20, ...(p.lifeIns || {}), rate: v } })} />
            </div>
            {m && m.lifeMonthlyPayment > 0 && <p className="hr-small">房貸壽險每月還款 <b>{money(m.lifeMonthlyPayment)}</b></p>}
          </Card>
          <Card title="額外貸款（他屋抵押增貸、信貸等）">
            <p className="hr-small">例如用另一間房子抵押增貸、理財型房貸或信用貸款，拿來支付這間物件的頭期款或裝潢。額外貸款的金額會從「初期實際投入資金」扣除，每月還款計入現金流，出售時剩餘餘額會一併扣除。</p>
            <ExtraLoans items={p.extraLoans || []} onChange={(v) => set({ extraLoans: v })} m={m} />
            {m && m.extraTotal > 0 && m.equity0 <= 0 && <Note kind="warn">額外貸款已等於或超過自備款，幾乎沒有投入自有資金，現金報酬率等指標將顯示「不適用」，風險也較高。</Note>}
          </Card>
          {pro && (
            <>
              <Card title="提前還款（主房貸）">
                <ListEditor items={p.prepayments || []} onChange={(v) => set({ prepayments: v })} addLabel="新增提前還款" make={() => ({ year: 3, amount: 500000 })}
                  fields={[{ k: "year", t: "第幾年底", u: "年" }, { k: "amount", t: "金額", u: "萬", wan: true }]} />
                <p className="hr-small">提前還款於該年最後一期扣除，之後依剩餘期數重新攤還（期限不變、月付降低）。</p>
              </Card>
              <Card title="未來利率變動（主房貸）">
                <ListEditor items={p.rateChanges || []} onChange={(v) => set({ rateChanges: v })} addLabel="新增利率變動" make={() => ({ year: 3, rate: (+p.loanRate || 2) + 0.5 })}
                  fields={[{ k: "year", t: "自第幾年起", u: "年" }, { k: "rate", t: "年利率", u: "%" }]} />
              </Card>
            </>
          )}
          {m && <Card><div className="hr-metrics"><Metric label={m.extraTotal > 0 || m.lifeMonthlyPayment > 0 ? "每月還款合計（第 1 期）" : "每月房貸（第 1 期）"} value={money(m.totalMonthlyPayment)} big />{(m.extraTotal > 0 || m.lifeMonthlyPayment > 0) && <Metric label="主房貸月付" value={money(m.monthlyPayment)} />}{m.lifeMonthlyPayment > 0 && <Metric label="房貸壽險月付" value={money(m.lifeMonthlyPayment)} />}{m.extraTotal > 0 && <Metric label="額外貸款月付" value={money(m.extraMonthlyPayment)} />}{m.afterGracePayment !== null && <Metric label="主房貸寬限期後月付" value={money(m.afterGracePayment)} cls="warn" />}<Metric label="每年還款合計" value={money(m.annualDebt)} />{m.extraTotal > 0 && <Metric label="初期實際投入資金" value={money(m.equity0)} sub={"已扣除額外貸款 " + money(m.extraTotal)} />}</div></Card>}
        </>
      )}
      {step === "rent" && (
        <>
          <Card title="租金">
            {pro && <label className="hr-check"><input type="checkbox" checked={!!p.useRooms} onChange={(e) => set({ useRooms: e.target.checked, rooms: p.rooms?.length ? p.rooms : [{ name: "房間 1", rent: 10000, vacancyMonths: 1, cost: 0 }] })} />整棟分租（逐間設定）</label>}
            {p.useRooms ? (
              <ListEditor items={p.rooms || []} onChange={(v) => set({ rooms: v })} addLabel="新增房間" make={() => ({ name: "房間 " + ((p.rooms || []).length + 1), rent: 10000, vacancyMonths: 1, cost: 0 })}
                fields={[{ k: "name", t: "房間", text: true }, { k: "rent", t: "月租", u: "元" }, { k: "vacancyMonths", t: "空租", u: "月/年" }, { k: "cost", t: "年費用", u: "元" }]} />
            ) : (
              <div className="hr-grid">
                <NumField label="預計每月租金（基準）" unit="元" value={p.rent} min={0} onChange={(v) => set({ rent: v })} />
                <NumField label="保守租金" unit="元" value={p.rentLow} min={0} onChange={(v) => set({ rentLow: v })} />
                <NumField label="樂觀租金" unit="元" value={p.rentHigh} min={0} onChange={(v) => set({ rentHigh: v })} />
                <NumField label="每年空租月數" unit="月" value={p.vacancyMonths} min={0} max={12} onChange={(v) => set({ vacancyMonths: v })} />
              </div>
            )}
            <div className="hr-grid">
              <NumField label="租金年成長率" unit="%" value={p.rentGrowth} onChange={(v) => set({ rentGrowth: v })} />
              <NumField label="押金" help="deposit" unit="個月" value={p.depositMonths} min={0} onChange={(v) => set({ depositMonths: v })} hint={m ? "需返還負債 " + money(m.deposit) : ""} />
            </div>
            {!p.useRooms && (p.rentLow > 0 || p.rentHigh > 0) && <p className="hr-small">保守／樂觀租金會用在「壓力測試」比較；試算以基準租金計算。</p>}
          </Card>
          <Card title="年度營運持有成本">
            <div className="hr-grid">
              <NumField label="房屋稅" unit="元/年" value={p.opex.houseTax} min={0} onChange={sub("opex", "houseTax")} />
              <NumField label="地價稅" unit="元/年" value={p.opex.landTax} min={0} onChange={sub("opex", "landTax")} />
              <NumField label="管理費" unit="元/年" value={p.opex.mgmt} min={0} onChange={sub("opex", "mgmt")} />
              <NumField label="保險費" unit="元/年" value={p.opex.insurance} min={0} onChange={sub("opex", "insurance")} />
              <NumField label="修繕費" unit="元/年" value={p.opex.repair} min={0} onChange={sub("opex", "repair")} />
              {pro && <NumField label="代管費" unit="元/年" value={p.opex.agency} min={0} onChange={sub("opex", "agency")} />}
              {pro && <NumField label="房東負擔水電公共費" unit="元/年" value={p.opex.utilities} min={0} onChange={sub("opex", "utilities")} />}
              <NumField label="其他持有成本" unit="元/年" value={p.opex.other} min={0} onChange={sub("opex", "other")} />
              <NumField label="設備更新（資本支出）" unit="元/年" value={p.capex} min={0} onChange={(v) => set({ capex: v })} />
              <NumField label="租賃所得稅估計" unit="元/年" value={p.rentalTax} min={0} onChange={(v) => set({ rentalTax: v })} hint="手動估計，未完整計稅" />
              {pro && <NumField label="成本年成長率" unit="%" value={p.expenseGrowth} onChange={(v) => set({ expenseGrowth: v })} />}
            </div>
          </Card>
          {m && <Card><div className="hr-metrics"><Metric label="NOI 淨營運收益" value={money(m.noi)} /><Metric label="毛租金投報率" help="grossYield" value={pct(m.grossYield)} /><Metric label="淨租金投報率" help="netYield" value={pct(m.netYield)} /></div></Card>}
        </>
      )}
      {step === "exit" && (
        <>
          <Card title="持有與出售假設">
            <label className="hr-field"><span className="hr-field-l">持有年數</span></label>
            <Seg small options={[1, 3, 5, 10, 15, 20, 30].map((y) => ({ value: y, label: y + "年" }))} value={+p.holdYears} onChange={(v) => set({ holdYears: v })} />
            <div className="hr-grid">
              <NumField label="自訂持有年數" unit="年" value={p.holdYears} min={1} max={40} onChange={(v) => set({ holdYears: Math.round(v) || 1 })} />
              <NumField label="假設房價年漲跌率" help="appreciation" unit="%" value={p.appreciation} onChange={(v) => set({ appreciation: v })} hint={p.salePrice > 0 ? "已輸入預估出售總價，此欄暫不使用" : "假設值，不是預測"} />
              <NumField label="預估出售總價（選填，價差型）" wan unit="萬" value={p.salePrice || 0} min={0} onChange={(v) => set({ salePrice: v })} hint={p.salePrice > 0 && m ? `第 ${m.H} 年以此價格出售，相當於年漲 ${pct(m.impliedGrowth)}` : "有填時取代房價年漲跌假設"} />
              <NumField label="出售成本（仲介等）" unit="% 售價" value={p.sellCostPct} min={0} max={99} onChange={(v) => set({ sellCostPct: v })} />
              <NumField label="出售相關稅負估計" unit="元" value={p.sellTax} min={0} onChange={(v) => set({ sellTax: v })} hint="房地合一稅、土增稅等請手動估計（未完整計稅）" />
              <NumField label="NPV 折現率" help="npv" unit="%" value={p.discountRate} onChange={(v) => set({ discountRate: v })} />
            </div>
          </Card>
          <Card title="投資目標（用於投資評估、反推買價與健康度）">
            <div className="hr-grid">
              <NumField label="目標淨租金投報率" unit="%" value={p.targets?.netYield} onChange={(v) => set({ targets: { ...p.targets, netYield: v } })} />
              <NumField label="目標每月現金流" unit="元" value={p.targets?.monthlyCF} onChange={(v) => set({ targets: { ...p.targets, monthlyCF: v } })} />
              <NumField label="目標現金報酬率" unit="%" value={p.targets?.coc} onChange={(v) => set({ targets: { ...p.targets, coc: v } })} />
              <NumField label="價差型目標出售淨利" wan unit="萬" value={p.targets?.flipProfit ?? 500000} onChange={(v) => set({ targets: { ...p.targets, flipProfit: v } })} />
              <NumField label="價差型目標年化報酬率" unit="%" value={p.targets?.flipYield ?? 10} onChange={(v) => set({ targets: { ...p.targets, flipYield: v } })} />
            </div>
            <p className="hr-small">這些目標用於「投資評估」結語、合理買價反推與健康度，可依自己的標準修改。</p>
          </Card>
          <Card title="市場行情參考（選填）">
            <div className="hr-grid">
              <NumField label="區域每坪成交單價中位數" wan unit="萬/坪" value={p.market?.unitP50 || 0} min={0} onChange={(v) => set({ market: { ...(p.market || {}), unitP50: v, sourceType: p.market?.sourceType || "user" } })} />
              <Select label="資料來源類型" value={p.market?.sourceType || ""} onChange={(v) => set({ market: { ...(p.market || {}), sourceType: v } })} options={[{ value: "", label: "未設定" }, { value: "official", label: "官方統計" }, { value: "licensed", label: "授權平台" }, { value: "user", label: "使用者輸入" }]} />
              <NumField label="樣本數" unit="筆" value={p.market?.samples || 0} min={0} onChange={(v) => set({ market: { ...(p.market || {}), samples: v } })} />
              <TextField label="資料期間 / 來源說明" value={p.market?.period} onChange={(v) => set({ market: { ...(p.market || {}), period: v } })} />
            </div>
            {p.market?.unitP50 > 0 && p.area > 0 && <p className="hr-small">行情參考總價約 {wan(p.market.unitP50 * p.area)}（{p.area} 坪 × {wan(p.market.unitP50)}/坪）。{p.market.samples > 0 && p.market.samples < 10 && <b className="warn"> 資料不足，僅供參考</b>}</p>}
            <p className="hr-small">可到「行情」頁匯入官方實價登錄 CSV 後一鍵帶入。</p>
          </Card>
        </>
      )}
      {done && done.id === p.id && <Note kind="good">已儲存「{pname}」（{new Date(done.at).toLocaleString("zh-TW")}）。之後可在首頁按「編輯」修改。{goHome && <> <button className="hr-link" onClick={goHome}>回首頁</button></>}</Note>}
      <div className="hr-save-bar">
        <span className="hr-small">{p.draft ? "尚未儲存：輸入內容先暫存在這台裝置，按「儲存」確認後完成。" : p.savedAt ? "上次儲存：" + new Date(p.savedAt).toLocaleString("zh-TW") : "修改會自動暫存；可按「儲存」確認。"}</span>
        <button className="hr-btn save" onClick={() => setAsk(true)}><Save size={16} />儲存</button>
      </div>
      {ask && (
        <Sheet title="確認儲存" onClose={() => setAsk(false)}>
          <p>是否儲存「{pname}」的物件資料？</p>
          {a.errors.length > 0 && <Note kind="warn">尚有未完成的欄位：{a.errors.join("；")}。仍可先儲存，之後在首頁按「編輯」補齊。</Note>}
          <div className="hr-row wrap">
            <button className="hr-btn" onClick={() => { saveProperty(p.id); setAsk(false); setDone({ id: p.id, at: Date.now() }); }}>確認儲存</button>
            <button className="hr-btn ghost" onClick={() => setAsk(false)}>取消</button>
          </div>
        </Sheet>
      )}
      <div className="hr-step-nav">
        {step !== "basic" && <button className="hr-btn ghost" onClick={() => setStep(STEPS[STEPS.findIndex((s) => s.value === step) - 1].value)}>上一步</button>}
        {step !== "exit" ? <button className="hr-btn" onClick={() => setStep(STEPS[STEPS.findIndex((s) => s.value === step) + 1].value)}>下一步</button>
          : <button className="hr-btn" onClick={() => setStep("results")}>查看分析結果</button>}
      </div>
    </div>
  );
}
