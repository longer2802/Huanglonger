import { useEffect, useState } from "react";
import { Field, Loading, PageHeader, ask, errToast, toast } from "../components/ui";
import { useSettings } from "../lib/hooks";
import { saveSettings } from "../lib/store";
import { cycleLabel, DEFAULT_GRADE_CYCLES } from "../lib/contact";
import { DEFAULT_SALES_STAGES, DEFAULT_SERVICE_STAGES, type Grade, type Settings } from "../lib/types";

export default function SettingsPage() {
  const s = useSettings();
  const [f, setF] = useState<Settings | null>(null);
  const [cats, setCats] = useState("");
  useEffect(() => {
    if (s && !f) {
      setF(s);
      setCats(s.productCategories.join("\n"));
    }
  }, [s, f]);
  if (!s) return <Loading />;
  if (!f) return <Loading />;
  const save = async (patch: Partial<Settings>, msg = "已儲存設定") => {
    try {
      const n = await saveSettings(patch);
      setF(n);
      toast(msg);
    } catch (e) {
      errToast(e);
    }
  };

  return (
    <>
      <PageHeader title="系統設定" />
      <div className="form">
        <fieldset>
          <legend>個人與外觀</legend>
          <div className="form form-2">
            <Field label="你的稱呼（首頁問候用）">
              <input value={f.userName} onChange={(e) => setF({ ...f, userName: e.target.value })} onBlur={() => f.userName !== s.userName && save({ userName: f.userName.trim() })} maxLength={20} />
            </Field>
            <Field label="外觀">
              <select value={f.theme} onChange={(e) => save({ theme: e.target.value as Settings["theme"] })}>
                <option value="system">跟隨系統</option>
                <option value="light">淺色</option>
                <option value="dark">深色</option>
              </select>
            </Field>
          </div>
          <label className="check">
            <input type="checkbox" checked={f.maskSensitive} onChange={(e) => save({ maskSensitive: e.target.checked }, e.target.checked ? "已開啟敏感資料遮蔽" : "已關閉遮蔽")} />
            遮蔽電話、Email、生日年份（在客戶面前操作時使用）
          </label>
        </fieldset>

        <fieldset>
          <legend>語音秘書</legend>
          <label className="check">
            <input type="checkbox" checked={f.voiceTts !== false} onChange={(e) => save({ voiceTts: e.target.checked }, e.target.checked ? "已開啟語音回覆" : "已關閉語音回覆")} />
            語音回覆（由手機朗讀問題與結果，可隨時關閉）
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={!!f.voiceCloudConsent}
              onChange={(e) => save({ voiceCloudConsent: e.target.checked }, e.target.checked ? "已同意使用瀏覽器語音辨識" : "已停用瀏覽器語音辨識，改用文字輸入")}
            />
            允許使用瀏覽器語音辨識
          </label>
          <p className="small muted" style={{ margin: 0 }}>
            語音辨識由瀏覽器（Chrome／Safari 等）提供，聲音可能傳送到瀏覽器廠商的伺服器轉文字；本系統不保存錄音，也不使用付費 AI。不同意時仍可用鍵盤聽寫或打字，功能相同。
          </p>
        </fieldset>

        <fieldset>
          <legend>工作時間與每日容量</legend>
          <div className="small muted">工作日</div>
          <div className="chips">
            {["一", "二", "三", "四", "五", "六", "日"].map((w, i) => {
              const days = f.workDays?.length ? f.workDays : [1, 2, 3, 4, 5];
              const on = days.includes(i + 1);
              return (
                <button
                  key={w}
                  type="button"
                  className={`chip ${on ? "chip-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => {
                    const next = on ? days.filter((x) => x !== i + 1) : [...days, i + 1].sort();
                    if (next.length) save({ workDays: next });
                  }}
                >
                  週{w}
                </button>
              );
            })}
          </div>
          <div className="form form-2">
            <Field label="上班時間">
              <input type="time" value={f.workStart || "09:00"} onChange={(e) => e.target.value && save({ workStart: e.target.value })} />
            </Field>
            <Field label="下班時間">
              <input type="time" value={f.workEnd || "18:00"} onChange={(e) => e.target.value && save({ workEnd: e.target.value })} />
            </Field>
            <Field label="每日可處理件數" hint="超過時首頁會提醒，截止日不會自動延後">
              <input type="number" min={1} max={50} value={f.dailyCapacity || 8} onChange={(e) => setF({ ...f, dailyCapacity: Number(e.target.value) })} onBlur={() => f.dailyCapacity && f.dailyCapacity >= 1 && f.dailyCapacity <= 50 && save({ dailyCapacity: Math.round(f.dailyCapacity) })} />
            </Field>
            <Field label="休假日（每行一個，YYYY-MM-DD）">
              <textarea
                rows={2}
                defaultValue={(f.daysOff ?? []).join("\n")}
                onBlur={(e) => {
                  const v = e.target.value.split(/\s+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x));
                  save({ daysOff: v });
                }}
              />
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend>ABCD 定聯週期</legend>
          <p className="small muted" style={{ margin: 0 }}>
            下次應聯繫日 = 最近有效聯繫日 + 週期。以「月」計算時採日曆月份（例如 1/31 + 1 個月 = 2/28）。修改後會立即重算所有客戶。
          </p>
          {(["A", "B", "C", "D"] as Grade[]).map((g) => (
            <div key={g} className="inline">
              <b style={{ width: 40 }}>{g} 級</b>
              <input
                type="number"
                min={1}
                max={120}
                value={f.gradeCycles[g].n}
                onChange={(e) => setF({ ...f, gradeCycles: { ...f.gradeCycles, [g]: { ...f.gradeCycles[g], n: Number(e.target.value) } } })}
                style={{ width: 90 }}
                aria-label={`${g} 級週期數字`}
              />
              <select value={f.gradeCycles[g].unit} onChange={(e) => setF({ ...f, gradeCycles: { ...f.gradeCycles, [g]: { ...f.gradeCycles[g], unit: e.target.value as "day" | "month" } } })} style={{ width: 100 }} aria-label={`${g} 級週期單位`}>
                <option value="day">天</option>
                <option value="month">個月</option>
              </select>
              <span className="small muted">預設 {cycleLabel(DEFAULT_GRADE_CYCLES[g])}</span>
            </div>
          ))}
          <div className="inline">
            <Field label="提前幾天提醒「即將到期」">
              <input type="number" min={0} max={60} value={f.remindDays} onChange={(e) => setF({ ...f, remindDays: Number(e.target.value) })} style={{ width: 90 }} />
            </Field>
          </div>
          <div className="inline">
            <button className="btn btn-primary" onClick={() => save({ gradeCycles: f.gradeCycles, remindDays: f.remindDays }, "已更新週期並重新計算所有客戶")}>
              儲存週期設定
            </button>
            <button className="btn btn-ghost" onClick={() => save({ gradeCycles: structuredClone(DEFAULT_GRADE_CYCLES), remindDays: 3 }, "已恢復預設週期")}>
              恢復預設
            </button>
          </div>
        </fieldset>

        <StageEditor title="銷售八階段名稱" value={f.salesStages} defaults={DEFAULT_SALES_STAGES} onSave={(v) => save({ salesStages: v })} />
        <StageEditor title="服務六階段名稱" value={f.serviceStages} defaults={DEFAULT_SERVICE_STAGES} onSave={(v) => save({ serviceStages: v })} />

        <fieldset>
          <legend>商品類別</legend>
          <Field label="每行一個類別" hint="已使用中的類別刪除後，商品仍保留原類別名稱">
            <textarea value={cats} onChange={(e) => setCats(e.target.value)} rows={8} />
          </Field>
          <button
            className="btn btn-primary"
            onClick={() => {
              const v = [...new Set(cats.split("\n").map((x) => x.trim()).filter(Boolean))];
              if (!v.length) return errToast("至少要有一個類別");
              save({ productCategories: v });
            }}
          >
            儲存類別
          </button>
        </fieldset>

        <fieldset>
          <legend>共用裝置與本機資料</legend>
          <p className="small muted" style={{ margin: 0 }}>
            目前為單機個人版，不需要登入，資料只存在這個瀏覽器。若在共用電腦上使用過，離開前請先匯出備份，再清除本機資料。
          </p>
          <button
            className="btn btn-danger"
            onClick={async () => {
              const ok = await ask({
                title: "清除這台裝置上的所有資料",
                message: "會刪除這個瀏覽器中 本系統 的全部資料（正式資料、示範資料、照片、設定）。此動作無法復原，請先確認已匯出備份。",
                danger: true,
                confirmText: "永久清除",
                requireText: "清除資料",
              });
              if (!ok) return;
              try {
                const { resetDbForTest } = await import("../lib/db");
                await resetDbForTest();
                await new Promise<void>((res, rej) => {
                  const r = indexedDB.deleteDatabase("smart-crm");
                  r.onsuccess = () => res();
                  r.onerror = () => rej(r.error);
                  r.onblocked = () => rej(new Error("請關閉其他開著 本系統 的分頁後再試"));
                });
                try {
                  localStorage.removeItem("smart-crm-workspace");
                } catch {
                  /* ignore */
                }
                const keys = await caches?.keys?.();
                await Promise.all((keys ?? []).map((k) => caches.delete(k)));
                location.replace(location.pathname);
              } catch (e) {
                errToast(e);
              }
            }}
          >
            清除本機所有資料
          </button>
        </fieldset>
      </div>
    </>
  );
}

function StageEditor({ title, value, defaults, onSave }: { title: string; value: string[]; defaults: string[]; onSave: (v: string[]) => void }) {
  const [v, setV] = useState(value);
  return (
    <fieldset>
      <legend>{title}</legend>
      <p className="small muted" style={{ margin: 0 }}>
        只改名稱，不改變順序與數量；歷史紀錄以階段編號保存，改名後會一起更新顯示。
      </p>
      {v.map((x, i) => (
        <div key={i} className="inline">
          <b style={{ width: 24 }}>{i + 1}</b>
          <input value={x} onChange={(e) => setV(v.map((y, j) => (j === i ? e.target.value : y)))} maxLength={20} aria-label={`第 ${i + 1} 階段名稱`} style={{ flex: 1 }} />
        </div>
      ))}
      <div className="inline">
        <button
          className="btn btn-primary"
          onClick={() => {
            if (v.some((x) => !x.trim())) return errToast("階段名稱不能空白");
            onSave(v.map((x) => x.trim()));
          }}
        >
          儲存
        </button>
        <button className="btn btn-ghost" onClick={() => (setV(defaults), onSave(defaults))}>
          恢復預設
        </button>
      </div>
    </fieldset>
  );
}
