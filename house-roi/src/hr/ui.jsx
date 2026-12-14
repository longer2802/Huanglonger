import { useState, useEffect, useId } from "react";
import { HelpCircle, X } from "lucide-react";
import { HELP, fmtInput, parseNum, money } from "./fmt.js";

export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="hr-sheet-bg" onClick={onClose}>
      <div className="hr-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="hr-sheet-h"><b>{title}</b><button className="hr-icon" aria-label="關閉" onClick={onClose}><X size={20} /></button></div>
        <div className="hr-sheet-b">{children}</div>
      </div>
    </div>
  );
}

export function Help({ k, text, title }) {
  const [open, setOpen] = useState(false);
  const h = HELP[k] || [title || "說明", text];
  return (
    <>
      <button type="button" className="hr-help" aria-label={"說明：" + h[0]} onClick={(e) => { e.stopPropagation(); setOpen(true); }}><HelpCircle size={15} /></button>
      {open && <Sheet title={h[0]} onClose={() => setOpen(false)}><p className="hr-help-t">{h[1]}</p></Sheet>}
    </>
  );
}

export function Metric({ label, value, cls = "", help, big, sub }) {
  return (
    <div className={"hr-metric" + (big ? " big" : "")}>
      <div className="hr-metric-l">{label}{help && <Help k={help} />}</div>
      <div className={"hr-metric-v " + cls}>{value}</div>
      {sub && <div className="hr-metric-s">{sub}</div>}
    </div>
  );
}

export function Card({ title, help, children, className = "", right }) {
  return (
    <section className={"hr-card " + className}>
      {title && <h3 className="hr-card-h"><span>{title}{help && <Help k={help} />}</span>{right}</h3>}
      {children}
    </section>
  );
}

