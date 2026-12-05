import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// 一般建置：dist/（靜態網站，可部署 GitHub Pages / Cloudflare Pages / Vercel）
// --mode single：單一 HTML（dist-single/index.html），可直接用瀏覽器開啟或放進 AI 數位森林平台
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "single" ? [react(), viteSingleFile()] : [react()],
  build: mode === "single" ? { outDir: "dist-single", assetsInlineLimit: 100000000, chunkSizeWarningLimit: 100000000 } : { outDir: "dist" },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
}));
