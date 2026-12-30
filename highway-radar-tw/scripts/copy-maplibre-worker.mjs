// MapLibre 6 會以主程式檔案的位置推算 worker 網址；打包後位置改變，所以把 worker 複製到 public 並明確指定
import { copyFileSync, mkdirSync } from 'node:fs'
mkdirSync('public/maplibre', { recursive: true })
copyFileSync('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', 'public/maplibre/maplibre-gl-worker.mjs')
