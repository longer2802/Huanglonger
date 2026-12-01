import { BarChart3, LayoutGrid, PlayCircle, SlidersHorizontal, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LayoutPage from "./components/LayoutPage";
import ParamsPage from "./components/ParamsPage";
import ReportPage from "./components/ReportPage";
import SimulationPage from "./components/SimulationPage";
import StaffPage from "./components/StaffPage";
import { maxOrdersPerHour, type CapacityResult } from "./engine/capacity";
import { diagnose } from "./engine/diagnose";
import { buildReport, buildSeries, summarize } from "./engine/metrics";
import { preset, uid } from "./engine/presets";
import { prepare, simulate } from "./engine/simulate";
import type { ProjectConfig, SimResult } from "./engine/types";
import { validateConfig } from "./engine/validate";
import { loadStore, newProject, nextLabel, saveStore, type Project, type StoreData } from "./lib/store";

type Step = 1 | 2 | 3 | 4 | 5;
const STEPS: { id: Step; label: string; icon: typeof LayoutGrid }[] = [
  { id: 1, label: "工作區規劃", icon: LayoutGrid },
  { id: 2, label: "人員配置", icon: Users },
  { id: 3, label: "參數設定", icon: SlidersHorizontal },
  { id: 4, label: "動態模擬", icon: PlayCircle },
  { id: 5, label: "營運分析", icon: BarChart3 },
];

interface Run {
  result: SimResult;
  capacity: CapacityResult;
}

export default function App() {
  const [store, setStore] = useState<StoreData>(() => loadStore());
  const [step, setStep] = useState<Step>(1);
  const [runs, setRuns] = useState<Record<string, Run>>({});
  const [t, setT] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!saveStore(store)) setToast("瀏覽器無法儲存資料（可能是無痕模式或空間已滿）");
  }, [store]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  const project = store.projects.find((p) => p.id === store.activeProjectId) ?? store.projects[0];
  const scenario = project.scenarios.find((s) => s.id === project.activeScenarioId) ?? project.scenarios[0];
  const config = scenario.config;

  const updateProject = useCallback((fn: (p: Project) => Project) => {
    setStore((s) => ({ ...s, projects: s.projects.map((p) => (p.id === s.activeProjectId ? { ...fn(p), updatedAt: new Date().toISOString() } : p)) }));
  }, []);
  const setConfig = (c: ProjectConfig) => updateProject((p) => ({ ...p, name: p.scenarios[0].id === scenario.id ? c.name : p.name, scenarios: p.scenarios.map((s) => (s.id === scenario.id ? { ...s, config: c } : s)) }));

  const runFor = useCallback(
    (scenarioId: string, c: ProjectConfig) => {
      const P = prepare(c);
      const result = simulate(c, { prepared: P });
      const capacity = maxOrdersPerHour(c, P);
      const summary = summarize(buildReport(result), c, capacity.perHour);
      setRuns((m) => ({ ...m, [scenarioId]: { result, capacity } }));
      updateProject((p) => ({ ...p, scenarios: p.scenarios.map((s) => (s.id === scenarioId ? { ...s, summary, ranAt: new Date().toISOString() } : s)) }));
    },
    [updateProject],
  );

  const run = () => {
    if (validateConfig(config).errors.length) return;
    runFor(scenario.id, config);
    setT(0);
    setAutoPlay(true);
    setStep(4);
  };

  // 跑過的方案重新打開時，用同樣的參數重算（同種子＝同結果）
  const current = runs[scenario.id];
  const autoRan = useRef(new Set<string>());
  useEffect(() => {
    if (!current && scenario.summary && !autoRan.current.has(scenario.id) && !validateConfig(config).errors.length) {
      autoRan.current.add(scenario.id);
      runFor(scenario.id, config);
      setT(Infinity);
    }
  }, [current, scenario, config, runFor]);

  const result = current?.result;
  const series = useMemo(() => (result ? buildSeries(result) : []), [result]);
  const report = useMemo(() => (result ? buildReport(result, series) : null), [result, series]);
  const findings = useMemo(() => (result && report ? diagnose(result, report, current?.capacity ?? null) : []), [result, report, current]);
  const stale = result ? JSON.stringify(result.config) !== JSON.stringify(config) : false;

  const duplicate = () => {
    const label = nextLabel(project);
    const id = uid("sc");
    updateProject((p) => ({ ...p, scenarios: [...p.scenarios, { id, label, config: { ...structuredClone(config), name: `${config.name}（${label}）` } }], activeScenarioId: id }));
    setToast(`已建立 ${label}：同一組訂單，改好工作區、人員或參數後重新模擬`);
    setStep(1);
  };
  const selectScenario = (id: string) => {
    updateProject((p) => ({ ...p, activeScenarioId: id }));
    setT(Infinity);
  };
  const deleteScenario = (id: string) => {
    if (project.scenarios.length <= 1) return;
    updateProject((p) => {
      const scenarios = p.scenarios.filter((x) => x.id !== id);
      return { ...p, scenarios, activeScenarioId: p.activeScenarioId === id ? scenarios[0].id : p.activeScenarioId };
    });
  };
  /** 暫時儲存：立刻寫入這台裝置的瀏覽器，並記下時間 */
  const saveNow = () => {
    const savedAt = new Date().toISOString();
    const next = { ...store, projects: store.projects.map((p) => (p.id === project.id ? { ...p, savedAt } : p)) };
    const ok = saveStore(next);
    if (ok) setStore(next);
    return ok;
  };
  const resetDemo = () => {
    const p = newProject(preset());
    setStore({ projects: [p], activeProjectId: p.id });
    setRuns({});
    setStep(1);
    setConfirmReset(false);
  };

  return (
    <div className="min-h-screen bg-cream-100 pb-16 text-slate-800">
      <header className="border-b border-cream-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold tracking-wider text-forest-600">AI 數位森林｜Business Flow Lab</div>
            <h1 className="truncate text-lg font-extrabold text-forest-900 sm:text-xl">餐飲營運流程模擬器</h1>
            <p className="text-xs text-slate-500">在開店之前，先讓流程跑一次。</p>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4" aria-label="步驟">
          {STEPS.map(({ id, label, icon: Icon }) => {
            const disabled = id >= 4 && !result;
            return (
              <button key={id} disabled={disabled} onClick={() => setStep(id)} aria-current={step === id ? "step" : undefined} className={`flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2 text-sm font-semibold disabled:opacity-40 ${step === id ? "border-forest-600 text-forest-700" : "border-transparent text-slate-500"}`}>
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${step === id ? "bg-forest-600 text-white" : "bg-cream-200 text-slate-600"}`}>{id}</span>
                <Icon size={15} className="hidden sm:block" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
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
          <span className="flex-1" />
          {confirmReset ? (
            <span className="flex items-center gap-1 text-xs">
              清除所有方案並恢復示範店？
              <button className="btn-danger px-2 py-0.5 text-xs" onClick={resetDemo}>
                確定
              </button>
              <button className="btn-ghost px-2 py-0.5 text-xs" onClick={() => setConfirmReset(false)}>
                取消
              </button>
            </span>
          ) : (
            <button className="text-xs text-slate-400 underline" onClick={() => setConfirmReset(true)}>
              恢復示範資料
            </button>
          )}
        </div>

        {stale && step >= 4 ? (
          <div className="card border-amber-300 bg-amber-50 text-sm text-amber-800">
            設定已修改，下面是修改前的模擬結果。
            <button className="btn-primary ml-2 py-1" onClick={run}>
              用新設定重新模擬
            </button>
          </div>
        ) : null}

        {step === 1 ? <LayoutPage key={scenario.id} config={config} onChange={setConfig} onNext={() => setStep(2)} onSave={saveNow} savedAt={project.savedAt ?? null} /> : null}
        {step === 2 ? <StaffPage config={config} onChange={setConfig} onPrev={() => setStep(1)} onNext={() => setStep(3)} /> : null}
        {step === 3 ? <ParamsPage config={config} onChange={setConfig} onPrev={() => setStep(2)} onRun={run} onGoStep={setStep} /> : null}
        {step === 4 && result ? (
          <SimulationPage key={`${scenario.id}-${result.endSec}-${result.orders.length}`} result={result} series={series} autoPlay={autoPlay} onAutoPlayDone={() => setAutoPlay(false)} onGoReport={() => setStep(5)} t={Math.min(t, result.endSec)} setT={setT} />
        ) : null}
        {step === 5 && result && report ? (
          <ReportPage result={result} report={report} capacity={current?.capacity ?? null} findings={findings} series={series} project={project} activeScenarioId={scenario.id} onDuplicate={duplicate} onSelectScenario={selectScenario} />
        ) : null}
      </main>

      {toast ? (
        <div className="fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[90vw] rounded-xl bg-forest-900 px-4 py-2 text-sm text-white shadow-lg" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
