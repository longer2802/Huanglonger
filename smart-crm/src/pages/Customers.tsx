import { useMemo, useState } from "react";
import { CheckSquare, Download, Plus, Upload, X } from "lucide-react";
import { ask, Avatar, Empty, ErrorBox, GradeBadge, Loading, PageHeader, SearchBox, TagList, errToast, maskPhone, toast, GROUP_LABEL } from "../components/ui";
import { go, useLive, useRoute, useTagMap, useTags } from "../lib/hooks";
import { list, audit } from "../lib/db";
import { batchTag, getSettings } from "../lib/store";
import { contactStatus, overdueDays, type ContactStatus } from "../lib/contact";
import { addDays, ageOn, fmtDate, nextBirthday, today } from "../lib/dates";
import { download, toCsv } from "../lib/csv";
import type { Customer, Grade, TagGroup } from "../lib/types";
import ImportDialog from "./ImportDialog";

const STATUSES: ContactStatus[] = ["已逾期", "今日應聯繫", "即將到期", "尚未到期", "暫停聯繫", "拒絕聯繫"];
const STATUS_TONE: Record<ContactStatus, string> = { 已逾期: "badge-danger", 今日應聯繫: "badge-warn", 即將到期: "badge-info", 尚未到期: "", 暫停聯繫: "", 拒絕聯繫: "" };
type Sort = "next" | "name" | "grade" | "created" | "updated";

