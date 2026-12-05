import { useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, CalendarClock, CalendarPlus, Cake, Check, ClipboardList, Handshake, LifeBuoy, Mic, PhoneCall, UserPlus, Wrench } from "lucide-react";
import { ErrorBox, GradeBadge, Loading, money, pct } from "../components/ui";
import { addDays, fmtLongToday, isoToDate, nextBirthday, today } from "../lib/dates";
import { go, useLive, useTasks } from "../lib/hooks";
import { list } from "../lib/db";
import { getSettings } from "../lib/store";
import { contactStatus, marketingContactAllowed } from "../lib/contact";
import { customerReport, monthDeals } from "../lib/reports";
import { sortTasks, filterTasks, type Task } from "../lib/tasks";
import { startOfMonth, endOfMonth } from "../lib/dates";
import { reorderTask, completeTask, TaskRowIcon } from "./taskActions";
import { openVoice } from "../voice/VoiceAssistant";
import { dailyPlan, type PlanItem } from "../voice/scheduler";
import { nowTimeTaipei } from "../voice/datetime";

function greeting(name: string) {
  const h = Number(nowTimeTaipei().slice(0, 2));
  const g = h < 11 ? "早安" : h < 14 ? "午安" : h < 18 ? "下午好" : "晚安";
  return name ? `${name}，${g}` : "今日工作";
}

