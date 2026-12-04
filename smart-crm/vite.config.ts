import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// 本機 OCR 字庫（繁中＋英文）以固定檔名放在站點 ocr-lang/ 下，和網站一起部署，不從 CDN 下載。
const LANG_FILES: Record<string, string> = {
  "chi_tra.traineddata.gz": "node_modules/@tesseract.js-data/chi_tra/4.0.0_best_int/chi_tra.traineddata.gz",
  "eng.traineddata.gz": "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
};

function ocrLangAssets(): Plugin {
  const root = fileURLToPath(new URL(".", import.meta.url));
  return {
    name: "ocr-lang-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url?.match(/\/ocr-lang\/([\w.]+)$/);
        const src = m && LANG_FILES[m[1]];
        if (!src) return next();
        res.setHeader("Content-Type", "application/octet-stream");
        res.end(readFileSync(root + src));
      });
    },
    generateBundle() {
      for (const [name, src] of Object.entries(LANG_FILES)) {
        this.emitFile({ type: "asset", fileName: `ocr-lang/${name}`, source: readFileSync(root + src) });
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), ocrLangAssets()],
  build: { chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 },
  test: { include: ["src/test/**/*.test.ts"], environment: "node" },
} as never);