export default function Customers() {
  const { query } = useRoute();
  const { data, error } = useLive(async () => ({ customers: await list("customers"), settings: await getSettings() }));
  const tags = useTags();
  const tagMap = useTagMap();
  const [q, setQ] = useState("");
  const [grade, setGrade] = useState<Grade | "">((query.get("grade") as Grade) || "");
  const [status, setStatus] = useState<ContactStatus | "">((query.get("status") as ContactStatus) || "");
  const [tag, setTag] = useState(query.get("tag") ?? "");
  const [bday, setBday] = useState(query.get("birthday") === "7");
  const [sort, setSort] = useState<Sort>("next");
  const [sel, setSel] = useState<Set<string> | null>(null);
  const [importing, setImporting] = useState(false);
  const pick = query.get("pick");
  const t = today();

  const rows = useMemo(() => {
    if (!data) return [];
    const { customers, settings } = data;
    const s = q.trim().toLowerCase();
    let r = customers.filter((c) => {
      if (grade && c.grade !== grade) return false;
      if (status && contactStatus(c, settings.remindDays, t) !== status) return false;
      if (tag && ![...c.segmentTagIds, ...c.needTagIds, ...c.interestTagIds, ...c.scenarioTagIds].includes(tag)) return false;
      if (bday && !(c.birthday && nextBirthday(c.birthday, t) <= addDays(t, 7))) return false;
      if (!s) return true;
      return [c.name, c.nickname, c.code, c.phone, c.email, c.company, c.occupation, c.city, c.line].some((x) => x && x.toLowerCase().includes(s));
    });
    const gOrder = { A: 0, B: 1, C: 2, D: 3 };
    r = [...r].sort((a, b) => {
      switch (sort) {
        case "name":
          return a.name.localeCompare(b.name, "zh-Hant");
        case "grade":
          return gOrder[a.grade] - gOrder[b.grade] || a.nextContactDate.localeCompare(b.nextContactDate);
        case "created":
          return b.createdAt.localeCompare(a.createdAt);
        case "updated":
          return b.updatedAt.localeCompare(a.updatedAt);
        default:
          return a.nextContactDate.localeCompare(b.nextContactDate);
      }
    });
    return r;
  }, [data, q, grade, status, tag, bday, sort, t]);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const { settings } = data;

  const exportCsv = async (cs: Customer[]) => {
    const ok = await ask({
      title: "匯出客戶 CSV",
      message: (
        <>
          將匯出 <b>{cs.length}</b> 位客戶的個人資料（含電話、Email）。檔案沒有加密，請妥善保管，不要傳到公開的地方或共用電腦。
        </>
      ),
      confirmText: "匯出",
    });
    if (!ok) return;
    const tn = (ids: string[]) => ids.map((id) => tagMap.get(id)?.name).filter(Boolean).join("、");
    const head = ["編號", "姓名", "暱稱", "性別", "生日", "電話", "LINE", "Email", "縣市", "職業", "公司", "來源", "等級", "族群標籤", "需求標籤", "人生階段", "預算上限", "同意行銷", "拒絕聯繫", "暫停聯繫", "最近有效聯繫", "下次應聯繫", "備註"];
    const body = cs.map((c) => [c.code, c.name, c.nickname, c.gender, c.birthday, c.phone, c.line, c.email, c.city, c.occupation, c.company, c.source, c.grade, tn(c.segmentTagIds), tn(c.needTagIds), c.lifeStage, c.budgetMax, c.marketingConsent ? "是" : "否", c.doNotContact ? "是" : "否", c.contactPaused ? "是" : "否", c.lastEffectiveContactAt, c.nextContactDate, c.note]);
    download(`客戶_${t}.csv`, toCsv([head, ...body]));
    await audit("export", "customers", undefined, `匯出 CSV ${cs.length} 筆`);
    toast(`已匯出 ${cs.length} 位客戶`);
  };

  const filtered = !!(grade || status || tag || bday || q);

  return (
    <>
      <PageHeader
        title={pick === "contact" ? "選擇要記錄聯繫的客戶" : "客戶"}
        sub={`${rows.length} / ${data.customers.length} 位`}
        actions={
          <>
            <button className="btn btn-sm" onClick={() => setImporting(true)}>
              <Upload size={16} /> 匯入
            </button>
            <button className="btn btn-sm" onClick={() => exportCsv(rows)} disabled={!rows.length}>
              <Download size={16} /> 匯出
            </button>
            <a className="btn btn-sm btn-primary" href="#/customers/new">
              <Plus size={16} /> 新增
            </a>
          </>
        }
      />
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="搜尋姓名、編號、電話、公司" />
      </div>
      <div className="toolbar">
        <select value={grade} onChange={(e) => setGrade(e.target.value as Grade)} aria-label="等級">
          <option value="">全部等級</option>
          {(["A", "B", "C", "D"] as Grade[]).map((g) => (
            <option key={g} value={g}>
              {g} 級
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as ContactStatus)} aria-label="聯繫狀態">
          <option value="">全部聯繫狀態</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={tag} onChange={(e) => setTag(e.target.value)} aria-label="標籤">
          <option value="">全部標籤</option>
          {(["segment", "need", "interest", "scenario", "custom"] as TagGroup[]).map((g) => (
            <optgroup key={g} label={GROUP_LABEL[g]}>
              {tags
                .filter((x) => x.group === g && x.active)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="排序">
          <option value="next">依下次聯繫日</option>
          <option value="grade">依等級</option>
          <option value="name">依姓名</option>
          <option value="created">最新建立</option>
          <option value="updated">最近更新</option>
        </select>
        {bday && (
          <button className="chip chip-on" onClick={() => setBday(false)}>
            7 天內生日 <X size={12} />
          </button>
        )}
        {filtered && (
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              setQ("");
              setGrade("");
              setStatus("");
              setTag("");
              setBday(false);
            }}
          >
            清除篩選
          </button>
        )}
        <button className="btn btn-sm" onClick={() => setSel(sel ? null : new Set())} aria-pressed={!!sel}>
          <CheckSquare size={16} /> {sel ? "結束多選" : "多選"}
        </button>
      </div>

      {sel && <BatchBar sel={sel} setSel={setSel} rows={rows} onExport={exportCsv} />}

      {rows.length === 0 ? (
        <div className="card">
          <Empty
            title={data.customers.length ? "沒有符合條件的客戶" : "還沒有客戶"}
            text={data.customers.length ? "試著調整搜尋或篩選條件" : "新增第一位客戶，或從 CSV 匯入；也可以在右上角切換到「示範資料」看看。"}
            action={
              !data.customers.length && (
                <a className="btn btn-primary" href="#/customers/new">
                  <Plus size={16} /> 新增客戶
                </a>
              )
            }
          />
        </div>
      ) : (
        <div className="list">
          {rows.map((c) => {
            const st = contactStatus(c, settings.remindDays, t);
            const od = overdueDays(c, t);
            const age = ageOn(c.birthday, t);
            const checked = sel?.has(c.id);
            return (
              <div
                key={c.id}
                className="item"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLElement).click()}
                onClick={() => {
                  if (sel) {
                    const n = new Set(sel);
                    if (n.has(c.id)) n.delete(c.id);
                    else n.add(c.id);
                    setSel(n);
                  } else go(`#/customers/${c.id}${pick === "contact" ? "?log=1" : ""}`);
                }}
              >
                {sel && <input type="checkbox" checked={!!checked} readOnly aria-label={`選取 ${c.name}`} />}
                <Avatar name={c.name} photoId={c.photoId} />
                <div className="row-main">
                  <div className="row" style={{ gap: 6 }}>
                    <b>{c.name}</b>
                    <GradeBadge grade={c.grade} status={c.gradeStatus} />
                  </div>
                  <div className="meta">
                    {c.code}
                    {age != null && `・${age} 歲`}
                    {c.phone && `・${maskPhone(c.phone, settings.maskSensitive)}`}
                    {c.company && `・${c.company}`}
                  </div>
                  <TagList ids={[...c.segmentTagIds, ...c.needTagIds]} tagMap={tagMap} max={4} />
                </div>
                <div style={{ textAlign: "right", flex: "none" }}>
                  <span className={`badge ${STATUS_TONE[st]}`}>
                    {st}
                    {st === "已逾期" && ` ${od}天`}
                  </span>
                  <div className="meta">{st === "暫停聯繫" || st === "拒絕聯繫" ? "" : fmtDate(c.nextContactDate)}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </>
  );
}

function BatchBar({ sel, setSel, rows, onExport }: { sel: Set<string>; setSel: (s: Set<string> | null) => void; rows: Customer[]; onExport: (c: Customer[]) => void }) {
  const tags = useTags();
  const [tagId, setTagId] = useState("");
  const apply = async () => {
    const t = tags.find((x) => x.id === tagId);
    if (!t) return;
    const field = t.group === "segment" ? "segmentTagIds" : t.group === "need" ? "needTagIds" : t.group === "scenario" ? "scenarioTagIds" : "interestTagIds";
    try {
      await batchTag([...sel], t.id, field);
      toast(`已為 ${sel.size} 位客戶加上「${t.name}」`);
      setTagId("");
    } catch (e) {
      errToast(e);
    }
  };
  return (
    <div className="selbar">
      <b>已選 {sel.size} 位</b>
      <button className="btn btn-sm" onClick={() => setSel(new Set(rows.map((r) => r.id)))}>
        全選
      </button>
      <button className="btn btn-sm" onClick={() => setSel(new Set())}>
        取消全選
      </button>
      <select value={tagId} onChange={(e) => setTagId(e.target.value)} aria-label="批次加標籤">
        <option value="">批次加標籤…</option>
        {(["segment", "need", "interest", "scenario", "custom"] as TagGroup[]).map((g) => (
          <optgroup key={g} label={GROUP_LABEL[g]}>
            {tags
              .filter((x) => x.group === g && x.active)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <button className="btn btn-sm btn-secondary" disabled={!tagId || !sel.size} onClick={apply}>
        套用
      </button>
      <button className="btn btn-sm" disabled={!sel.size} onClick={() => onExport(rows.filter((r) => sel.has(r.id)))}>
        匯出選取
      </button>
    </div>
  );
}
