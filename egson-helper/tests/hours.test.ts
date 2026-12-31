import { describe, it, expect } from "vitest";
import { overtimeHours, summarizeDay, hm } from "../api/_lib/hours";

const T = (d: string, t: string) => new Date(`${d}T${t}:00+08:00`);
const shift = { start_time: "10:00", end_time: "19:00" };

describe("加班規則：每 30 分鐘一段，超過 20 分鐘算 0.5 小時", () => {
  it.each([[0, 0], [19, 0], [20, 0.5], [49, 0.5], [50, 1], [79, 1], [80, 1.5], [110, 2], [140, 2.5]])("晚走 %i 分 → %f 小時", (m, h) => {
    expect(overtimeHours(m)).toBe(h);
  });
});

describe("每日工時", () => {
  it("正常上下班：工時＝下班−上班，晚走 50 分算 1 小時加班", () => {
    const r = summarizeDay("2027-01-08", [{ kind: "in", at: T("2027-01-08", "09:55"), flag: "ok" }, { kind: "out", at: T("2027-01-08", "19:50"), flag: "ok" }], shift, "2027-02-01");
    expect(r).toMatchObject({ in: "09:55", out: "19:50", worked_min: 595, ot_min: 50, ot_hours: 1, missing: null });
    expect(hm(r.worked_min)).toBe("9:55");
  });
  it("晚走 15 分不算加班", () => {
    const r = summarizeDay("2027-01-08", [{ kind: "in", at: T("2027-01-08", "10:00"), flag: "ok" }, { kind: "out", at: T("2027-01-08", "19:15"), flag: "ok" }], shift, "2027-02-01");
    expect(r).toMatchObject({ ot_min: 15, ot_hours: 0 });
  });
  it("早退：沒有加班、工時照實算", () => {
    const r = summarizeDay("2027-01-08", [{ kind: "in", at: T("2027-01-08", "10:00"), flag: "ok" }, { kind: "out", at: T("2027-01-08", "18:00"), flag: "early" }], shift, "2027-02-01");
    expect(r).toMatchObject({ worked_min: 480, ot_min: 0, ot_hours: 0, out_flag: "early" });
  });
  it("跨夜班：下班在隔天凌晨，加班從隔天的下班時間起算", () => {
    const night = { start_time: "22:00", end_time: "06:00" };
    const r = summarizeDay("2027-01-08", [{ kind: "in", at: T("2027-01-08", "22:00"), flag: "ok" }, { kind: "out", at: T("2027-01-09", "06:30"), flag: "ok" }], night, "2027-02-01");
    expect(r).toMatchObject({ out: "06:30", out_next_day: true, worked_min: 510, ot_min: 30, ot_hours: 0.5 });
  });
  it("缺下班卡要補登；今天還在上班不算缺卡；缺上班卡也標出來", () => {
    const only = [{ kind: "in", at: T("2027-01-08", "10:00"), flag: "ok" }];
    expect(summarizeDay("2027-01-08", only, shift, "2027-02-01")).toMatchObject({ missing: "out", worked_min: 0, working: false });
    expect(summarizeDay("2027-01-08", only, shift, "2027-01-08")).toMatchObject({ missing: null, working: true });
    expect(summarizeDay("2027-01-08", [{ kind: "out", at: T("2027-01-08", "19:00"), flag: "ok" }], shift, "2027-02-01")).toMatchObject({ missing: "in", worked_min: 0 });
  });
  it("沒有班別：工時照算，加班算 0", () => {
    const r = summarizeDay("2027-01-08", [{ kind: "in", at: T("2027-01-08", "10:00"), flag: "ok" }, { kind: "out", at: T("2027-01-08", "21:00"), flag: "ok" }], null, "2027-02-01");
    expect(r).toMatchObject({ worked_min: 660, ot_hours: 0 });
  });
  it("補登的原因會列在明細", () => {
    const r = summarizeDay("2027-01-08", [{ kind: "in", at: T("2027-01-08", "10:00"), flag: "manual", note: "手機沒電", created_by_name: "小妤" }], shift, "2027-02-01");
    expect(r.notes).toEqual(["上班補登：手機沒電（小妤）"]);
  });
});
