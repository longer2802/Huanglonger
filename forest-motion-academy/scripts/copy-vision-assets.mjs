// 把 MediaPipe 的 WASM（Apache-2.0）從 node_modules 複製到 public/wasm，並下載人體姿勢模型到 public/models。
// 執行時一律從本站讀取，不依賴第三方 CDN；模型以 SHA-256 驗證完整性。
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const W = 'node_modules/@mediapipe/tasks-vision/wasm/'
mkdirSync('public/wasm', { recursive: true })
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) copyFileSync(W + f, 'public/wasm/' + f)

const MODELS = {
  lite: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a',
  full: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1',
}
mkdirSync('public/models', { recursive: true })
const sha = (b) => createHash('sha256').update(b).digest('hex')
for (const [name, want] of Object.entries(MODELS)) {
  const file = `public/models/pose_landmarker_${name}.task`
  if (existsSync(file) && sha(readFileSync(file)) === want) continue
  const url = `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${name}/float16/1/pose_landmarker_${name}.task`
  // 下載偶爾會被截斷：最多重試 4 次，每次都驗證 SHA-256
  let buf = null
  for (let i = 1; i <= 4 && !buf; i++) {
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const b = Buffer.from(await r.arrayBuffer())
      if (sha(b) === want) buf = b
      else console.warn(`模型 ${name} 第 ${i} 次下載驗證不符（${b.length} bytes），重試`)
    } catch (e) {
      console.warn(`模型 ${name} 第 ${i} 次下載失敗：${e.message}`)
    }
    if (!buf) await new Promise((r) => setTimeout(r, 1500 * i))
  }
  if (!buf) throw new Error(`模型 ${name} 下載或 SHA-256 驗證失敗，拒絕使用`)
  writeFileSync(file, buf)
  console.log('downloaded', file, buf.length)
}
