// 顯示格式：避免 NaN / Infinity；金額千分位；百分比至少兩位小數
const fin = (v) => typeof v === "number" && Number.isFinite(v);
export const NA = "不適用";
export function money(v, na = NA) {
  if (!fin(v)) return na;
  return (v < 0 ? "−" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("zh-TW");
}
export function num0(v, na = NA) { return fin(v) ? Math.round(v).toLocaleString("zh-TW") : na; }
export function wan(v, na = NA) {
  if (!fin(v)) return na;
  return (v / 10000).toLocaleString("zh-TW", { maximumFractionDigits: 1 }) + " 萬";
}
export function pct(v, na = NA, d = 2) {
  if (!fin(v)) return na;
  return (v * 100).toFixed(d) + "%";
}
export function signClass(v) { return !fin(v) ? "" : v > 0 ? "pos" : v < 0 ? "neg" : ""; }
export function parseNum(s) {
  const t = String(s ?? "").replace(/[,\s$]/g, "").replace(/[−－]/g, "-");
  if (t === "" || t === "-" || t === ".") return "";
  const v = Number(t);
  return Number.isFinite(v) ? v : "";
}
export function fmtInput(v) {
  if (v === "" || v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  const [i, d] = String(n).split(".");
  return Number(i).toLocaleString("zh-TW") + (d ? "." + d : "");
}

export const HELP = {
  grossYield: ["毛租金投報率", "滿租年度租金 ÷ 房屋購入價格。用來快速篩選值得研究的物件，不代表實際獲利：沒有扣除空租、管理、修繕、稅費及房貸。例如 4% 毛投報，不代表每年實際可以領到 4% 的現金。"],
  netYield: ["淨租金投報率", "NOI ÷ 房屋購入價格。NOI＝有效年租金（月租金 ×（12－空租月數））－年度營運持有成本。用來衡量房屋本身的營運收益能力，不受個人貸款條件直接影響；不扣房貸本息、所得稅及折舊。"],
  fullCostNetYield: ["全成本淨租金投報率", "NOI ÷（購入價格＋購入交易成本＋初期裝潢設備修繕）。把買進時的所有成本都算進去，通常會比淨租金投報率低。"],
  coc: ["自有資金現金報酬率", "年度稅前淨現金流 ÷ 初期實際投入資金。衡量你實際拿出來的錢，每年可以創造多少現金。初期投入＝頭期款＋購入交易成本＋初期裝潢設備修繕（不含預備金）。有主動提前還款時，以一般營運年（不含提前還款）計算。"],
  equityRoi: ["自有資金權益報酬率", "（年度淨現金流＋當年度償還本金）÷ 初期實際投入資金。償還本金會增加房屋權益，但不是可以拿來消費的現金；此指標不含房價增值。主動提前還款同時是現金流出與本金償還，兩者抵銷，不會讓權益報酬率失真。"],
  principal: ["本金累積", "每月房貸中償還本金的部分會讓剩餘貸款減少、房屋淨值增加，但不能直接拿來消費。出售時已透過「剩餘貸款」反映，因此不會再重複加一次。"],
  appreciation: ["房屋資本增值", "預估價格＝購入價格 ×（1＋假設年漲跌率）^持有年數。這只是你設定的假設，不是預測；歷史漲幅不代表未來。"],
  irr: ["IRR 內部報酬率", "把第 0 年投入的自有資金、每年的淨現金流，以及最後出售的淨回收資金放在同一條時間線上，算出讓淨現值為 0 的年化報酬率。若現金流沒有正負變化或有多重解，會顯示「無法可靠計算」。累計 ROI 除以年數不等於 IRR。"],
  npv: ["NPV 淨現值", "以你設定的折現率，把所有未來現金流折回今天的價值再減去初期投入。大於 0 代表報酬高於你設定的折現率。"],
  roi: ["累計投資報酬率", "累計投資淨利 ÷ 初期實際投入資金。累計淨利＝持有期間累計淨現金流＋出售淨回收資金－初期投入。"],
  dscr: ["DSCR 償債覆蓋率", "年度 NOI ÷ 年度房貸本息。低於 1 代表房屋營運收益不足以支付房貸，需要自掏腰包。無房貸時不適用。"],
  cashflow: ["每月淨現金流", "（NOI－房貸本金－房貸利息－資本支出）÷ 12，為第一年的月平均值（稅前），不含主動提前還款；提前還款會另外顯示在「第 1 年實際現金流」。負數代表每月需要額外補錢。"],
  saleNet: ["出售淨回收資金", "出售價格－出售成本－出售相關稅負－剩餘貸款。稅負為你手動輸入的估計值（未完整計稅）。"],
  maxPrice: ["合理買價反推", "依你設定的目標（淨投報率、每月現金流或現金報酬率）反推最高買入價格。這是收益模型的試算，不是正式不動產鑑價。"],
  health: ["投資健康度", "依透明規則計算與你設定目標的符合程度，可調整權重。不代表專業鑑價、投資推薦或獲利保證。缺少重要資料時顯示「評估未完成」。"],
  deposit: ["押金", "押金是租約結束時需要返還的負債，不列入租金收入。"],
  reserve: ["預備金", "尚未實際支出的資金準備，不列入初期投入或投資損失，但列入總資金需求。"],
};
