import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// 一般建置：dist/（可部署 Vercel 靜態網站）
// --mode single：打包成單一 HTML（dist-single/index.html），可放進 AI 數位森林平台或下載離線使用
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "single" ? [react(), viteSingleFile()] : [react()],
  build: mode === "single" ? { outDir: "dist-single", assetsInlineLimit: 100000000, chunkSizeWarningLimit: 100000000 } : { outDir: "dist" },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
}));
