import { describe, expect, it } from "vitest";
import { buildImportPreview, guessMapping, parseCsv, safeCell, toCsv } from "../lib/csv";
import { buildIcs } from "../lib/ics";
import type { Customer } from "../lib/types";

describe("CSV", () => {
  it("防範公式注入", () => {
    expect(safeCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(safeCell("+886")).toBe("'+886");
    expect(safeCell("-1")).toBe("'-1");
    expect(safeCell("@cmd")).toBe("'@cmd");
    expect(safeCell('a,"b"')).toBe('"a,""b"""');
    expect(toCsv([["a", "=1"]]).startsWith("﻿")).toBe(true);
  });
  it("解析引號、逗號、換行", () => {
    expect(parseCsv('a,b\r\n"x,1","y\n2"\n')).toEqual([["a", "b"], ["x,1", "y\n2"]]);
  });
  it("匯入預覽：錯誤與重複（既有客戶、檔案內重複）", () => {
    const rows = parseCsv(["姓名,電話,Email,生日,等級", "甲,0912345678,,1990/1/5,A", ",0911,,,", "乙,0912-345-678,,,B", "丙,,c@x.com,abc,Z", "丁,,d@x.com,,", "戊,,D@X.com,,"].join("\n"));
    const m = guessMapping(rows[0]);
    expect(m).toMatchObject({ name: 0, phone: 1, email: 2, birthday: 3, grade: 4 });
    const existing = [{ id: "e", name: "老客戶", code: "C00001", phone: "0912345678" } as Customer];
    const p = buildImportPreview(rows, m, existing);
    expect(p[0].duplicate).toContain("老客戶");
    expect(p[0].data.birthday).toBe("1990-01-05");
    expect(p[1].errors.join()).toContain("姓名");
    expect(p[2].duplicate).toContain("老客戶");
    expect(p[3].errors.join()).toMatch(/等級|生日|Email/);
    expect(p[4].duplicate).toBeUndefined();
    expect(p[5].duplicate).toContain("第 6 列");
  });
});

describe("ICS", () => {
  it("產生合法行事曆，含時間、全天與折行", () => {
    const ics = buildIcs(
      [{ id: "a1", title: "見面, 談;方案", date: "2026-12-04", time: "23:30", durationMin: 60, note: "很長".repeat(60) } as never],
      [{ key: "contact:c:2026-12-05", title: "定聯", effectiveDue: "2026-12-05", done: false, source: "contact" } as never],
    );
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART;TZID=Asia/Taipei:20261204T233000");
    expect(ics).toContain("DTEND;TZID=Asia/Taipei:20261205T003000");
    expect(ics).toContain("SUMMARY:見面\\, 談\\;方案");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261205");
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});
