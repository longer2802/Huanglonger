import { BarChart3, FileDown, FileText, FolderDown, FolderUp, LayoutGrid, Loader2, PlayCircle, Save, SlidersHorizontal, Users, X } from "lucide-react";
import { createPortal } from "react-dom";
import ReportDocument from "./components/ReportDocument";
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
import { downloadFile, loadStore, newProject, nextLabel, parseProjectFile, projectFileText, saveStore, type Project, type StoreData } from "./lib/store";
import { buildPdf } from "./lib/pdf";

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
  // 上次按「儲存」時停在哪一步，就回到那一步（模擬與分析要有跑過才行）
  const [step, setStep] = useState<Step>(() => {
    const pj = store.projects.find((p) => p.id === store.activeProjectId) ?? store.projects[0];
    const sc = pj.scenarios.find((x) => x.id === pj.activeScenarioId) ?? pj.scenarios[0];
    const s = (pj.lastStep ?? 1) as Step;
    return s >= 4 && !sc.summary ? 3 : s;
  });
  const [exporting, setExporting] = useState(false);
  const [pendingProject, setPendingProject] = useState<Project | null>(null);
  const projectFileRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLDivElement>(null);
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
    const next = { ...store, projects: store.projects.map((p) => (p.id === project.id ? { ...p, savedAt, lastStep: step } : p)) };
    const ok = saveStore(next);
    if (ok) setStore(next);
    return ok;
  };
  /** 頁首的「儲存」：工作區、人員、參數、各方案的模擬摘要整包存起來，連目前停在哪一步 */
  const saveAll = () => {
    if (saveNow()) setToast(`已儲存（${new Date().toLocaleTimeString("zh-TW", { hour12: false })}）：下次打開會回到「${STEPS[step - 1].label}」，模擬結果會用同樣設定自動重算`);
    else setToast("這個瀏覽器無法儲存（可能是無痕模式），請改用「下載專案檔」保存");
  };
  const tellDownload = (r: string, what: string) =>
    setToast(r === "saved" ? `已下載${what}（iPhone／iPad 在「檔案」App 的下載項目）` : r === "declined" ? "已取消下載" : "這個畫面無法下載檔案，請改用 Safari、Chrome 或電腦打開");
  const exportProject = async () => {
    const r = await downloadFile(`business-flow-project-${new Date().toISOString().slice(0, 10)}.json`, new Blob([projectFileText({ ...project, lastStep: step })], { type: "application/json" }));
    tellDownload(r, "專案檔");
  };
  const readProjectFile = async (f: File) => {
    try {
      setPendingProject(parseProjectFile(await f.text()));
    } catch (e) {
      setToast(`匯入失敗：${e instanceof Error ? e.message : "檔案無法讀取"}`);
    }
  };
  const applyProject = () => {
    if (!pendingProject) return;
    const p = { ...pendingProject, id: uid("pj") };
    setStore({ projects: [p], activeProjectId: p.id });
    setRuns({});
    setT(Infinity);
    const sc = p.scenarios.find((x) => x.id === p.activeScenarioId)!;
    const s = (p.lastStep ?? 1) as Step;
    setStep(s >= 4 && !sc.summary ? 3 : s);
    setPendingProject(null);
    setToast(`已匯入「${p.name}」：工作區、人員、參數都還原了${sc.summary ? "，模擬結果會自動重算" : ""}`);
  };
  /** 匯出報告：在畫面外排好報告版面，轉成 A4 PDF 下載 */
  const exportPdf = async () => {
    if (!result || !report || exporting) return;
    setExporting(true);
    try {
      await new Promise((r) => setTimeout(r, 700)); // 等圖表在畫面外畫好
      const blob = await buildPdf(pdfRef.current!);
      const r = await downloadFile(`business-flow-report-${new Date().toISOString().slice(0, 10)}.pdf`, blob);
      tellDownload(r, "報告 PDF");
    } catch (e) {
      setToast(`報告產生失敗：${e instanceof Error ? e.message : "請再試一次"}`);
    } finally {
      setExporting(false);
    }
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
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:py-3">
          <div className="w-full min-w-0 sm:w-auto sm:flex-1">
            <div className="truncate whitespace-nowrap text-[11px] font-semibold tracking-wider text-forest-600">AI 數位森林｜Business Flow Lab</div>
            <h1 className="whitespace-nowrap text-lg font-extrabold leading-tight text-forest-900 sm:text-xl">餐飲營運流程模擬器</h1>
            <p className="truncate text-xs text-slate-500">在開店之前，先讓流程跑一次。</p>
          </div>
          <div className="flex w-full items-center gap-1.5 sm:w-auto" role="toolbar" aria-label="專案操作">
            <button className="btn-primary flex-1 px-3 sm:flex-none" onClick={saveAll} title="把工作區、人員、參數與模擬結果整包存在這台裝置">
              <Save className="h-4 w-4" /> 儲存
            </button>
            <button className="btn-ghost flex-1 whitespace-nowrap px-3 sm:flex-none" onClick={exportPdf} disabled={!result || exporting} title={result ? "匯出全天營運分析報告（PDF）" : "先完成一次模擬才能匯出報告"}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} {exporting ? "產生中…" : "匯出報告"}
            </button>
            <button className="btn-ghost shrink-0 px-2.5" onClick={exportProject} title="下載完整專案檔（換裝置時用）" aria-label="下載專案檔">
              <FolderDown className="h-4 w-4" />
            </button>
            <button className="btn-ghost shrink-0 px-2.5" onClick={() => projectFileRef.current?.click()} title="匯入專案檔" aria-label="匯入專案檔">
              <FolderUp className="h-4 w-4" />
            </button>
            <input
              ref={projectFileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              aria-label="選擇專案檔"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readProjectFile(f);
                e.target.value = "";
              }}
            />
          </div>
          {project.savedAt ? <p className="w-full truncate text-[11px] text-slate-400">上次儲存：{new Date(project.savedAt).toLocaleString("zh-TW", { hour12: false })}・下次打開會接著用這份設定</p> : null}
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

      {pendingProject ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center" onClick={() => setPendingProject(null)}>
          <div role="dialog" aria-modal="true" aria-label="匯入專案檔" className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-2 text-base font-bold text-forest-800">匯入「{pendingProject.name}」？</h2>
            <p className="text-sm text-slate-600">
              {pendingProject.scenarios.length} 個方案（{pendingProject.scenarios.map((x) => x.label).join("、")}），含工作區、人員、參數與模擬摘要。目前這台裝置上的專案會被取代，建議先按
              <FileDown className="mx-0.5 inline h-3.5 w-3.5" />
              下載備份。
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="btn-ghost py-2.5" onClick={() => setPendingProject(null)}>
                取消
              </button>
              <button className="btn-primary py-2.5" onClick={applyProject}>
                匯入
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {exporting && result && report
        ? createPortal(
            <div style={{ position: "fixed", left: -10000, top: 0, width: 900, pointerEvents: "none" }} aria-hidden>
              <div ref={pdfRef}>
                <ReportDocument result={result} report={report} capacity={current?.capacity ?? null} findings={findings} series={series} project={project} scenarioLabel={scenario.label} />
              </div>
            </div>,
            document.body,
          )
        : null}
      {toast ? (
        <div className="fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[90vw] rounded-xl bg-forest-900 px-4 py-2 text-sm text-white shadow-lg" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
