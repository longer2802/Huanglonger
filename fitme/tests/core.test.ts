import { describe, expect, it } from "vitest";
import { Local2DTryOnEngine } from "../src/engine/TryOnEngine";
import { parseChartText } from "../src/lib/chartText";
import { alphaBox, backgroundMask, garmentAnchors, silhouetteLandmarks, templateLandmarks } from "../src/lib/mask";
import { cellToCm, parseCell, recommend } from "../src/lib/sizing";
import type { BodyProfile, SizeChart } from "../src/lib/types";

const body: Pick<BodyProfile, "m" | "preference"> = { preference: "regular", m: { height: 170, weight: 62, shoulder: 44, chest: 90, waist: 76, hip: 94, upperBody: 66, leg: 100, inseam: 76, thigh: 54 } };
const tee = (rows: [string, number, number, number][], extra: Partial<SizeChart> = {}): SizeChart => ({
  unit: "cm", measureType: "garmentFull", stretch: "none", cut: "regular", confirmed: true, columns: ["shoulder", "chest", "length"],
  rows: rows.map(([size, s, c, l]) => ({ size, values: { shoulder: String(s), chest: String(c), length: String(l) } })), ...extra,
});

describe("尺寸表數值", () => {
  it("解析單值與範圍", () => {
    expect(parseCell("88")).toEqual({ lo: 88, hi: 88 });
    expect(parseCell("86～90")).toEqual({ lo: 86, hi: 90 });
    expect(parseCell("abc")).toBeNull();
  });
  it("只有平量的圍度欄位才乘 2，長度欄位不乘", () => {
    const flat = { unit: "cm" as const, measureType: "garmentFlat" as const };
    expect(cellToCm(flat, "chest", "50")).toEqual({ lo: 100, hi: 100 });
    expect(cellToCm(flat, "length", "68")).toEqual({ lo: 68, hi: 68 });
    expect(cellToCm({ unit: "cm", measureType: "garmentFull" }, "chest", "50")).toEqual({ lo: 50, hi: 50 });
  });
  it("英吋換算公分", () => {
    expect(cellToCm({ unit: "inch", measureType: "garmentFull" }, "chest", "40")).toEqual({ lo: 101.6, hi: 101.6 });
  });
});

describe("尺寸推薦", () => {
  const chart = tee([["S", 42, 92, 64], ["M", 43, 98, 67], ["L", 45, 102, 70], ["XL", 47, 108, 72]]);
  it("一般舒適：胸圍鬆量 8～12 → 推薦 M（98，鬆量 8）或 L（102，鬆量 12）中較好的", () => {
    const r = recommend(chart, body, "top");
    expect(r.status).toBe("ok");
    expect(["M", "L"]).toContain(r.best!.size);
    expect(r.alternative).toBeDefined();
    expect(r.sizes.find((s) => s.size === "S")!.excluded).toBe(false); // 92 只是鬆量 2：稍緊但沒有不足
  });
  it("合身偏好選較小、寬鬆偏好選較大", () => {
    const fit = recommend(chart, { ...body, preference: "fit" }, "top").best!.size;
    const loose = recommend(chart, { ...body, preference: "loose" }, "top").best!.size;
    const order = ["S", "M", "L", "XL"];
    expect(order.indexOf(fit)).toBeLessThan(order.indexOf(loose));
  });
  it("關鍵部位過小的尺寸被排除並說明原因", () => {
    const r = recommend(tee([["XS", 38, 84, 60], ["M", 43, 100, 67]]), body, "top");
    const xs = r.sizes.find((s) => s.size === "XS")!;
    expect(xs.excluded).toBe(true);
    expect(xs.reasons.join()).toMatch(/胸圍尺寸不足/);
    expect(r.best!.size).toBe("M");
  });
  it("缺少關鍵資料時不推薦", () => {
    const r = recommend(chart, { ...body, m: { height: 170, weight: 60 } }, "top");
    expect(r.status).toBe("insufficient");
    expect(r.best).toBeUndefined();
    expect(r.message).toMatch(/胸圍/);
    const noCol = recommend({ ...chart, columns: ["shoulder", "length"] }, body, "top");
    expect(noCol.status).toBe("insufficient");
  });
  it("尺寸表未確認時不推薦", () => {
    expect(recommend({ ...chart, confirmed: false }, body, "top").status).toBe("insufficient");
  });
  it("所有尺寸都太小 → 沒有合適尺寸", () => {
    const r = recommend(tee([["S", 38, 82, 60], ["M", 40, 86, 62]]), body, "top");
    expect(r.status).toBe("noFit");
    expect(r.message).toMatch(/沒有合適尺寸/);
  });
  it("高彈性布料容許較小尺寸", () => {
    const small = tee([["S", 42, 86, 64]]);
    expect(recommend(small, body, "top").status).toBe("noFit");
    expect(recommend({ ...small, stretch: "high" }, body, "top").status).toBe("ok");
  });
  it("平量尺寸表乘 2 後再比較", () => {
    const flat: SizeChart = { ...tee([["M", 43, 49, 67], ["L", 45, 51, 70]]), measureType: "garmentFlat" };
    const r = recommend(flat, body, "top");
    expect(r.status).toBe("ok");
    expect(r.best!.fields.find((f) => f.key === "chest")!.ease).toBeGreaterThan(5);
  });
  it("褲子：腰圍為必要欄位，臀圍與褲長一起判斷；褲長偏長只是黃色", () => {
    const pants: SizeChart = {
      unit: "cm", measureType: "garmentFull", stretch: "none", cut: "regular", confirmed: true, columns: ["waist", "hip", "outseam"],
      rows: [["S", 72, 92, 98], ["M", 78, 99, 101], ["L", 84, 106, 110]].map(([size, w, h, o]) => ({ size: String(size), values: { waist: String(w), hip: String(h), outseam: String(o) } })),
    };
    const r = recommend(pants, body, "bottom");
    expect(r.best!.size).toBe("M");
    expect(r.sizes.find((s) => s.size === "S")!.excluded).toBe(true);
    const L = r.sizes.find((s) => s.size === "L")!;
    expect(L.fields.find((f) => f.key === "outseam")!.status).toBe("yellow");
    expect(r.completeness).toBeCloseTo(3 / 5);
  });
  it("人體適用尺寸表：看身體是否落在範圍內", () => {
    const bodyChart: SizeChart = { unit: "cm", measureType: "body", stretch: "none", cut: "regular", confirmed: true, columns: ["chest"], rows: [{ size: "S", values: { chest: "80-84" } }, { size: "M", values: { chest: "88-92" } }, { size: "L", values: { chest: "96-100" } }] };
    const r = recommend(bodyChart, body, "top");
    expect(r.best!.size).toBe("M");
    expect(r.sizes.find((s) => s.size === "S")!.excluded).toBe(true);
  });
});

