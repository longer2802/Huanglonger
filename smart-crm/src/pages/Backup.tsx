import { useState } from "react";
import { AlertTriangle, Database, Download, RotateCcw, Upload } from "lucide-react";
import { ErrorBox, Loading, PageHeader, ask, errToast, toast } from "../components/ui";
import { DEMO_WS, MAIN_WS, getSession, list, listAudit, restore, setWorkspace } from "../lib/db";
import { useLive } from "../lib/hooks";
import { exportBackup, parseBackup, restoreBackup } from "../lib/backup";
import { download } from "../lib/csv";
import { clearDemoData, loadDemoData } from "../lib/demo";
import { getSettings, ensureDefaultTags } from "../lib/store";
import { today } from "../lib/dates";
import { COLLECTIONS, type Collection } from "../lib/types";

const NAMES: Partial<Record<Collection, string>> = {
  customers: "客戶",
  contactLogs: "聯繫紀錄",
  salesOpportunities: "銷售機會",
  serviceCases: "服務案件",
  products: "商品",
  appointments: "預約",
  referrals: "轉介",
  tasks: "待辦",
  customerRelationships: "人脈關係",
};

export default function Backup() {
  const ws = getSession().workspaceId;
  const { data, error } = useLive(async () => {
    const deleted: { c: Collection; id: string; name: string; at: string }[] = [];
    for (const c of Object.keys(NAMES) as Collection[]) {
      for (const r of await list(c, { includeDeleted: true })) {
        if (r.deletedAt) deleted.push({ c, id: r.id, name: (r as { name?: string; title?: string }).name ?? (r as { title?: string }).title ?? r.id, at: r.deletedAt });
      }
    }
    let usage: string | null = null;
    try {
      const e = await navigator.storage?.estimate?.();
      if (e?.usage != null) usage = `${(e.usage / 1024 / 1024).toFixed(1)} MB${e.quota ? ` / 可用約 ${(e.quota / 1024 / 1024 / 1024).toFixed(1)} GB` : ""}`;
    } catch {
      /* 不支援 */
    }
    return { deleted: deleted.sort((a, b) => b.at.localeCompare(a.at)), audit: await listAudit(50), usage, persisted: (await navigator.storage?.persisted?.()) ?? null };
  });
  const [busy, setBusy] = useState<string | null>(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;

  const doExport = async () => {
    const ok = await ask({
      title: "匯出完整備份",
      message: "備份檔包含所有客戶個人資料與照片，檔案沒有加密。請存放在安全的地方（例如個人雲端硬碟），不要寄給他人或放在共用電腦。",
      confirmText: "匯出",
    });
    if (!ok) return;
    setBusy("export");
    try {
      const b = await exportBackup();
      download(`smart-crm-備份_${ws === DEMO_WS ? "示範_" : ""}${today()}.json`, JSON.stringify(b), "application/json");
      toast("備份檔已下載");
    } catch (e) {
      errToast(e);
    } finally {
      setBusy(null);
    }
  };

  const doImport = async (f?: File) => {
    if (!f) return;
    if (f.size > 500 * 1024 * 1024) return errToast("備份檔太大（超過 500 MB）");
    try {
      const b = parseBackup(await f.text());
      const n = Object.values(b.data).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
      const ok = await ask({
        title: "還原備份",
        message: (
          <>
            備份時間：{new Date(b.exportedAt).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}，共 {n} 筆資料、{b.files?.length ?? 0} 張照片。
            <br />
            還原會「合併」到目前的「{ws === DEMO_WS ? "示範資料" : "正式資料"}」：同一筆資料保留較新的版本，<b>不會刪除</b>你目前的資料。
          </>
        ),
        confirmText: "還原",
      });
      if (!ok) return;
      setBusy("import");
      const s = await restoreBackup(b);
      toast(`還原完成：新增 ${s.added}、更新 ${s.updated}、略過 ${s.skipped}、照片 ${s.files}`);
    } catch (e) {
      errToast(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="資料備份" sub={`目前：${ws === DEMO_WS ? "示範資料" : "正式資料"}`} />
      <div className="notice notice-warn" style={{ marginBottom: 12 }}>
        <AlertTriangle size={16} />
        <div>
          資料存在這台裝置的瀏覽器裡。<b>清除瀏覽器資料、使用無痕模式、或換手機都會遺失資料</b>，請定期匯出備份。共用電腦請勿使用，或用完後到「系統設定」清除本機資料。
          {data.persisted === false && <div>此瀏覽器尚未授予「永久儲存」，空間不足時可能被自動清除。</div>}
        </div>
      </div>

      <div className="grid grid-1 grid-2">
        <div className="card">
          <h3>
            <Download size={16} /> 匯出備份
          </h3>
          <p className="small muted">把目前資料空間的全部資料與照片，存成一個 .json 檔。</p>
          <button className="btn btn-primary" onClick={doExport} disabled={!!busy}>
            {busy === "export" ? "匯出中…" : "匯出完整備份"}
          </button>
          {data.usage && <p className="small muted">本機已用空間：{data.usage}</p>}
        </div>
        <div className="card">
          <h3>
            <Upload size={16} /> 還原備份
          </h3>
          <p className="small muted">選擇之前匯出的 .json 備份檔。還原採合併方式，不會刪除現有資料。</p>
          <label className={`btn ${busy ? "" : "btn-secondary"}`} aria-disabled={!!busy}>
            {busy === "import" ? "還原中…" : "選擇備份檔"}
            <input type="file" accept="application/json,.json" hidden disabled={!!busy} onChange={(e) => (doImport(e.target.files?.[0]), (e.target.value = ""))} />
          </label>
        </div>
        <div className="card">
          <h3>
            <Database size={16} /> 示範資料
          </h3>
          <p className="small muted">匿名虛構的客戶、商品與案件，存在獨立的「示範資料」空間，和正式資料完全分開。</p>
          <div className="inline">
            <button
              className="btn"
              disabled={!!busy}
              onClick={async () => {
                if (!(await ask({ title: "載入示範資料", message: "會切換到「示範資料」空間並重新產生示範資料（原本的示範資料會被清除，正式資料不受影響）。", confirmText: "載入" }))) return;
                setBusy("demo");
                try {
                  const n = await loadDemoData();
                  toast(`已載入 ${n} 位示範客戶`);
                  location.hash = "#/";
                } catch (e) {
                  errToast(e);
                } finally {
                  setBusy(null);
                }
              }}
            >
              {busy === "demo" ? "載入中…" : "載入示範資料"}
            </button>
            <button
              className="btn btn-ghost"
              disabled={!!busy}
              onClick={async () => {
                if (!(await ask({ title: "清除示範資料", message: "清除所有示範資料並回到正式資料。", danger: true, confirmText: "清除" }))) return;
                await clearDemoData();
                setWorkspace(MAIN_WS);
                await getSettings();
                await ensureDefaultTags();
                toast("已清除示範資料");
                location.hash = "#/";
              }}
            >
              清除示範資料
            </button>
          </div>
        </div>
      </div>

      <h2 className="section-title">已刪除資料（{data.deleted.length}）</h2>
      {data.deleted.length === 0 ? (
        <p className="muted small">沒有已刪除的資料</p>
      ) : (
        <div className="list">
          {data.deleted.slice(0, 50).map((d) => (
            <div key={d.c + d.id} className="item" style={{ cursor: "default" }}>
              <span className="badge">{NAMES[d.c]}</span>
              <div className="row-main">
                <b>{d.name}</b>
                <div className="meta">刪除於 {new Date(d.at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}</div>
              </div>
              <button
                className="btn btn-sm"
                onClick={async () => {
                  try {
                    await restore(d.c, d.id);
                    toast(`已還原「${d.name}」`);
                  } catch (e) {
                    errToast(e);
                  }
                }}
              >
                <RotateCcw size={14} /> 還原
              </button>
            </div>
          ))}
        </div>
      )}

      <h2 className="section-title">操作紀錄（最近 50 筆）</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>時間</th>
              <th>動作</th>
              <th>資料</th>
              <th>說明</th>
            </tr>
          </thead>
          <tbody>
            {data.audit.map((a) => (
              <tr key={a.id}>
                <td style={{ whiteSpace: "nowrap" }}>{new Date(a.at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "short", timeStyle: "short" })}</td>
                <td>{a.action}</td>
                <td>{NAMES[a.entity as Collection] ?? a.entity}</td>
                <td>{a.detail ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">共 {COLLECTIONS.length} 種資料表。</p>
    </>
  );
}