export default function Dashboard() {
  const t = today();
  const { data, error } = useLive(async () => {
    const [customers, cases, opps, txs, appts, logs, customTasks, states, settings] = await Promise.all([
      list("customers"),
      list("serviceCases"),
      list("salesOpportunities"),
      list("transactions"),
      list("appointments"),
      list("contactLogs"),
      list("tasks"),
      list("taskStates"),
      getSettings(),
    ]);
    return { customers, cases, opps, txs, appts, logs, customTasks, states, settings };
  });
  const { tasks } = useTasks(31);
  const [showAll, setShowAll] = useState(false);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const { customers, cases, opps, txs, appts, logs, settings } = data;
  const rd = settings.remindDays;
  const mk = customers.filter(marketingContactAllowed);
  const st = (s: string) => mk.filter((c) => contactStatus(c, rd, t) === s).length;
  const openCases = cases.filter((c) => c.status !== "已完成" && c.status !== "已取消");
  const urgent = openCases.filter((c) => c.priority === "P1").length;
  const nearOpps = opps.filter((o) => o.status === "進行中" && (o.stage >= 6 || (o.expectedCloseDate && o.expectedCloseDate >= t && o.expectedCloseDate <= addDays(t, 14))));
  const deals = monthDeals(txs, t);
  const rep = customerReport({ customers, contactLogs: logs, opportunities: [], stageHistory: [], transactions: [], cases: [], referrals: [] }, { from: startOfMonth(t), to: endOfMonth(t) }, t);
  const bdays = customers.filter((c) => c.birthday && !c.doNotContact && nextBirthday(c.birthday, t) <= addDays(t, 7));
  const todayAppts = appts.filter((a) => a.date === t && !a.cancelled);
  const plan = dailyPlan({ customers, opportunities: opps, cases, appointments: appts, customTasks: data.customTasks, states: data.states, settings }, settings, t);

  const prio = sortTasks(filterTasks(tasks, "today"));
  const shown = showAll ? prio : prio.slice(0, 8);
  const custName = (id: string) => customers.find((c) => c.id === id)?.name ?? "";

  const cards: { label: string; value: string | number; sub?: string; href: string; tone?: string; icon: typeof PhoneCall }[] = [
    { label: "今日應聯繫", value: st("今日應聯繫"), href: "#/customers?status=今日應聯繫", icon: PhoneCall, tone: "warn" },
    { label: "已逾期未聯繫", value: st("已逾期"), href: "#/customers?status=已逾期", icon: AlertTriangle, tone: "danger" },
    { label: `即將到期（${rd} 天內）`, value: st("即將到期"), href: "#/customers?status=即將到期", icon: ClipboardList },
    { label: "今日預約", value: todayAppts.length, href: "#/calendar", icon: CalendarPlus },
    { label: "待處理服務", value: openCases.length, sub: urgent ? `其中 P1 緊急 ${urgent} 件` : undefined, href: "#/service?open=1", icon: LifeBuoy, tone: urgent ? "danger" : undefined },
    { label: "即將成交機會", value: nearOpps.length, href: "#/opportunities?near=1", icon: Handshake },
    {
      label: "本月成交",
      value: deals.length ? deals.map((d) => `${d.count} 件`).join("、") : "0 件",
      sub: deals.length ? deals.map((d) => money(d.amount, d.currency)).join("／") : "尚無成交",
      href: "#/reports?period=month",
      icon: Check,
      tone: "ok",
    },
    { label: "本月定聯完成率", value: pct(rep.completionRate), sub: `完成 ${rep.completionDone}・未完成 ${rep.completionPending}`, href: "#/reports?period=month", icon: Check },
    { label: "7 天內生日", value: bdays.length, href: "#/customers?birthday=7", icon: Cake },
  ];

  return (
    <>
      <div className="page-head">
        <div className="page-title">
          <h1>{greeting(settings.userName)}</h1>
          <div className="sub">{fmtLongToday(t)}</div>
        </div>
      </div>

      <div className="summary-row" aria-label="今日待辦摘要">
        <a href="#/tasks">
          <b>{plan.mustToday.length}</b>
          <span>今日必須完成</span>
        </a>
        <a href="#/tasks?f=overdue">
          <b style={{ color: plan.overdue.length ? "var(--danger)" : undefined }}>{plan.overdue.length}</b>
          <span>逾期未完成</span>
        </a>
        <a href="#/calendar">
          <b>{plan.appointments.length}</b>
          <span>今日行程</span>
        </a>
      </div>

      <section className="card home-voice">
        <button className="mic-btn" onClick={() => openVoice({ mode: "auto" })} aria-label="開始語音助理">
          <Mic size={44} />
        </button>
        <b>按一下，直接說要處理的事</b>
        <div className="hint">例如「今天跟王先生見面，聊退休規劃，下週三下午兩點再約他」<br />確認後才會儲存</div>
      </section>

      <div className="quick4">
        <button onClick={() => openVoice({ mode: "customer" })}>
          <UserPlus size={22} /> 語音建立客戶
        </button>
        <button onClick={() => openVoice({ mode: "contact" })}>
          <PhoneCall size={22} /> 語音定聯紀錄
        </button>
        <button onClick={() => openVoice({ mode: "service" })}>
          <Wrench size={22} /> 語音客戶服務
        </button>
        <button onClick={() => openVoice({ mode: "schedule" })}>
          <CalendarClock size={22} /> 語音行程安排
        </button>
      </div>

      {plan.capacityWarnings.map((w) => (
        <div key={w} className="voice-err" style={{ marginBottom: 8 }} role="status">
          <AlertTriangle size={16} /> {w}
        </div>
      ))}
      {plan.deadlineWarnings.map((w) => (
        <a key={w.href + w.text} className="voice-err" style={{ marginBottom: 8, textDecoration: "none" }} href={w.href}>
          <AlertTriangle size={16} /> {w.text}
        </a>
      ))}

      <div className="section-title">
        <h2>今日優先處理（{prio.length}）</h2>
        <a className="btn btn-sm" href="#/tasks">
          全部任務
        </a>
      </div>
      <p className="muted small" style={{ marginTop: -6 }}>
        排序：P1 緊急服務 → 已逾期 → A 級定聯 → 今日預約 → 即將成交 → 其他。可用箭頭手動調整。
      </p>
      {prio.length === 0 ? (
        <div className="card empty">
          <Check size={32} />
          <b>今天的任務都完成了</b>
        </div>
      ) : (
        <div className="list">
          {shown.map((task, i) => (
            <PrioRow key={task.key} task={task} list={prio} index={i} />
          ))}
          {prio.length > 8 && (
            <button className="btn btn-ghost" onClick={() => setShowAll((x) => !x)}>
              {showAll ? "收合" : `顯示全部 ${prio.length} 項`}
            </button>
          )}
        </div>
      )}

      <PlanGroup title="今日建議完成" items={plan.suggestToday} />
      <PlanGroup title="即將到期" items={plan.dueSoon} />
      {plan.waiting.length > 0 && (
        <div className="plan-group">
          <h3>等待客戶回覆（{plan.waiting.length}）</h3>
          <div className="list">
            {plan.waiting.map((w) => (
              <a key={w.href} className="item" href={w.href}>
                <LifeBuoy size={18} />
                <div className="row-main">{w.text}</div>
              </a>
            ))}
          </div>
        </div>
      )}

      {(nearOpps.length > 0 || openCases.length > 0) && (
        <div className="plan-group">
          <h3>近期成交與服務提醒</h3>
          <div className="list">
            {nearOpps.slice(0, 5).map((o) => (
              <a key={o.id} className="item" href={`#/opportunities/${o.id}`}>
                <Handshake size={18} />
                <div className="row-main">
                  <b>{o.name}</b>
                  <div className="meta">
                    {custName(o.customerId)}・第 {o.stage} 階段{o.expectedCloseDate ? `・預計 ${o.expectedCloseDate.slice(5).replace("-", "/")}` : ""}
                  </div>
                </div>
              </a>
            ))}
            {openCases
              .sort((a, b) => a.priority.localeCompare(b.priority))
              .slice(0, 5)
              .map((c) => (
                <a key={c.id} className="item" href={`#/service/${c.id}`}>
                  <LifeBuoy size={18} />
                  <div className="row-main">
                    <b>{c.title}</b>
                    <div className="meta">
                      <span className={`badge ${c.priority === "P1" ? "badge-danger" : c.priority === "P2" ? "badge-warn" : ""}`}>{c.priority}</span> {custName(c.customerId)}・{c.status}
                      {c.dueDate ? `・期限 ${c.dueDate.slice(5).replace("-", "/")}` : ""}
                    </div>
                  </div>
                </a>
              ))}
          </div>
        </div>
      )}

      {bdays.length > 0 && (
        <>
          <div className="section-title">
            <h2>近期生日</h2>
          </div>
          <div className="list">
            {bdays.map((c) => (
              <a key={c.id} className="item" href={`#/customers/${c.id}`}>
                <Cake size={18} />
                <div className="row-main">
                  <b>{c.name}</b>
                  <div className="meta">{nextBirthday(c.birthday!, t).slice(5).replace("-", "/")} 生日</div>
                </div>
                <GradeBadge grade={c.grade} status={c.gradeStatus} />
              </a>
            ))}
          </div>
        </>
      )}

      <details className="card" style={{ marginTop: 16 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>完整統計與手動輸入</summary>
        <div className="fab-row no-print" style={{ margin: "12px 0" }}>
          <a className="btn" href="#/customers/new">
            <UserPlus size={20} />
            新增客戶
          </a>
          <button className="btn" onClick={() => go("#/customers?pick=contact")}>
            <PhoneCall size={20} />
            記錄聯繫
          </button>
          <button className="btn" onClick={() => go("#/opportunities?new=1")}>
            <Handshake size={20} />
            新增機會
          </button>
          <button className="btn" onClick={() => go("#/service?new=1")}>
            <Wrench size={20} />
            服務案件
          </button>
        </div>
        <div className="grid">
          {cards.map((c) => (
            <a key={c.label} className={`stat ${c.tone ? "tone-" + c.tone : ""}`} href={c.href}>
              <span className="label">
                <c.icon size={15} />
                {c.label}
              </span>
              <span className="value">{c.value}</span>
              {c.sub && <span className="sub">{c.sub}</span>}
            </a>
          ))}
        </div>
      </details>
      <p className="muted small" style={{ marginTop: 20 }}>
        資料只存在這台裝置的瀏覽器（最近更新 {customers.length ? isoToDate(customers.map((c) => c.updatedAt).sort().slice(-1)[0]) : "—"}）。請定期到「更多 → 資料備份」匯出備份。
      </p>
    </>
  );
}

function PlanGroup({ title, items }: { title: string; items: PlanItem[] }) {
  if (!items.length) return null;
  return (
    <div className="plan-group">
      <h3>
        {title}（{items.length}）
      </h3>
      <div className="list">
        {items.slice(0, 6).map(({ task, note }) => (
          <div key={task.key} className="item" style={{ cursor: "default" }}>
            <TaskRowIcon task={task} />
            <a className="row-main" href={task.href}>
              <b>{task.title}</b>
              <div className="meta">{[note, task.detail].filter(Boolean).join("・")}</div>
            </a>
            <button className="icon-btn" onClick={() => completeTask(task)} aria-label={`完成 ${task.title}`}>
              <Check size={18} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function PrioRow({ task, list, index }: { task: Task; list: Task[]; index: number }) {
  return (
    <div className="item" style={{ cursor: "default" }}>
      <TaskRowIcon task={task} />
      <a className="row-main" href={task.href}>
        <b>{task.title}</b>
        <div className="meta">
          <span className={`badge ${task.bucket <= 2 ? "badge-danger" : task.bucket <= 5 ? "badge-warn" : ""}`}>{task.bucketLabel}</span> {task.detail}
        </div>
      </a>
      <div className="inline no-print" style={{ flexWrap: "nowrap", gap: 2 }}>
        <button className="icon-btn" disabled={index === 0} onClick={() => reorderTask(list, index, -1)} aria-label={`上移 ${task.title}`}>
          <ArrowUp size={16} />
        </button>
        <button className="icon-btn" disabled={index === list.length - 1} onClick={() => reorderTask(list, index, 1)} aria-label={`下移 ${task.title}`}>
          <ArrowDown size={16} />
        </button>
        <button className="icon-btn" onClick={() => completeTask(task)} aria-label={`完成 ${task.title}`}>
          <Check size={18} />
        </button>
      </div>
    </div>
  );
}
