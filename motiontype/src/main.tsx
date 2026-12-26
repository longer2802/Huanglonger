import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './ui/App'
import { registerSW } from './sw-register'
import { listFontAssets } from './store/storage'
import { registerUserFont } from './engine/fonts'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
registerSW()
// 重新載入使用者上傳的字型（只在本機）
void (async () => {
  for (const f of await listFontAssets().catch(() => [])) await registerUserFont(f.name, await f.blob.arrayBuffer()).catch(() => undefined)
})()
