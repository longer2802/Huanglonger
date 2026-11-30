import { BarChart3, FolderOpen, LayoutGrid, PlayCircle, Settings2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { diagnose } from "./engine/diagnose";
import { buildReport, buildSeries, financeAt, summarize } from "./engine/metrics";
import { INDUSTRY_LABELS, preset, uid } from "./engine/presets";
import { simulate } from "./engine/simulate";
import type { IndustryKey, ProjectConfig, SimResult } from "./engine/types";
import { validateConfig } from "./engine/validate";
import { downloadText, loadStore, newProject, nextLabel, saveStore, type Project, type StoreData } from "./lib/store";
import LayoutPage from "./components/LayoutPage";
import ReportPage from "./components/ReportPage";
import SettingsPage from "./components/SettingsPage";
import SimulationPage from "./components/SimulationPage";

type Tab = 1 | 2 | 3 | 4;
const TABS: { id: Tab; label: string; icon: typeof Settings2 }[] = [
  { id: 1, label: "數據參數設定", icon: Settings2 },
  { id: 2, label: "動態營運模擬", icon: PlayCircle },
  { id: 3, label: "全天營運分析", icon: BarChart3 },
  { id: 4, label: "工作區規劃", icon: LayoutGrid },
];

/** 比較會影響模擬結果的參數（平面配置不影響模擬，不算在內）。 */
const same = (a: ProjectConfig, b: ProjectConfig) => JSON.stringify({ ...a, layout: undefined }) === JSON.stringify({ ...b, layout: undefined });

export default function App() {
  const [store, setStore] = useState<StoreData>(() => loadStore());
  const [tab, setTab] = useState<Tab>(1);
  const [results, setResults] = useState<Record<string, SimResult>>({});
  const [t, setT] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!saveStore(store)) setToast("瀏覽器無法儲存資料（可能是無痕模式或空間已滿）");
  }, [store]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const project = store.projects.find((p) => p.id === store.activeProjectId) ?? store.projects[0];
  const scenario = project.scenarios.find((s) => s.id === project.activeScenarioId) ?? project.scenarios[0];
  const config = scenario.config;

  const updateProject = useCallback((fn: (p: Project) => Project) => {
    setStore((s) => ({ ...s, projects: s.projects.map((p) => (p.id === s.activeProjectId ? { ...fn(p), updatedAt: new Date().toISOString() } : p)) }));
  }, []);

  const setConfig = (c: ProjectConfig) =>
    updateProject((p) => ({ ...p, name: p.scenarios[0].id === scenario.id ? c.name : p.name, scenarios: p.scenarios.map((s) => (s.id === scenario.id ? { ...s, config: c } : s)) }));

  const runFor = useCallback(
    (scenarioId: string, c: ProjectConfig) => {
      const r = simulate(c);
      const report = buildReport(r);
      const summary = summarize(report, c);
      setResults((m) => ({ ...m, [scenarioId]: r }));
      updateProject((p) => ({ ...p, scenarios: p.scenarios.map((s) => (s.id === scenarioId ? { ...s, summary, ranAt: new Date().toISOString() } : s)) }));
      return r;
    },
    [updateProject],
  );

  const run = () => {
    if (validateConfig(config).errors.length) return;
    runFor(scenario.id, config);
    setT(0);
    setAutoPlay(true);
    setTab(2);
  };

  // 重新開啟的方案：之前跑過就用相同參數重算（同種子＝同結果），不用再按一次
  const result = results[scenario.id];
  const autoRan = useRef(new Set<string>());
  useEffect(() => {
    if (!result && scenario.summary && !autoRan.current.has(scenario.id) && !validateConfig(config).errors.length) {
      autoRan.current.add(scenario.id);
      runFor(scenario.id, config);
      setT(Infinity);
    }
  }, [result, scenario, config, runFor]);

  const series = useMemo(() => (result ? buildSeries(result) : []), [result]);
  const financeSeries = useMemo(() => (result ? series.map((p) => ({ t: p.t, ...financeAt(result, p.t) })) : []), [result, series]);
  const report = useMemo(() => (result ? buildReport(result, series) : null), [result, series]);
  const findings = useMemo(() => (result && report ? diagnose(result, report) : []), [result, report]);
  const stale = result ? !same(result.config, config) : false;
  const tClamped = result ? Math.min(t, result.endSec) : 0;

  const duplicate = () => {
    const label = nextLabel(project);
    const id = uid("sc");
    updateProject((p) => ({ ...p, scenarios: [...p.scenarios, { id, label, config: structuredClone(config) }], activeScenarioId: id }));
    setToast(`已建立 ${label}（同一個隨機種子與進單序列），請調整參數後重新模擬`);
    setTab(1);
  };
  const selectScenario = (id: string) => {
    updateProject((p) => ({ ...p, activeScenarioId: id }));
    setT(Infinity);
  };
  const deleteScenario = (id: string) => {
    if (project.scenarios.length <= 1) return;
    const s = project.scenarios.find((x) => x.id === id);
    if (!confirm(`刪除 ${s?.label}？`)) return;
    updateProject((p) => {
      const scenarios = p.scenarios.filter((x) => x.id !== id);
      return { ...p, scenarios, activeScenarioId: p.activeScenarioId === id ? scenarios[0].id : p.activeScenarioId };
    });
  };

  return (
    <div className="min-h-screen bg-cream-100 pb-16 text-slate-800">
      <header className="no-print border-b border-cream-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold tracking-wider text-forest-600">AI 數位森林｜Business Flow Lab</div>
            <h1 className="truncate text-lg font-extrabold text-forest-900 sm:text-xl">創業營運流程模擬器</h1>
            <p className="text-xs text-slate-500">在開店之前，先讓流程跑一次。</p>
          </div>
          <button className="btn btn-ghost" onClick={() => setShowProjects(true)}>
            <FolderOpen size={16} /> 專案
          </button>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4" aria-label="頁面">
          {TABS.map(({ id, label, icon: Icon }) => {
            const disabled = (id === 2 || id === 3) && !result;
            return (
              <button
                key={id}
                disabled={disabled}
                onClick={() => setTab(id)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-semibold disabled:opacity-40 ${tab === id ? "border-forest-600 text-forest-700" : "border-transparent text-slate-500"}`}
              >
                <Icon size={16} />
                <span className="num text-xs">0{id}</span> {label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-4">
        {/* 專案與方案 */}
        <div className="no-print flex flex-wrap items-center gap-2 text-sm">
          <span className="font-bold text-forest-800">{project.name}</span>
          {project.scenarios.map((s) => (
            <span key={s.id} className={`chip gap-1 ${s.id === scenario.id ? "bg-forest-600 text-white" : "bg-white text-slate-600"}`}>
              <button onClick={() => selectScenario(s.id)}>
                {s.label}
                {s.summary ? "" : "（未模擬）"}
              </button>
              {project.scenarios.length > 1 ? (
                <button aria-label={`刪除 ${s.label}`} onClick={() => deleteScenario(s.id)} className="opacity-60 hover:opacity-100">
                  <X size={12} />
                </button>
              ) : null}
            </span>
          ))}
        </div>

        {stale && (tab === 2 || tab === 3) ? (
          <div className="no-print card border-amber-300 bg-amber-50 text-sm text-amber-800">
            參數已修改，下面是修改前的模擬結果。
            <button className="btn btn-primary ml-2 py-1" onClick={run}>
              用新參數重新模擬
            </button>
          </div>
        ) : null}

        {tab === 1 ? <SettingsPage config={config} onChange={setConfig} onRun={run} /> : null}
        {tab === 4 ? <LayoutPage config={config} onChange={setConfig} /> : null}
        {tab === 2 && result ? (
          <SimulationPage
            key={`${scenario.id}-${result.endSec}-${result.orders.length}`}
            result={result}
            series={series}
            financeSeries={financeSeries}
            autoPlay={autoPlay}
            onAutoPlayDone={() => setAutoPlay(false)}
            onGoReport={() => setTab(3)}
            t={tClamped}
            setT={setT}
          />
        ) : null}
        {tab === 3 && result && report ? (
          <ReportPage
            result={result}
            report={report}
            findings={findings}
            series={series}
            financeSeries={financeSeries}
            project={project}
            activeScenarioId={scenario.id}
            onDuplicate={duplicate}
            onSelectScenario={selectScenario}
          />
        ) : null}
      </main>

      {showProjects ? (
        <ProjectsPanel
          store={store}
          setStore={setStore}
          onClose={() => setShowProjects(false)}
          onOpened={() => {
            setTab(1);
            setT(Infinity);
          }}
          toast={setToast}
        />
      ) : null}

      {toast ? (
        <div className="no-print fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[90vw] rounded-xl bg-forest-900 px-4 py-2 text-sm text-white shadow-lg" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

function ProjectsPanel({ store, setStore, onClose, onOpened, toast }: { store: StoreData; setStore: (fn: (s: StoreData) => StoreData) => void; onClose: () => void; onOpened: () => void; toast: (m: string) => void }) {
  const [industry, setIndustry] = useState<IndustryKey>("breakfast");
  const fileRef = useRef<HTMLInputElement>(null);

  const open = (id: string) => {
    setStore((s) => ({ ...s, activeProjectId: id }));
    onOpened();
    onClose();
  };
  const create = () => {
    const p = newProject(preset(industry));
    setStore((s) => ({ projects: [p, ...s.projects], activeProjectId: p.id }));
    onOpened();
    onClose();
  };
  const copy = (p: Project) => {
    const c: Project = structuredClone(p);
    c.id = uid("pj");
    c.name = `${p.name}（副本）`;
    c.updatedAt = new Date().toISOString();
    setStore((s) => ({ ...s, projects: [c, ...s.projects] }));
  };
  const remove = (p: Project) => {
    if (!confirm(`刪除專案「${p.name}」？此動作無法復原。`)) return;
    setStore((s) => {
      const projects = s.projects.filter((x) => x.id !== p.id);
      if (!projects.length) {
        const np = newProject();
        return { projects: [np], activeProjectId: np.id };
      }
      return { projects, activeProjectId: s.activeProjectId === p.id ? projects[0].id : s.activeProjectId };
    });
  };
  const exportJson = (p: Project) => downloadText(`business-flow-project-${p.id}.json`, JSON.stringify({ app: "business-flow-lab", version: 1, project: p }, null, 2), "application/json");
  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      const p: Project = data.project ?? data;
      if (!p || !Array.isArray(p.scenarios) || !p.scenarios.length || !p.scenarios[0].config?.stations) throw new Error("格式不符");
      const bad = p.scenarios.map((s) => validateConfig(s.config).errors).find((e) => e.length);
      p.id = uid("pj");
      p.updatedAt = new Date().toISOString();
      if (!p.scenarios.some((s) => s.id === p.activeScenarioId)) p.activeScenarioId = p.scenarios[0].id;
      setStore((s) => ({ projects: [p, ...s.projects], activeProjectId: p.id }));
      toast(bad ? `已匯入，但有參數錯誤需要修正：${bad[0]}` : `已匯入「${p.name}」`);
      onOpened();
      onClose();
    } catch (e) {
      toast(`匯入失敗：${e instanceof Error ? e.message : "檔案不是有效的專案 JSON"}`);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-40 flex items-end justify-center bg-black/30 sm:items-center" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="模擬專案">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-forest-800">模擬專案（存在這台裝置的瀏覽器）</h2>
          <button className="btn btn-ghost px-2" onClick={onClose} aria-label="關閉">
            <X size={16} />
          </button>
        </div>
        <div className="mb-4 flex flex-wrap items-end gap-2 rounded-xl bg-cream-50 p-3">
          <label className="min-w-0 flex-1">
            <span className="label">新增專案（產業範本）</span>
            <select className="field" value={industry} onChange={(e) => setIndustry(e.target.value as IndustryKey)}>
              {(Object.keys(INDUSTRY_LABELS) as IndustryKey[]).map((k) => (
                <option key={k} value={k}>
                  {INDUSTRY_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary" onClick={create}>
            新增
          </button>
          <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
            匯入 JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importJson(f);
              e.target.value = "";
            }}
          />
        </div>
        <ul className="space-y-2">
          {store.projects.map((p) => (
            <li key={p.id} className={`rounded-xl border p-3 ${p.id === store.activeProjectId ? "border-forest-400 bg-forest-50" : "border-cream-200"}`}>
              <div className="flex items-center justify-between gap-2">
                <button className="min-w-0 text-left" onClick={() => open(p.id)}>
                  <div className="truncate font-semibold">{p.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {p.scenarios.length} 個方案・更新於 {new Date(p.updatedAt).toLocaleString("zh-TW")}
                  </div>
                </button>
                <div className="flex shrink-0 gap-1 text-xs">
                  <button className="btn btn-ghost px-2 py-1" onClick={() => copy(p)}>
                    複製
                  </button>
                  <button className="btn btn-ghost px-2 py-1" onClick={() => exportJson(p)}>
                    匯出
                  </button>
                  <button className="btn btn-danger px-2 py-1" onClick={() => remove(p)}>
                    刪除
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
