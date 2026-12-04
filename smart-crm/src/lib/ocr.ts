// 商品照片文字辨識：Tesseract.js 在瀏覽器本機執行（繁中＋英文），不上傳到任何伺服器、不使用 AI。
// 只「讀出照片上的文字」，不理解商品內容；辨識結果一定要由使用者確認、修改後才寫入欄位。
// 這個檔案只在按下「辨識文字」時才載入。
import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import { simd, relaxedSimd } from "wasm-feature-detect";
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import coreUrl from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import coreSimdUrl from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import coreRelaxedUrl from "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js?url";

export interface OcrProgress {
  stage: string;
  progress: number;
}

const STAGE: Record<string, string> = {
  "loading tesseract core": "載入辨識引擎",
  "initializing tesseract": "初始化",
  "loading language traineddata": "載入字庫",
  "initializing api": "準備辨識",
  "recognizing text": "辨識文字中",
};

const abs = (u: string) => new URL(u, document.baseURI).href;
let workerPromise: Promise<Worker> | null = null;
let cb: ((p: OcrProgress) => void) | null = null;

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      cb?.({ stage: "下載字庫（第一次較久）", progress: 0 });
      const core = (await relaxedSimd()) ? coreRelaxedUrl : (await simd()) ? coreSimdUrl : coreUrl;
      const w = await createWorker(["chi_tra", "eng"], OEM.LSTM_ONLY, {
        workerPath: abs(workerUrl),
        corePath: abs(core),
        langPath: abs("./ocr-lang"),
        gzip: true,
        cacheMethod: "write",
        logger: (m) => cb?.({ stage: STAGE[m.status] ?? m.status, progress: typeof m.progress === "number" ? m.progress : 0 }),
      });
      await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" });
      return w;
    })();
    workerPromise.catch(() => (workerPromise = null));
  }
  return workerPromise;
}

export async function recognize(blob: Blob, onProgress: (p: OcrProgress) => void): Promise<string> {
  cb = onProgress;
  try {
    const w = await getWorker();
    const r = await w.recognize(blob);
    // 中文字之間的空白移除，保留換行
    return r.data.text
      .split("\n")
      .map((l) => l.replace(/(?<=[一-鿿])\s+(?=[一-鿿])/g, "").trim())
      .filter(Boolean)
      .join("\n");
  } finally {
    cb = null;
  }
}
