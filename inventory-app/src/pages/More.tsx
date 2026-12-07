// 更多：供應商、庫存位置、異動紀錄、設定與備份。
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Pencil, Plus, Trash2, Truck, MapPin, History, Settings as Gear } from "lucide-react";
import { md, today } from "../lib/dates";
import { money, qtyText } from "../lib/logic";
import { clearAll, deleteLocation, exportJson, importJson, moveLocation, saveLocation, saveSettings, undoBatch, useData } from "../lib/store";
import type { Movement } from "../lib/types";
import { Empty, Field, Modal, ask, errToast, toast } from "../ui";

export default function More() {
  const d = useData()!;
  const links = [
    { to: "/suppliers", icon: Truck, label: "供應商管理", sub: `${d.suppliers.length} 家` },
    { to: "/locations", icon: MapPin, label: "庫存位置", sub: d.locations.map((l) => l.name).join("、") || "還沒有設定" },
    { to: "/log", icon: History, label: "異動紀錄", sub: "查看與復原進貨、銷貨、盤點" },
    { to: "/settings", icon: Gear, label: "設定與備份", sub: "高波動條件、匯出／匯入備份" },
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

export function SettingsPage() {
  const d = useData()!;
  const [days, setDays] = useState(String(d.settings.volatilityDays));
  const [count, setCount] = useState(String(d.settings.volatilityCount));
  const file = useRef<HTMLInputElement>(null);
  const saveVol = () =>
    saveSettings({ volatilityDays: Math.round(Number(days)), volatilityCount: Math.round(Number(count)) }).then(() => toast("已儲存"), errToast);
  const download = () => {
    const blob = new Blob([exportJson()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `inventory-backup-${today()}.json`;
    // 要先放進頁面再點，部分瀏覽器（含 iOS Safari）才會使用指定的檔名
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("已匯出備份檔");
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
  const wipe = async () => {
    if (!(await ask({ title: "清除全部資料", message: "會刪除這台裝置上的產品、供應商、位置與所有紀錄，無法復原。建議先匯出備份。", ok: "全部清除", danger: true }))) return;
    if (!(await ask({ title: "再確認一次", message: "真的要清除全部資料嗎？", ok: "確定清除", danger: true }))) return;
    await clearAll().then(() => toast("已清除"), errToast);
  };
  return (
    <div className="page">
      <h1>設定與備份</h1>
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
        <h2>備份</h2>
        <p className="muted small">資料只存在這台裝置的瀏覽器。換手機、清除瀏覽器資料前，請先匯出備份；到新裝置再匯入。</p>
        <div className="btn-row">
          <button className="btn btn-primary" onClick={download}>
            匯出備份
          </button>
          <button className="btn" onClick={() => file.current?.click()}>
            匯入備份
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void restore(f);
            }}
          />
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
