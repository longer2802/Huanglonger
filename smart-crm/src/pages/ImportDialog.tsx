import { useState } from "react";
import { Modal, errToast, toast } from "../components/ui";
import { list, audit } from "../lib/db";
import { IMPORT_FIELDS, buildImportPreview, guessMapping, parseCsv, tagIdsByName, download, toCsv, type ImportRow, type Mapping, type ImportKey } from "../lib/csv";
import { blankCustomer, saveCustomer } from "../lib/store";

export default function ImportDialog({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<string[][] | null>(null);
  const [map, setMap] = useState<Mapping>({});
  const [preview, setPreview] = useState<ImportRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return errToast("CSV 檔案超過 5 MB");
    if (!/\.(csv|txt)$/i.test(f.name)) return errToast("請選擇 .csv 檔");
    try {
      const text = await f.text();
      const r = parseCsv(text);
      if (r.length < 2) throw new Error("檔案沒有資料列（第一列需為欄位名稱）");
      if (r.length > 5001) throw new Error("一次最多匯入 5000 位客戶");
      setRows(r);
      setMap(guessMapping(r[0]));
      setPreview(null);
      setFileName(f.name);
    } catch (e) {
      errToast(e);
    }
  };

  const check = async () => {
    if (!rows) return;
    if (map.name == null) return errToast("請指定「姓名」欄位");
    setPreview(buildImportPreview(rows, map, await list("customers")));
  };

  const ok = preview?.filter((r) => !r.errors.length && !r.duplicate) ?? [];

  const commit = async () => {
    setBusy(true);
    try {
      const tags = await list("tags");
      let n = 0;
      const unknownTags = new Set<string>();
      for (const r of ok) {
        const seg = tagIdsByName(r.segmentNames, tags, "segment");
        const need = tagIdsByName(r.needNames, tags, "need");
        [...seg.unknown, ...need.unknown].forEach((x) => unknownTags.add(x));
        await saveCustomer({ ...blankCustomer(), ...r.data, segmentTagIds: seg.ids, needTagIds: need.ids }, "CSV 匯入");
        n++;
      }
      await audit("import", "customers", undefined, `CSV 匯入 ${n} 筆（${fileName}）`);
      toast(`已匯入 ${n} 位客戶${unknownTags.size ? `；找不到的標籤已略過：${[...unknownTags].slice(0, 5).join("、")}` : ""}`);
      onClose();
    } catch (e) {
      errToast(e);
    } finally {
      setBusy(false);
    }
  };

  const sample = () => {
    download(
      "客戶匯入範本.csv",
      toCsv([
        IMPORT_FIELDS.map((f) => f.label),
        ["王範例", "0900-000-001", "sample@example.com", "sample_line", "1990/1/5", "女", "B", "台北市", "工程師", "範例公司", "朋友介紹", "上班族、家庭族群", "醫療保障", "（範例資料）"],
      ]),
    );
  };

  return (
    <Modal
      title="從 CSV 匯入客戶"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          {preview ? (
            <button className="btn btn-primary" disabled={!ok.length || busy} onClick={commit}>
              {busy ? "匯入中…" : `匯入 ${ok.length} 位`}
            </button>
          ) : (
            <button className="btn btn-primary" disabled={!rows} onClick={check}>
              檢查資料
            </button>
          )}
        </>
      }
    >
      <div className="form">
        <div className="notice">匯入只會「新增」客戶，絕不覆蓋既有資料。電話、Email 或「姓名＋生日」相同會判定為重複並略過。</div>
        <div className="inline">
          <input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} aria-label="選擇 CSV 檔" />
          <button className="btn btn-sm" onClick={sample}>
            下載範本
          </button>
        </div>
        {rows && (
          <fieldset>
            <legend>欄位對應（{rows.length - 1} 列資料）</legend>
            <div className="form form-2">
              {IMPORT_FIELDS.map((f) => (
                <label key={f.key} className="field">
                  <span>
                    {f.label}
                    {"required" in f && f.required && <b className="req">*</b>}
                  </span>
                  <select
                    value={map[f.key as ImportKey] ?? ""}
                    onChange={(e) => {
                      setMap({ ...map, [f.key]: e.target.value === "" ? undefined : Number(e.target.value) });
                      setPreview(null);
                    }}
                  >
                    <option value="">（不匯入）</option>
                    {rows[0].map((h, i) => (
                      <option key={i} value={i}>
                        {h || `第 ${i + 1} 欄`}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {preview && (
          <>
            <div className="inline">
              <span className="badge badge-ok">可匯入 {ok.length}</span>
              <span className="badge badge-warn">重複 {preview.filter((r) => r.duplicate).length}</span>
              <span className="badge badge-danger">錯誤 {preview.filter((r) => r.errors.length).length}</span>
            </div>
            <div className="table-wrap" style={{ maxHeight: 320 }}>
              <table>
                <thead>
                  <tr>
                    <th>列</th>
                    <th>姓名</th>
                    <th>電話</th>
                    <th>結果</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td>
                      <td>{r.data.name || "—"}</td>
                      <td>{r.data.phone}</td>
                      <td>
                        {r.errors.length ? (
                          <span className="badge badge-danger">{r.errors.join("；")}</span>
                        ) : r.duplicate ? (
                          <span className="badge badge-warn">重複：{r.duplicate}</span>
                        ) : (
                          <span className="badge badge-ok">可匯入</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
