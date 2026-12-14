// Base44 端 src/routes/index.jsx（本機不使用；部署時上傳到 Base44 的 src/routes/index.jsx）
import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const Entry = lazy(() => import("../hr/entry.jsx"));

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "房產投資雷達 House ROI" },
      { name: "description", content: "房產投資雷達 House ROI｜用數據找到房產的投資價值。" },
      { name: "theme-color", content: "#173C35" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "房產投資雷達" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "#F7F8F5" }} />}>
      <Entry />
    </Suspense>
  );
}
