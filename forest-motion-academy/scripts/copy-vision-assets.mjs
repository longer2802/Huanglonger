// 把 MediaPipe 的 WASM（Apache-2.0）從 node_modules 複製到 public/wasm，並下載人體姿勢模型到 public/models。
// 執行時一律從本站讀取，不依賴第三方 CDN；模型以 SHA-256 驗證完整性。
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const W = 'node_modules/@mediapipe/tasks-vision/wasm/'
mkdirSync('public/wasm', { recursive: true })
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) copyFileSync(W + f, 'public/wasm/' + f)

const MODELS = {
  lite: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a',
  full: '4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad',
}
mkdirSync('public/models', { recursive: true })
const sha = (b) => createHash('sha256').update(b).digest('hex')
for (const [name, want] of Object.entries(MODELS)) {
  const file = `public/models/pose_landmarker_${name}.task`
  if (existsSync(file) && sha(readFileSync(file)) === want) continue
  const url = `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${name}/float16/1/pose_landmarker_${name}.task`
  const r = await fetch(url)
  if (!r.ok) throw new Error(`下載模型失敗 ${url}：HTTP ${r.status}`)
  const buf = Buffer.from(await r.arrayBuffer())
  if (sha(buf) !== want) throw new Error(`模型 ${name} SHA-256 不符，拒絕使用`)
  writeFileSync(file, buf)
  console.log('downloaded', file, buf.length)
}
