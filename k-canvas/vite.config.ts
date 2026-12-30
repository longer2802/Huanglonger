import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

/** 開發時把 /api/* 轉給與 Vercel 相同的處理函式 */
function devApi(): Plugin {
  return {
    name: "k-canvas-dev-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const u = req.url ?? "";
        if (!/^\/api\/(bars|stocks)(\?|$)/.test(u)) return next();
        try {
          const mod = await server.ssrLoadModule("/api/_lib/sources.ts");
          const url = "http://localhost" + u;
          const r: Response = u.startsWith("/api/bars") ? await mod.handleBars(new Request(url), process.env) : u.startsWith("/api/stocks") ? await mod.handleStocks() : new Response("{}", { status: 404 });
          res.statusCode = r.status;
          r.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await r.text());
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(e) }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    devApi(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "K-Canvas K線手繪板",
        short_name: "K-Canvas",
        description: "把你的投資想法，畫在每一張K線圖上。",
        lang: "zh-Hant-TW",
        theme_color: "#0B1220",
        background_color: "#0B1220",
        display: "standalone",
        orientation: "any",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml" },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        // 行情資料不放進 Service Worker 快取，避免顯示過期價格；分析資料存在 IndexedDB
        runtimeCaching: [],
      },
    }),
  ],
  test: { environment: "node", include: ["tests/*.test.ts"] },
} as any);
