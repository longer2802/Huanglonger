import "./style.css";
import { PLAN_CSS } from "./ui/plan2d";
import { App } from "./ui/app";

const st = document.createElement("style");
st.textContent = PLAN_CSS;
document.head.appendChild(st);

const app = new App();
(window as any).__app = app;
app.init().catch((e) => {
  console.error(e);
  document.getElementById("app")!.innerHTML = `<div class="boot"><b>啟動失敗</b><span>${String(e?.message ?? e)}</span><small>請重新整理頁面；若持續發生，請改用最新版 Chrome、Safari 或 Edge。</small></div>`;
});
