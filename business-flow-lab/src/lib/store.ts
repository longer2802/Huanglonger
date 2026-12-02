/**
 * 本機儲存（LocalStorage）：模擬專案、方案、每次模擬的摘要。
 * 不需要登入；資料只存在這個瀏覽器（每位使用者各自一份）。
 */
import type { RunSummary } from "../engine/metrics";
import { preset, uid } from "../engine/presets";
import type { ProjectConfig } from "../engine/types";

export interface Scenario {
  id: string;
  label: string;
  config: ProjectConfig;
  summary?: RunSummary;
  ranAt?: string;
}

export interface Project {
  id: string;
  name: string;
  updatedAt: string;
  scenarios: Scenario[];
  activeScenarioId: string;
  /** 最後一次按「暫時儲存」的時間 */
  savedAt?: string;
}

export interface StoreData {
  projects: Project[];
  activeProjectId: string;
}

const KEY = "business-flow-lab:v2";

export function newProject(config: ProjectConfig = preset()): Project {
  const scenario: Scenario = { id: uid("sc"), label: "方案A", config };
  return { id: uid("pj"), name: config.name, updatedAt: new Date().toISOString(), scenarios: [scenario], activeScenarioId: scenario.id };
}

export function loadStore(): StoreData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw) as StoreData;
      // 只接受第 2 版（工作區＋人員走動）的資料
      if (Array.isArray(data.projects) && data.projects.length && data.projects.every((p) => p.scenarios?.length && p.scenarios.every((s) => s.config?.version === 2))) return data;
    }
  } catch {
    /* 讀不到就用示範專案 */
  }
  const p = newProject();
  return { projects: [p], activeProjectId: p.id };
}

export function saveStore(data: StoreData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/** 下一個方案代號：方案A、方案B… */
export function nextLabel(project: Project) {
  const used = new Set(project.scenarios.map((s) => s.label));
  for (let i = 0; i < 26; i++) {
    const label = `方案${String.fromCharCode(65 + i)}`;
    if (!used.has(label)) return label;
  }
  return `方案${project.scenarios.length + 1}`;
}

/**
 * 在 Claude 預覽頁裡，網頁不能自己觸發下載，要透過預覽頁提供的「下載」功能（會先問使用者確認）；
 * 在平台或下載的 HTML 檔裡，直接用瀏覽器下載。
 */
type ClaudeDownloads = { save: (r: { filename: string; data: string | Blob }) => Promise<{ status: string }> };
let downloadsPromise: Promise<ClaudeDownloads | null> | null = null;
function claudeDownloads(): Promise<ClaudeDownloads | null> {
  const w = window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } };
  if (!w.claude?.use) return Promise.resolve(null);
  downloadsPromise ??= w.claude.use("downloads").then((d) => (d as ClaudeDownloads) ?? null, () => null);
  return downloadsPromise;
}
// 預先取得，按下按鈕時就不用等
if (typeof window !== "undefined") setTimeout(() => void claudeDownloads(), 0);

/** 回傳 "saved"（已存）、"declined"（使用者取消）或 "failed"（這裡無法下載） */
export async function downloadText(filename: string, text: string, type = "text/plain"): Promise<"saved" | "declined" | "failed"> {
  const d = await claudeDownloads();
  if (d) {
    try {
      await d.save({ filename, data: new Blob([text], { type }) });
      return "saved";
    } catch (e) {
      return (e as { code?: string })?.code === "declined" ? "declined" : "failed";
    }
  }
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "saved";
}

export function csvEscape(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
