// 把 ONNX Runtime 的 WASM 檔複製到 public/ort，讓翻譯模型不必從第三方 CDN 下載執行檔
import { cpSync, mkdirSync, readdirSync } from 'node:fs'
const src = 'node_modules/onnxruntime-web/dist'
mkdirSync('public/ort', { recursive: true })
for (const f of readdirSync(src)) if (/^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/.test(f)) cpSync(`${src}/${f}`, `public/ort/${f}`)
console.log('copied onnxruntime wasm to public/ort')