export function NumField({ label, value, onChange, unit, wan, help, hint, min, max, id: id0 }) {
  const uid = useId();
  const id = id0 || uid;
  const shown = wan ? (value === "" || value === null || value === undefined ? "" : +(Number(value) / 10000).toFixed(4)) : value;
  const [text, setText] = useState(fmtInput(shown));
  const [focus, setFocus] = useState(false);
  useEffect(() => { if (!focus) setText(fmtInput(shown)); }, [shown, focus]);
  const commit = (t) => {
    setText(t);
    let v = parseNum(t);
    if (v === "") { onChange(0); return; }
    if (min !== undefined && v < min) v = min;
    if (max !== undefined && v > max) v = max;
    onChange(wan ? Math.round(v * 10000) : v);
  };
  return (
    <div className="hr-field">
      <span className="hr-field-l"><label htmlFor={id}>{label}</label>{help && <Help k={help} />}</span>
      <span className="hr-input-wrap">
        <input id={id} inputMode="decimal" value={text} onFocus={() => setFocus(true)} onBlur={() => { setFocus(false); setText(fmtInput(shown)); }} onChange={(e) => commit(e.target.value)} />
        {unit && <span className="hr-unit">{unit}</span>}
      </span>
      {hint && <span className="hr-field-hint">{hint}</span>}
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder, type = "text" }) {
  return (
    <label className="hr-field">
      <span className="hr-field-l">{label}</span>
      <input type={type} value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Select({ label, value, onChange, options }) {
  return (
    <label className="hr-field">
      <span className="hr-field-l">{label}</span>
      <select value={value || ""} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (typeof o === "string" ? <option key={o} value={o}>{o || "請選擇"}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    </label>
  );
}

export function Seg({ options, value, onChange, small }) {
  return (
    <div className={"hr-seg" + (small ? " small" : "")} role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? "on" : ""} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Note({ kind = "info", children }) {
  return <div className={"hr-note " + kind}>{children}</div>;
}

const short = (v) => {
  const a = Math.abs(v);
  if (a >= 1e8) return (v / 1e8).toFixed(1) + "億";
  if (a >= 1e4) return Math.round(v / 1e4) + "萬";
  return Math.round(v).toString();
};

// 可點擊的 SVG 圖表：line / bar / stack。點擊任一年份顯示詳細數值。
export function Chart({ type = "line", labels, series, format = money, height = 190, pctAxis }) {
  const [sel, setSel] = useState(null);
  const W = 340, H = height, L = 44, R = 8, T = 10, B = 22;
  const n = labels.length;
  if (!n) return null;
  let vals = [];
  if (type === "stack") for (let i = 0; i < n; i++) vals.push(series.reduce((s, x) => s + Math.max(0, x.data[i] ?? 0), 0), series.reduce((s, x) => s + Math.min(0, x.data[i] ?? 0), 0));
  else vals = series.flatMap((s) => s.data.filter((v) => v !== null && Number.isFinite(v)));
  let max = Math.max(0, ...vals), min = Math.min(0, ...vals);
  if (max === min) max = min + 1;
  const pad = (max - min) * 0.06; max += pad; if (min < 0) min -= pad;
  const y = (v) => T + ((max - v) / (max - min)) * (H - T - B);
  const step = (W - L - R) / n;
  const x = (i) => L + step * i + step / 2;
  const ticks = [max, (max + min) / 2, min, 0].filter((v, i, a) => a.indexOf(v) === i);
  const every = Math.ceil(n / 8);
  const tick = (v) => (pctAxis ? (v * 100).toFixed(1) + "%" : short(v));
  return (
    <div className="hr-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.name).join("、") + " 圖表"}>
        {ticks.map((v, i) => (
          <g key={i}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={v === 0 ? "ax0" : "grid"} /><text x={L - 4} y={y(v) + 3} textAnchor="end" className="tk">{tick(v)}</text></g>
        ))}
        {labels.map((lb, i) => ((i % every === 0 && n - 1 - i >= every / 2) || i === n - 1) && <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="tk">{lb}</text>)}
        {sel !== null && <rect x={x(sel) - step / 2} y={T} width={step} height={H - T - B} className="selband" />}
        {type === "bar" && series.map((s, si) => s.data.map((v, i) => {
          if (v === null || !Number.isFinite(v)) return null;
          const bw = (step * 0.7) / series.length, bx = x(i) - (step * 0.7) / 2 + bw * si;
          return <rect key={si + "-" + i} x={bx} width={Math.max(1, bw - 1)} y={Math.min(y(v), y(0))} height={Math.max(1, Math.abs(y(v) - y(0)))} rx="2" fill={s.signed ? (v >= 0 ? "var(--pos)" : "var(--neg)") : s.color} />;
        }))}
        {type === "stack" && labels.map((_, i) => {
          let up = 0, dn = 0;
          return series.map((s, si) => {
            const v = s.data[i] ?? 0;
            const from = v >= 0 ? up : dn, to = from + v;
            if (v >= 0) up = to; else dn = to;
            return <rect key={si + "-" + i} x={x(i) - step * 0.35} width={step * 0.7} y={Math.min(y(from), y(to))} height={Math.abs(y(from) - y(to))} fill={s.color} />;
          });
        })}
        {type === "line" && series.map((s, si) => {
          const pts = s.data.map((v, i) => (v === null || !Number.isFinite(v) ? null : [x(i), y(v)]));
          let d = "", pen = false;
          pts.forEach((p) => { if (!p) { pen = false; return; } d += (pen ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); pen = true; });
          return <g key={si}><path d={d} fill="none" stroke={s.color} strokeWidth="2.2" strokeDasharray={s.dash ? "5 4" : undefined} />{n <= 15 && pts.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r="2.6" fill={s.color} />)}</g>;
        })}
        {labels.map((_, i) => <rect key={"h" + i} x={x(i) - step / 2} y={T} width={step} height={H - T - B} fill="transparent" style={{ cursor: "pointer" }} onClick={() => setSel(sel === i ? null : i)} />)}
      </svg>
      <div className="hr-legend">{series.map((s) => <span key={s.name}><i style={{ background: s.signed ? "var(--pos)" : s.color }} />{s.name}</span>)}</div>
      {sel !== null ? (
        <div className="hr-chart-detail"><b>{labels[sel]}</b>{series.map((s) => <span key={s.name}>{s.name}：<b>{s.data[sel] === null || !Number.isFinite(s.data[sel]) ? "無法計算" : format(s.data[sel])}</b></span>)}</div>
      ) : <div className="hr-chart-tip">點擊圖表查看各年數值</div>}
    </div>
  );
}

export function Table({ cols, rows, max = 400 }) {
  return (
    <div className="hr-table-wrap">
      <table className="hr-table">
        <thead><tr>{cols.map((c) => <th key={c.k}>{c.t}</th>)}</tr></thead>
        <tbody>{rows.slice(0, max).map((r, i) => <tr key={i}>{cols.map((c) => <td key={c.k} className={c.cls ? c.cls(r) : ""}>{c.f ? c.f(r[c.k], r) : r[c.k]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function download(name, text, type = "text/plain") {
  const blob = text instanceof Blob ? text : new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export function toCSV(rows) {
  const esc = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}