describe("尺寸表文字解析", () => {
  it("每列一個尺寸、平量", () => {
    const p = parseChartText("尺寸 肩寬 胸寬 衣長\nS 42 48 66\nM 44 50 68\nL 46 53 71\n(平量，單位cm)")!;
    expect(p.chart.measureType).toBe("garmentFlat");
    expect(p.chart.columns).toEqual(["shoulder", "chest", "length"]);
    expect(p.chart.rows.map((r) => r.size)).toEqual(["S", "M", "L"]);
    expect(p.chart.rows[1].values.chest).toBe("50");
  });
  it("每列一個部位、英吋", () => {
    const p = parseChartText("Size S M L\nWaist 28 30 32\nHip 36 38 40\nInseam 30 30 31\n(inch)")!;
    expect(p.chart.unit).toBe("inch");
    expect(p.chart.columns).toEqual(["waist", "hip", "inseam"]);
    expect(p.chart.rows[2].values.waist).toBe("32");
  });
  it("看不懂的文字回傳 null", () => {
    expect(parseChartText("今天天氣很好")).toBeNull();
  });
});

/** 合成測試圖：白底中間一個 T 字形的藍色上衣 */
function teeImage(w = 120, h = 120) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const paint = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([30, 60, 200, 255], (y * w + x) * 4);
  };
  paint(20, 20, 100, 45); // 袖子＋肩
  paint(35, 20, 85, 100); // 衣身
  return { data, width: w, height: h };
}

describe("去背與商品定位", () => {
  it("白底去背：背景透明、衣服保留", () => {
    const img = teeImage();
    const a = backgroundMask(img, 40);
    expect(a[5 * 120 + 5]).toBe(0);
    expect(a[60 * 120 + 60]).toBe(255);
    expect(alphaBox(a, 120, 120)).toMatchObject({ x0: 20, y0: 20, x1: 99, y1: 99 });
  });
  it("上衣定位：衣身寬取袖子以下", () => {
    const a = backgroundMask(teeImage(), 40);
    const an = garmentAnchors(a, 120, 120, "top");
    expect(an.refWidth).toBe(50);
    expect(an.ax).toBeCloseTo(59.5, 0);
  });
  it("一鍵試穿：上衣肩線對齊人體肩膀中心", () => {
    const eng = new Local2DTryOnEngine();
    const lm = templateLandmarks(undefined, 1, 1);
    const t = eng.autoPlace({ kind: "top", anchors: { ax: 60, ay: 26, refWidth: 50, refHeight: 80 }, landmarks: lm, photoW: 600, photoH: 1000 });
    expect(t.cx).toBeCloseTo(300, 0);
    expect(t.cy).toBeCloseTo(lm.shoulderL.y * 1000, 0);
    const sw = (lm.shoulderR.x - lm.shoulderL.x) * 600;
    expect(t.scale * 50).toBeCloseTo(sw * 1.1, 0);
  });
  it("一鍵試穿：褲子從腰到腳踝", () => {
    const eng = new Local2DTryOnEngine();
    const lm = templateLandmarks(undefined, 1, 1);
    const t = eng.autoPlace({ kind: "bottom", anchors: { ax: 50, ay: 0, refWidth: 40, refHeight: 200 }, landmarks: lm, photoW: 600, photoH: 1000 });
    expect(t.cy).toBeLessThan(lm.hipL.y * 1000);
    expect(t.cy + 200 * t.scale).toBeGreaterThan(lm.ankleL.y * 1000);
  });
  it("人體輪廓估算定位點", () => {
    const w = 100, h = 200;
    const a = new Uint8ClampedArray(w * h);
    const fill = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[y * w + x] = 255; };
    fill(44, 10, 56, 34); // 頭頸
    fill(30, 34, 70, 110); // 軀幹
    fill(36, 110, 48, 190); fill(52, 110, 64, 190); // 腿
    const lm = silhouetteLandmarks(a, w, h)!;
    expect(lm).not.toBeNull();
    expect(lm.shoulderL.x * w).toBeGreaterThan(28);
    expect(lm.shoulderR.x * w).toBeLessThan(72);
    expect(lm.ankleL.y * h).toBeGreaterThan(170);
  });
});

