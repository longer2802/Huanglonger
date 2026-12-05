// 文字正規化：語音辨識結果常有簡體字、全形符號、中文數字。
// 這裡只做「規則式」處理，不使用任何 AI 服務。

// 業務口述常見的簡體字 → 正體（只收錄 CRM 會用到的字，避免誤轉）
const S2T: Record<string, string> = {
  个: "個", 么: "麼", 门: "門", 们: "們", 联: "聯", 约: "約", 话: "話", 预: "預", 户: "戶", 级: "級", 时: "時", 间: "間",
  后: "後", 礼: "禮", 万: "萬", 两: "兩", 号: "號", 点: "點", 钟: "鐘", 见: "見", 规: "規", 划: "劃", 书: "書",
  议: "議", 务: "務", 处: "處", 赔: "賠", 资: "資", 医: "醫", 发: "發", 买: "買", 卖: "賣", 车: "車", 绍: "紹", 说: "說",
  给: "給", 电: "電", 没: "沒", 还: "還", 这: "這", 帮: "幫", 记: "記", 录: "錄", 将: "將", 让: "讓", 准: "準", 备: "備",
  态: "態", 观: "觀", 问: "問", 题: "題", 险: "險", 财: "財", 产: "產", 业: "業", 职: "職", 岁: "歲", 儿: "兒", 亲: "親",
  学: "學", 认: "認", 识: "識", 头: "頭", 吗: "嗎", 过: "過", 进: "進", 选: "選", 择: "擇", 签: "簽", 单: "單", 状: "狀",
  况: "況", 别: "別", 应: "應", 该: "該", 经: "經", 营: "營", 销: "銷", 换: "換", 讯: "訊", 读: "讀", 复: "復", 节: "節",
  庆: "慶", 赠: "贈", 谢: "謝", 优: "優", 紧: "緊", 办: "辦", 现: "現", 储: "儲", 养: "養", 风: "風", 额: "額", 计: "計",
  体: "體", 检: "檢", 览: "覽", 实: "實", 际: "際", 结: "結", 孙: "孫", 爷: "爺", 妈: "媽", 宝: "寶", 东: "東", 层: "層",
  楼: "樓", 贷: "貸", 稳: "穩", 领: "領", 当: "當", 证: "證", 据: "據", 诊: "診", 疗: "療", 确: "確", 难: "難", 虑: "慮",
  担: "擔", 兴: "興", 质: "質", 价: "價", 钱: "錢", 费: "費", 缴: "繳", 获: "獲", 动: "動", 运: "運", 输: "輸", 网: "網",
  线: "線", 络: "絡", 码: "碼", 机: "機", 场: "場", 长: "長", 总: "總", 师: "師", 设: "設", 剧: "劇", 欢: "歡", 继: "繼",
  续: "續", 开: "開", 关: "關",
};

const FULL = /[！-～]/g;

/** 全形英數轉半形、簡體轉正體、統一標點與空白 */
export function normalizeText(input: string): string {
  let s = (input ?? "").replace(FULL, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  s = s.replace(/\u3000/g, " ");
  s = [...s].map((ch) => S2T[ch] ?? ch).join("");
  s = s
    .replace(/,/g, "，")
    .replace(/;/g, "；")
    .replace(/\?/g, "？")
    .replace(/!/g, "！")
    .replace(/星期天|禮拜天/g, (m) => m.replace("天", "日"))
    .replace(/(下下|下|上|這|本|每|兩|幾|[一二三四五六七八九十\d])個?周|周(?=[一二三四五六日末]|後)/g, (m) => m.replace("周", "週"))
    .replace(/[ \t]+/g, " ")
    .trim();
  return s;
}

const DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 兩: 2, 贰: 2, 貳: 2, 三: 3, 參: 3, 四: 4, 肆: 4, 五: 5, 伍: 5, 六: 6, 陸: 6, 七: 7, 柒: 7, 八: 8, 捌: 8, 九: 9, 玖: 9 };
const UNIT: Record<string, number> = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 };

export const CN_NUM = "[零〇一二兩三四五六七八九十百千萬壹貳參肆伍陸柒捌玖拾佰仟]";

/**
 * 中文數字轉阿拉伯數字。支援口語省略：一萬五 = 15000、兩千五 = 2500、三百五 = 350、十五 = 15、四十五 = 45。
 * 也接受混合寫法：1萬5、2萬、1.5萬。無法解析回傳 null。
 */
export function cnToNumber(raw: string): number | null {
  const s = raw.replace(/\s/g, "").replace(/,/g, "");
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  // 1.5萬、2萬、1萬5、3千
  const mixed = s.match(/^(\d+(?:\.\d+)?)(萬|千|百)(\d)?$/);
  if (mixed) {
    const u = mixed[2] === "萬" ? 10000 : mixed[2] === "千" ? 1000 : 100;
    const base = Number(mixed[1]) * u;
    return mixed[3] ? base + Number(mixed[3]) * (u / 10) : Math.round(base);
  }
  if (!new RegExp(`^${CN_NUM}+$`).test(s)) {
    // 例如「2萬5千」
    const m2 = s.match(/^(\d+)萬(\d+)千$/);
    if (m2) return Number(m2[1]) * 10000 + Number(m2[2]) * 1000;
    return null;
  }
  let total = 0;
  let section = 0; // 萬以下
  let num = 0;
  let lastUnit = 1;
  const chars = [...s];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch in DIGIT) {
      num = DIGIT[ch];
      // 口語省略最後一個單位：一萬五、兩千五、三百五
      if (i === chars.length - 1 && i > 0 && (chars[i - 1] === "萬" || chars[i - 1] in UNIT) && lastUnit >= 100) {
        section += num * (chars[i - 1] === "萬" ? 1000 : lastUnit / 10);
        num = 0;
      }
    } else if (ch in UNIT) {
      const u = UNIT[ch];
      section += (num || (u === 10 ? 1 : 0)) * u;
      num = 0;
      lastUnit = u;
    } else if (ch === "萬") {
      section += num;
      total += section * 10000;
      section = 0;
      num = 0;
      lastUnit = 10000;
    }
  }
  return total + section + num;
}

/** 金額：兩萬、2萬元、一萬五、15000元、1.5萬 → 數字（元） */
export function parseAmount(text: string): number | null {
  const m = text.match(new RegExp(`((?:\\d+(?:\\.\\d+)?|${CN_NUM})+)\\s*(萬|千)?\\s*(元|塊|塊錢)?`));
  if (!m) return null;
  return amountFrom(m[1], m[2]);
}

export function amountFrom(numPart: string, unit?: string): number | null {
  if (/^\d+(\.\d+)?$/.test(numPart)) return Math.round(Number(numPart) * (unit === "萬" ? 10000 : unit === "千" ? 1000 : 1));
  return cnToNumber(numPart + (unit ?? ""));
}

/** 把句子切成子句（保留順序），供多意圖解析 */
export function splitClauses(s: string): string[] {
  return s
    .split(/[，。；！？\n]|(?:然後|另外|還有|順便|接著)/)
    .map((x) => x.trim())
    .filter(Boolean);
}
