// 更多：供應商、庫存位置、異動紀錄、設定與備份。
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Download, FileSpreadsheet, Pencil, Plus, Trash2, Truck, MapPin, History, Upload } from "lucide-react";
import { daysSinceBackup, download, lastBackup, markBackup } from "../lib/backup";
import { decodeBytes, movementsCsv, planImport, productsCsv, suppliersCsv } from "../lib/csv";
import { md, today } from "../lib/dates";
import { money, qtyText } from "../lib/logic";
import { clearAll, deleteLocation, exportJson, getData, importJson, importTable, moveLocation, saveLocation, saveSettings, undoBatch, useData } from "../lib/store";
import type { Movement } from "../lib/types";
import { Empty, Field, Modal, ask, errToast, toast } from "../ui";

export default function More() {
  const d = useData()!;
  const days = daysSinceBackup();
  const links = [
    { to: "/settings", icon: Download, label: "備份・匯出・匯入", sub: days == null ? "還沒備份過，建議現在匯出" : `上次備份：${days === 0 ? "今天" : `${days} 天前`}・Excel 表格・設定` },
    { to: "/suppliers", icon: Truck, label: "供應商管理", sub: `${d.suppliers.length} 家` },
    { to: "/locations", icon: MapPin, label: "庫存位置", sub: d.locations.map((l) => l.name).join("、") || "還沒有設定" },
    { to: "/log", icon: History, label: "異動紀錄", sub: "查看與復原進貨、銷貨、盤點" },
  ];
  return (
    <div className="page">
      <h1>更多</h1>
      <ul className="menu">
        {links.map((l) => (
          <li key={l.to}>
            <a href={"#" + l.to}>
              <l.icon size={22} />
              <span className="grow">
                <b>{l.label}</b>
                <small className="muted">{l.sub}</small>
              </span>
              <ChevronRight size={18} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Locations() {
  const d = useData()!;
  const [edit, setEdit] = useState<{ id?: string; name: string } | null>(null);
  const save = async () => {
    try {
      await saveLocation(edit!);
      toast("已儲存");
      setEdit(null);
    } catch (e) {
      errToast(e);
    }
  };
  const del = async (id: string, name: string) => {
    const used = d.products.filter((p) => p.locationId === id).length;
    if (!(await ask({ title: `刪除「${name}」`, message: used ? `有 ${used} 項產品放在這裡，刪除後會改成「未指定位置」。` : "確定要刪除嗎？", ok: "刪除", danger: true }))) return;
    await deleteLocation(id).then(() => toast("已刪除"), errToast);
  };
  return (
    <div className="page">
      <div className="page-head">
        <h1>庫存位置</h1>
        <button className="btn btn-primary" onClick={() => setEdit({ name: "" })}>
          <Plus size={18} /> 新增區塊
        </button>
      </div>
      <p className="muted small">例如工作台、冰箱區、冷凍庫、庫房。銷貨時可以依位置點貨扣庫存；順序也是銷貨頁的順序。</p>
      {!d.locations.length ? (
        <Empty>還沒有庫存位置</Empty>
      ) : (
        <ul className="items">
          {d.locations.map((l, i) => (
            <li key={l.id} className="item">
              <div className="item-main">
                <div className="item-name">{l.name}</div>
                <div className="item-sub">{d.products.filter((p) => p.locationId === l.id).length} 項產品</div>
              </div>
              <div className="row-btns">
                <button className="icon-btn" onClick={() => moveLocation(l.id, -1).catch(errToast)} disabled={i === 0} aria-label={`${l.name} 往上`}>
                  <ArrowUp size={18} />
                </button>
                <button className="icon-btn" onClick={() => moveLocation(l.id, 1).catch(errToast)} disabled={i === d.locations.length - 1} aria-label={`${l.name} 往下`}>
                  <ArrowDown size={18} />
                </button>
                <button className="icon-btn" onClick={() => setEdit({ id: l.id, name: l.name })} aria-label={`重新命名 ${l.name}`}>
                  <Pencil size={18} />
                </button>
                <button className="icon-btn" onClick={() => del(l.id, l.name)} aria-label={`刪除 ${l.name}`}>
                  <Trash2 size={18} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {edit && (
        <Modal
          title={edit.id ? "重新命名" : "新增區塊"}
          onClose={() => setEdit(null)}
          footer={
            <>
              <button className="btn" onClick={() => setEdit(null)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={save} disabled={!edit.name.trim()}>
                儲存
              </button>
            </>
          }
        >
          <Field label="區塊名稱">
            <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} aria-label="區塊名稱" placeholder="例如 冰箱區" />
          </Field>
        </Modal>
      )}
    </div>
  );
}

const TYPE: Record<Movement["type"], string> = { in: "進貨", out: "銷貨", adjust: "盤點" };

export function Log() {
  const d = useData()!;
  const [n, setN] = useState(30);
  const batches = new Map<string, Movement[]>();
  for (const m of [...d.movements].sort((a, b) => b.at.localeCompare(a.at))) batches.set(m.batch, [...(batches.get(m.batch) ?? []), m]);
  const list = [...batches.values()];
  const pname = (id: string) => d.products.find((p) => p.id === id);
  const undo = async (ms: Movement[]) => {
    const t = TYPE[ms[0].type];
    if (!(await ask({ title: `復原這筆${t}`, message: `會把 ${ms.length} 項的庫存還原${ms[0].type === "in" ? "，進貨時改過的單價也會還原" : ""}。`, ok: "復原", danger: true }))) return;
    await undoBatch(ms[0].batch).then(() => toast(`已復原${t}`), errToast);
  };
  return (
    <div className="page">
      <h1>異動紀錄</h1>
      {!list.length ? (
        <Empty>還沒有進貨、銷貨或盤點紀錄</Empty>
      ) : (
        <>
          <ul className="items">
            {list.slice(0, n).map((ms) => {
              const m0 = ms[0];
              const loc = d.locations.find((l) => l.id === m0.locationId)?.name;
              return (
                <li key={m0.batch} className="item log">
                  <div className="item-main">
                    <div className="item-name">
                      <span className={`tag tag-${m0.type}`}>{TYPE[m0.type]}</span> {md(m0.date)}
                      {m0.date === today() && <span className="muted small"> 今天</span>}
                      {m0.type === "out" && loc && <span className="muted small">・{loc}</span>}
                    </div>
                    <div className="item-sub">
                      {ms
                        .map((m) => {
                          const p = pname(m.productId);
                          return `${p?.name ?? "（已刪除）"} ${m.type === "adjust" && m.qty > 0 ? "+" : ""}${qtyText(m.qty)}${p?.unit ?? ""}`;
                        })
                        .join("、")}
                    </div>
                    {m0.type === "in" && <div className="item-sub">金額 {money(ms.reduce((s, m) => s + m.qty * m.unitPrice, 0))}</div>}
                  </div>
                  <button className="btn btn-sm" onClick={() => undo(ms)}>
                    復原
                  </button>
                </li>
              );
            })}
          </ul>
          {list.length > n && (
            <button className="btn btn-block" onClick={() => setN(n + 30)}>
              顯示更多
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** 下載完整備份（JSON）並記錄備份日期；總覽的提醒也用這個 */
export function backupNow() {
  download(`inventory-backup-${today()}.json`, exportJson(), "application/json");
  markBackup();
  toast("已匯出備份檔，請存到雲端硬碟或傳到 LINE 保存");
}

export function SettingsPage() {
  const d = useData()!;
  const [days, setDays] = useState(String(d.settings.volatilityDays));
  const [count, setCount] = useState(String(d.settings.volatilityCount));
  const [, bump] = useState(0);
  const jsonFile = useRef<HTMLInputElement>(null);
  const csvFile = useRef<HTMLInputElement>(null);
  const last = lastBackup();
  const saveVol = () =>
    saveSettings({ volatilityDays: Math.round(Number(days)), volatilityCount: Math.round(Number(count)) }).then(() => toast("已儲存"), errToast);
  const csv = (name: string, text: string) => {
    download(`${name}-${today()}.csv`, text, "text/csv;charset=utf-8");
    toast("已匯出，可用 Excel 開啟");
  };
  const restore = async (f: File) => {
    if (!(await ask({ title: "匯入備份", message: "會用備份檔的內容取代這台裝置上目前的全部資料，確定嗎？", ok: "匯入", danger: true }))) return;
    try {
      await importJson(await f.text());
      toast("匯入完成");
    } catch (e) {
      errToast(e);
    }
  };
  const importSheet = async (f: File) => {
    try {
      const text = decodeBytes(await f.arrayBuffer());
      const plan = planImport(text, getData(), new Date().toISOString());
      const what = plan.kind === "products" ? "產品" : "供應商";
      const extra = [plan.newSuppliers.length && `新供應商 ${plan.newSuppliers.length} 家`, plan.newLocations.length && `新庫存位置 ${plan.newLocations.length} 個`].filter(Boolean).join("、");
      const ok = await ask({
        title: `匯入${what}表格`,
        message: `新增 ${plan.added} 項、更新 ${plan.updated} 項${what}${extra ? `，並建立${extra}` : ""}。\n同名的${what}會被表格內容覆蓋${plan.kind === "products" ? "；庫存有變動的會記成盤點調整" : ""}。`,
        ok: "匯入",
      });
      if (!ok) return;
      const r = await importTable(text);
      toast(`已匯入：新增 ${r.added}、更新 ${r.updated}`);
    } catch (e) {
      errToast(e);
    }
  };
  const wipe = async () => {
    if (!(await ask({ title: "清除全部資料", message: "會刪除這台裝置上的產品、供應商、位置與所有紀錄，無法復原。建議先匯出備份。", ok: "全部清除", danger: true }))) return;
    if (!(await ask({ title: "再確認一次", message: "真的要清除全部資料嗎？", ok: "確定清除", danger: true }))) return;
    await clearAll().then(() => toast("已清除"), errToast);
  };
  return (
    <div className="page">
      <h1>備份・匯出・匯入</h1>
      <section className="card">
        <h2>
          <Download size={18} /> 完整備份
        </h2>
        <p className="muted small">
          資料只存在這台裝置的瀏覽器。匯出的備份檔包含全部產品、供應商、位置與進銷紀錄，請存到雲端硬碟、Email 或 LINE；換手機或資料不見時再匯入還原。
        </p>
        <p className="small">
          上次備份：<b>{last ? `${md(last)}${last === today() ? "（今天）" : ""}` : "還沒備份過"}</b>
        </p>
        <div className="btn-row">
          <button
            className="btn btn-primary"
            onClick={() => {
              backupNow();
              bump((x) => x + 1);
            }}
          >
            <Download size={18} /> 匯出備份檔
          </button>
          <button className="btn" onClick={() => jsonFile.current?.click()}>
            <Upload size={18} /> 匯入備份檔
          </button>
          <input
            ref={jsonFile}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="選擇備份檔"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void restore(f);
            }}
          />
        </div>
      </section>
      <section className="card">
        <h2>
          <FileSpreadsheet size={18} /> Excel 表格
        </h2>
        <p className="muted small">匯出成 Excel 可以開的表格（CSV），方便列印、對帳或給會計。</p>
        <div className="btn-row">
          <button className="btn" onClick={() => csv("products", productsCsv(d))} disabled={!d.products.length}>
            匯出產品
          </button>
          <button className="btn" onClick={() => csv("suppliers", suppliersCsv(d))} disabled={!d.suppliers.length}>
            匯出供應商
          </button>
          <button className="btn" onClick={() => csv("movements", movementsCsv(d))} disabled={!d.movements.length}>
            匯出進銷紀錄
          </button>
        </div>
        <p className="muted small sheet-help">
          大量新增或修改：先匯出產品（或供應商）表格，在 Excel 裡修改或往下新增，存檔後再匯入。名稱相同的會更新，新的名稱會新增；表格裡寫到的供應商、庫存位置如果還沒有，會自動建立。
        </p>
        <button className="btn" onClick={() => csvFile.current?.click()}>
          <Upload size={18} /> 匯入 Excel 表格
        </button>
        <input
          ref={csvFile}
          type="file"
          accept=".csv,text/csv"
          hidden
          aria-label="選擇表格檔"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void importSheet(f);
          }}
        />
      </section>
      <section className="card">
        <h2>高波動原物料條件</h2>
        <div className="inline-form">
          <input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} aria-label="天數" /> 天內價格異動
          <input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} aria-label="次數" /> 次以上
          <button className="btn btn-primary btn-sm" onClick={saveVol}>
            儲存
          </button>
        </div>
      </section>
      <section className="card">
        <h2>清除資料</h2>
        <button className="btn btn-ghost-danger" onClick={wipe}>
          清除這台裝置上的全部資料
        </button>
      </section>
    </div>
  );
}
