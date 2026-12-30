import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./ui/App";
import { registerSW } from "virtual:pwa-register";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
registerSW({ immediate: true });

// 僅開發模式：讓自動化測試讀取狀態
if (import.meta.env.DEV) {
  import("./store/app").then((m) => ((window as any).__kc = { get: m.get, set: m.set }));
  import("./chart/ChartView").then((m) => ((window as any).__kcChart = m.chartRef));
}