import { classifyError, generateOnline, OnlineError, validToken } from "../src/lib/onlineTryOn";
import { vi } from "vitest";

const calls: unknown[][] = [];
let mode: "ok" | "quota" = "ok";
vi.mock("@gradio/client", () => ({
  handle_file: (b: Blob) => ({ file: b }),
  Client: {
    connect: async (_id: string, _o: unknown) => ({
      submit: (_ep: string, data: unknown[]) => {
        calls.push(data);
        const n = calls.length;
        const events =
          mode === "quota"
            ? [{ type: "status", stage: "pending", position: 0 }, { type: "status", stage: "error", message: "You have exceeded your ZeroGPU runs limit." }]
            : [{ type: "status", stage: "pending", position: 2, eta: 30 }, { type: "status", stage: "pending" }, { type: "data", data: [{ url: `https://x/result${n}.png` }] }];
        return { cancel: async () => {}, async *[Symbol.asyncIterator]() { yield* events; } };
      },
    }),
  },
}));

describe("V3.2 線上生成（FASHN 官方 Hugging Face Space）", () => {
  it("token 格式", () => {
    expect(validToken("hf_abcdefghijklmnopqrstuvwxyz")).toBe(true);
    expect(validToken("abc")).toBe(false);
  });
  it("錯誤分類：額度、排隊已滿、服務無法使用", () => {
    expect(classifyError("You have exceeded your ZeroGPU runs limit.").code).toBe("quota");
    expect(classifyError("Queue is full").code).toBe("queue_full");
    expect(classifyError("Space is sleeping").code).toBe("unavailable");
  });
  it("上衣＋褲子分兩階段：先上衣，第二階段用第一階段的結果當人物照", async () => {
    calls.length = 0;
    mode = "ok";
    const fetchMock = vi.fn(async (u: string) => new Response(new Blob([u], { type: "image/png" })));
    vi.stubGlobal("fetch", fetchMock);
    const person = new Blob(["person"]);
    const top = new Blob(["top"]);
    const pants = new Blob(["pants"]);
    const seen: string[] = [];
    const r = await generateOnline({
      person,
      seed: 7,
      garments: [
        { image: pants, category: "pants", photoType: "model", label: "褲子" },
        { image: top, category: "tee", photoType: "flat-lay", label: "上衣" },
      ],
      onStatus: (s) => seen.push(`${s.stage}/${s.stages}:${s.phase}${s.position ? `#${s.position}` : ""}`),
      signal: { cancelled: false },
    });
    expect(calls.length).toBe(2);
    expect((calls[0][0] as { file: Blob }).file).toBe(person);
    expect((calls[0][1] as { file: Blob }).file).toBe(top);
    expect(calls[0].slice(2)).toEqual(["tops", "flat-lay", 30, 1.5, 7, true]);
    expect(await (calls[1][0] as { file: Blob }).file.text()).toBe("https://x/result1.png");
    expect(calls[1].slice(2, 4)).toEqual(["bottoms", "model"]);
    expect(await r.result.text()).toBe("https://x/result2.png");
    expect(await r.stage1!.text()).toBe("https://x/result1.png");
    expect(seen).toContain("1/2:queued#2");
    expect(seen).toContain("2/2:running");
    vi.unstubAllGlobals();
  });
  it("額度用完時丟出 quota 錯誤，不回傳任何圖片", async () => {
    calls.length = 0;
    mode = "quota";
    await expect(
      generateOnline({ person: new Blob(["p"]), seed: 1, garments: [{ image: new Blob(["t"]), category: "tee", photoType: "flat-lay", label: "上衣" }], onStatus: () => {}, signal: { cancelled: false } }),
    ).rejects.toMatchObject({ code: "quota" });
    expect(new OnlineError("x", "quota")).toBeInstanceOf(Error);
  });
});
