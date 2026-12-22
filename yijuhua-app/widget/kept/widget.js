// 一句話記帳：主畫面小工具。按麥克風鍵打開一句話記帳，在 App 裡按確認就能說一句話記一筆
const APP = "https://app-63aa1609.base44.app/";
const LEDGER = "https://app-63aa1609.base44.app/ledger";
const EXAMPLES = ["早餐 65", "午餐 120，飲料 50", "加油 800"];
const STEPS = ["按下麥克風鍵", "說一句話", "確認後就記好"];

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const LIME = "#C8F000", KEY_INK = "#1A2400";
const { t, second, well, muted, root: base } = system({ ground: { light: "#161616", dark: "#161616" }, well: { light: "#262626", dark: "#262626" }, ink: { light: "#FFFFFF", dark: "#FFFFFF" }, gray: { light: "#FFFFFFB8", dark: "#FFFFFFB8" }, accent: LIME, muted: { light: "#FFFFFF9E", dark: "#FFFFFF9E" } });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };

// 主角：一顆像收銀機按鍵的萊姆綠麥克風鍵，整顆都能按
const micKey = (w, h, words, iconSize = 34, margin = { horizontal: -4, bottom: -4 }) =>
  Link(APP, ZStack({ width: w, height: h, margin, background: LIME, cornerRadius: "concentric", accentable: true },
    VStack({ spacing: 6 },
      Icon("microphone", { font: iconSize, style: "fill", color: KEY_INK, label: "語音記帳" }),
      words ? t(words, 17, "bold", { color: KEY_INK }) : null)));

const ledgerLink = (o = {}) => Link(LEDGER, HStack({ spacing: 6, height: 32, padding: { horizontal: 12 }, border: { color: { color: "#FFFFFF", opacity: 0.25 }, width: 1 }, cornerRadius: 16, ...o },
  Icon("book-open", { font: 17, color: "#FFFFFF" }), t("看帳本", 15, "semibold", { padding: { trailing: 4 } })));

const title = (font = 20, o = {}) => VStack({ align: "leading", spacing: 8, ...o }, t("一句話記帳", font, "bold"), second("說一句話，馬上記一筆", 15, { lineLimit: 2 }));

const examples = () => VStack({ align: "leading", spacing: 6, ...LEFT },
  second("這樣說就可以", 13, { color: muted }),
  EXAMPLES.map(s => HStack({ spacing: 8 }, Icon("chat", { font: 17, color: LIME }), t("「" + s + "」", 15, "semibold", LEFT))));

const steps = () => VStack({ align: "leading", spacing: 6, ...LEFT },
  second("怎麼用", 13, { color: muted }),
  STEPS.map((s, i) => HStack({ spacing: 10 },
    t(String(i + 1), 13, "bold", { color: KEY_INK, width: 24, height: 24, background: LIME, clip: "circle", textAlign: "center" }),
    t(s, 15, "regular", LEFT))));

widget = {
  layout: 2,
  initialState: {},
  render(ctx) {
    const f = ctx.family, W = ctx.width - 40, H = ctx.height - 40;
    if (f === "small")
      return VStack({ ...base, align: "leading", spacing: 8 }, t("一句話記帳", 15, "semibold"), micKey(W + 8, H - 22, "記一筆", 34));
    if (f === "medium")
      return HStack({ ...base, spacing: 16 },
        VStack({ align: "leading", spacing: 0, ...FULL, frameAlign: "leading" }, title(20), Spacer({ minLength: 8 }), ledgerLink()),
        micKey(132, H + 8, "按下記帳", 40, { vertical: -4, trailing: -4 }));
    if (f === "extraWide")
      return HStack({ ...base, align: "top", spacing: 32 },
        VStack({ align: "leading", spacing: 16, ...FULL }, title(28), micKey((W - 32) / 2 + 8, H - 72, "說一句話記一筆", 48)),
        VStack({ align: "leading", spacing: 16, ...FULL }, examples(), steps(), Spacer({ minLength: 0 }), ledgerLink()));
    const xl = f === "extraLarge";
    return VStack({ ...base, align: "leading", spacing: 16 },
      HStack({ align: "top", spacing: 8 }, title(28, LEFT), ledgerLink({ margin: { trailing: -4 } })),
      micKey(W + 8, xl ? 250 : 110, "說一句話記一筆", 48, { horizontal: -4 }),
      examples(),
      Spacer({ minLength: 0 }));
  },
  extraWide: ctx => widget.render(ctx),
};
