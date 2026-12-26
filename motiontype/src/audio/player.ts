import { useEditor } from '../store/editor'
import { soundKey } from './design'
import { renderSoundtrack } from './render'

/**
 * 編輯器預覽的聲音：作品改變時（停頓 250ms 後）重新離線合成整段音軌，
 * 播放時從目前時間開始放，拖時間軸、循環回到開頭都會重新對齊。
 */
let ctx: AudioContext | null = null
let buffer: AudioBuffer | null = null
let bufferKey = ''
let pendingKey = ''
let src: AudioBufferSourceNode | null = null
let startedAt = 0 // ctx 時間
let startedFrom = 0 // 作品時間 ms
let muted = false
let timer: ReturnType<typeof setTimeout> | undefined

function audio(): AudioContext {
  ctx ??= new AudioContext({ latencyHint: 'interactive' })
  return ctx
}

/** iPhone Safari 需要在使用者點擊時解鎖聲音（播放鍵會呼叫） */
export function unlockAudio() {
  const c = audio()
  if (c.state !== 'running') void c.resume()
  // 播一格靜音，讓 iOS 靜音開關以外的狀況也能出聲
  const b = c.createBuffer(1, 1, c.sampleRate)
  const s = c.createBufferSource()
  s.buffer = b
  s.connect(c.destination)
  s.start()
}

export function setPreviewMuted(v: boolean) {
  muted = v
  if (v) stop()
}

function stop() {
  if (src) {
    try {
      src.stop()
    } catch {
      /* 已停止 */
    }
    src.disconnect()
    src = null
  }
}

function start(fromMs: number) {
  stop()
  if (!buffer || muted) return
  const c = audio()
  if (c.state !== 'running') void c.resume()
  const off = fromMs / 1000
  if (off >= buffer.duration - 0.02) return
  src = c.createBufferSource()
  src.buffer = buffer
  src.connect(c.destination)
  startedAt = c.currentTime + 0.01
  startedFrom = fromMs
  src.start(startedAt, off)
}

function expectedTime() {
  return startedFrom + (audio().currentTime - startedAt) * 1000
}

async function rebuild(key: string) {
  const p = useEditor.getState().project
  if (!p) return
  pendingKey = key
  try {
    const b = key === 'off' ? null : await renderSoundtrack(p)
    if (pendingKey !== key) return
    buffer = b
    bufferKey = key
    const st = useEditor.getState()
    if (st.playing) start(st.time)
    else stop()
  } catch {
    buffer = null
  }
}

let wasPlaying = false
let lastTime = 0
let lastProject: unknown = null

/** 掛上播放同步（編輯器開啟時呼叫一次，回傳解除函式） */
export function attachPreviewAudio(): () => void {
  const unsub = useEditor.subscribe((st) => {
    const p = st.project
    if (!p) {
      stop()
      return
    }
    if (p !== lastProject) {
      lastProject = p
      const key = soundKey(p)
      if (key !== bufferKey && key !== pendingKey) {
        clearTimeout(timer)
        stop()
        timer = setTimeout(() => void rebuild(key), 250)
      }
    }
    if (st.playing) {
      // 剛按下播放、拖動時間軸，或循環回到開頭 → 重新對齊
      const jumped = !src || Math.abs(expectedTime() - st.time) > 150 || st.time < lastTime - 50
      if (!wasPlaying || jumped) start(st.time)
    } else if (wasPlaying) stop()
    wasPlaying = st.playing
    lastTime = st.time
  })
  return () => {
    unsub()
    stop()
    clearTimeout(timer)
    lastProject = null
    bufferKey = ''
    pendingKey = ''
    buffer = null
    wasPlaying = false
  }
}
