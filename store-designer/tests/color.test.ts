import { describe, it, expect } from "vitest";
import { bold, isPale, readableOn, contrast, boldBrand } from "../src/core/color";

describe("太淡的品牌色自動加深", () => {
  it("淡黃、淺粉會被加深，深色保持不變", () => {
    expect(isPale("#f1e3a2")).toBe(true);
    expect(isPale("#2f5d46")).toBe(false);
    expect(bold("#2f5d46")).toBe("#2f5d46");
    expect(isPale(bold("#f1e3a2"))).toBe(false);
    expect(isPale(bold("#f8d0dc"))).toBe(false);
    expect(contrast(bold("#f1e3a2"), "#e9ecee")).toBeGreaterThan(contrast("#f1e3a2", "#e9ecee") * 1.2);
  });
  it("文字顏色對比不夠時自動換成看得清楚的顏色", () => {
    expect(readableOn("#f1e3a2", "#ffffff")).toBe("#1f1d1a");
    expect(readableOn("#2f5d46", "#fbf6ea")).toBe("#fbf6ea");
    expect(contrast(readableOn("#e3b52f", "#ffffff"), "#e3b52f")).toBeGreaterThanOrEqual(3);
  });
  it("品牌色都夠深時原樣回傳", () => {
    const b = { primary: "#2f5d46", secondary: "#b8332b", accent: "#fbf6ea" };
    expect(boldBrand(b)).toBe(b);
    expect(boldBrand({ ...b, secondary: "#f1e3a2" }).secondary).not.toBe("#f1e3a2");
  });
});
