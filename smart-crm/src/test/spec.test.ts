// 規格對照：預設標籤、銷售八階段、服務六階段、商品類別必須與需求規格一致。
import { describe, expect, it } from "vitest";
import { DEFAULT_NEEDS, DEFAULT_SEGMENTS } from "../lib/store";
import { DEFAULT_PRODUCT_CATEGORIES, DEFAULT_SALES_STAGES, DEFAULT_SERVICE_STAGES } from "../lib/types";

describe("預設值符合規格", () => {
  it("客戶族群 14 個", () => {
    expect(DEFAULT_SEGMENTS).toEqual(["學生", "社會新鮮人", "上班族", "公教人員", "自營商", "企業主", "高資產客戶", "單身族群", "新婚夫妻", "家庭族群", "新手父母", "中年族群", "準退休族群", "退休族群"]);
  });
  it("需求標籤 19 個", () => {
    expect(DEFAULT_NEEDS).toEqual(["醫療保障", "意外保障", "家庭保障", "退休規劃", "資產累積", "資產傳承", "稅務規劃", "教育基金", "置產需求", "首次購屋", "換屋需求", "交通通勤", "汽車換購", "健康管理", "現金流需求", "生活品質", "創業需求", "工作效率", "學習成長"]);
  });
  it("銷售八階段、服務六階段、商品類別", () => {
    expect(DEFAULT_SALES_STAGES).toEqual(["問候開門", "資訊收集", "需求分析", "建議事項", "解決方案", "遞解成交", "成交見證", "要求轉介介紹"]);
    expect(DEFAULT_SERVICE_STAGES).toEqual(["邀約聯繫", "問題收整", "優先次序", "排定行程", "處理問題或售後服務", "贈與感謝"]);
    expect(DEFAULT_PRODUCT_CATEGORIES).toEqual(["房屋", "土地", "汽車", "保險", "金融商品", "健康商品", "實體商品", "數位商品", "課程", "顧問服務", "其他"]);
  });
});
