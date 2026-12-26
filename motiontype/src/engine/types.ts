// 字動聲 MotionType：專案資料結構（全部可 JSON 序列化，存在 IndexedDB 或匯出成 .json）

export type Easing =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'backOut'
  | 'backIn'
  | 'elasticOut'
  | 'bounceOut'
  | 'expoOut'
  | 'circOut'

export type GradientStop = { at: number; color: string }

export type Fill =
  | { type: 'solid'; color: string }
  | { type: 'linear'; stops: GradientStop[]; angle: number } // 雙色或多色漸層
  | { type: 'rainbow'; saturation?: number; lightness?: number; perChar?: boolean }
  | { type: 'perChar'; colors: string[] } // 逐字不同顏色

export interface Stroke {
  color: string
  width: number // 此層描邊寬度（px，會由內往外累加）
}

export interface TextStyle {
  font: string // 字型家族名稱
  weight: number
  size: number // 最大字級（以短邊 1080 為基準的 px）；會自動縮小以免超出框
  letterSpacing: number // em
  lineHeight: number // 倍數
  align: 'left' | 'center' | 'right'
  italic?: boolean
  skewX?: number // 傾斜（度）
  scaleX?: number
  scaleY?: number
  fill: Fill
  strokes?: Stroke[] // 外描邊，陣列第 0 個在最內層；至少支援三層
  innerStroke?: Stroke // 內描邊
  extrude?: { depth: number; color: string; angle: number; shade?: boolean } // 立體厚度
  shadow?: { color: string; blur: number; x: number; y: number } // 投影
  longShadow?: { color: string; length: number; angle: number } // 長陰影
  glow?: { color: string; blur: number; strength?: number } // 外發光
  highlight?: { color: string; opacity: number } // 上半部亮面高光
  box?: { color: string; padding: number; radius: number; perChar?: boolean; stroke?: string } // 文字底色／圓角框／翻牌卡片
  filter?: { hue: number; saturate: number; brightness: number } // 色相、飽和度、亮度
  underline?: { color: string; thickness: number } // 下畫線（搭配「下畫線掃過」動畫）
  opacity?: number
}

/** 動畫種類（30 種以上；enter＝進場、idle＝停留、exit＝退場） */
export type AnimType =
  | 'none'
  | 'fadeIn'
  | 'fadeOut'
  | 'slideLeft'
  | 'slideRight'
  | 'slideUp'
  | 'slideDown'
  | 'bounce'
  | 'popChars'
  | 'slam'
  | 'shake'
  | 'heartbeat'
  | 'zoom'
  | 'typewriter'
  | 'revealChars'
  | 'colorCycle'
  | 'wave'
  | 'flip'
  | 'spin'
  | 'jelly'
  | 'blink'
  | 'neon'
  | 'ghost'
  | 'mask'
  | 'lines'
  | 'countUp'
  | 'stamp'
  | 'burst'
  | 'flip3d'
  | 'emphasis'
  | 'underline'
  | 'zoomOut'
  | 'float'
  | 'scatter'
  | 'rise'
  | 'blurIn'
  | 'swing'
  | 'tracking'
  | 'glitch'

export interface AnimStep {
  type: AnimType
  duration: number // ms（停留動畫為一個週期）
  ease?: Easing
  stagger?: number // 逐字間隔 ms
  intensity?: number // 強度 0~2，預設 1
  delay?: number // ms
  direction?: 'left' | 'right' | 'up' | 'down'
  loops?: number // 停留動畫循環次數，0＝無限
}

export interface AnimSpec {
  enter: AnimStep
  idle: AnimStep
  exit: AnimStep
  speed?: number // 整體速度倍率
  trail?: { count: number; gap: number; opacity: number; dx?: number; dy?: number; color?: string } // 殘影
}

/** 動態數字 */
export interface CounterSpec {
  from: number
  to: number
  decimals: number
  thousands: boolean
  prefix: string
  suffix: string
  duration: number
  ease: Easing
  bar?: { color: string; track: string; height: number } // 進度條
}

/** 關鍵字強調（例如「100個App」獨立放大、重砸） */
export interface Emphasis {
  match: string
  color?: string
  fill?: Fill
  scale?: number
  anim?: AnimType
  delay?: number
}

export interface LayerBase {
  id: string
  name: string
  x: number // 中心點（0~1，相對畫布寬）
  y: number // 中心點（0~1，相對畫布高）
  rotation: number // 度
  scale: number
  opacity: number
  visible: boolean
  locked: boolean
  start: number // ms
  end: number // ms；0＝到作品結束
  anim: AnimSpec
  role?: string // 商業海報欄位用（title、price-0…）
  /** 主文字分成標題／副標兩個圖層時：first＝第一行，rest＝第二行以後 */
  part?: 'first' | 'rest'
}

export interface TextLayer extends LayerBase {
  kind: 'text'
  text: string
  style: TextStyle
  boxW: number // 文字框寬（0~1，相對畫布寬）
  boxH: number // 文字框高（0~1，相對畫布高）
  vertical?: boolean // 直式
  arc?: number // 文字圓環：沿圓排列的角度（360＝一圈）
  spiral?: boolean // 文字螺旋
  counter?: CounterSpec
  emphasis?: Emphasis[]
}

export interface ShapeLayer extends LayerBase {
  kind: 'shape'
  shape: 'rect' | 'circle' | 'burst' | 'ring' | 'line' | 'star' | 'bubble'
  w: number // 0~1 相對畫布寬
  h: number // 0~1 相對畫布高
  fill: string
  stroke?: string
  strokeWidth?: number
  radius?: number
  points?: number // 爆炸、星形的尖角數
}

export interface ImageLayer extends LayerBase {
  kind: 'image'
  asset: string // IndexedDB 素材 key 或 data URL
  w: number // 0~1 相對畫布寬
}

export type Layer = TextLayer | ShapeLayer | ImageLayer

export type DecorType =
  | 'rays' // 放射線
  | 'speedlines' // 漫畫速度線
  | 'halftone' // 網點
  | 'paper' // 紙張紋理
  | 'burst' // 爆炸對話框
  | 'exclaim' // 驚嘆號裝飾
  | 'sparkles' // 閃光
  | 'confetti' // 彩紙
  | 'frame' // 邊框
  | 'letterbox' // 電影黑邊
  | 'grain' // 底片顆粒
  | 'vignette' // 暗角
  | 'scribble' // 手繪底線
  | 'dots' // 圓點
  | 'leaves' // 葉子
  | 'lightleak' // 漏光
  | 'scanlines' // 掃描線
  | 'grid' // 格線

export interface Decor {
  id: string
  type: DecorType
  enabled: boolean
  colors: string[]
  opacity: number
  speed?: number
  amount?: number
  y?: number // 0~1 位置（底線、爆炸框）
  size?: number // 0~1 尺寸
}

export type Background =
  | { type: 'transparent' }
  | { type: 'solid'; color: string }
  | { type: 'gradient'; colors: string[]; angle: number; radial?: boolean }
  | { type: 'image'; asset: string; fit: 'cover' | 'contain'; dim?: number }
  | { type: 'video'; asset: string; dim?: number }
  | { type: 'chroma'; color: string } // 綠幕／藍幕

export interface Cue {
  id: string
  start: number
  end: number
  text: string
  keywords?: string[]
}

export interface SubtitleTrack {
  cues: Cue[]
  estimated: boolean // 時間是否為估算（非辨識結果）
  source: 'manual' | 'srt' | 'vtt' | 'asr'
  y: number // 0~1
  boxW: number
  style: TextStyle
  anim: AnimType // 逐句動畫
  perChar: boolean // 逐字動畫
  keywordColor: string
  video?: string // 影片素材 key
  maxChars: number // 每句字數
}

export interface MenuItem {
  name: string
  price: string
  old?: string
}

export interface PosterData {
  brand: string
  title: string
  subtitle: string
  date: string
  hours: string
  note: string
  items: MenuItem[]
  logo?: string
}

export interface Project {
  id: string
  name: string
  version: 1
  createdAt: number
  updatedAt: number
  width: number
  height: number
  sizePreset: string
  duration: number // ms
  fps: number
  loop: boolean
  holdEnd: boolean // 播放後停留最後一格
  seed: number // 隨機動畫種子：預覽與匯出一致
  background: Background
  decor: Decor[]
  layers: Layer[]
  templateId?: string
  mode?: CreationMode
  poster?: PosterData
  subtitles?: SubtitleTrack
  favorite?: boolean
  sound?: SoundTrack
}

// ───────── 音效 ─────────

/** 內建音效（全部在瀏覽器即時合成，不需要下載、不需要授權） */
export type SfxId =
  | 'whoosh'
  | 'swoosh'
  | 'impact'
  | 'boom'
  | 'thud'
  | 'pop'
  | 'bubble'
  | 'click'
  | 'key'
  | 'tick'
  | 'ding'
  | 'chime'
  | 'sparkle'
  | 'magic'
  | 'riser'
  | 'drop'
  | 'glitch'
  | 'zap'
  | 'laser'
  | 'boing'
  | 'stamp'
  | 'cash'
  | 'heartbeat'
  | 'shutter'
  | 'scratch'
  | 'buzz'
  | 'clap'
  | 'kick'
  | 'snare'
  | 'bass'
  | 'notify'
  | 'flip'
  | 'tape'
  | 'gong'
  | 'swell'
  | 'drumroll'

/** 背景音樂風格（即時合成的循環配樂） */
export type BgmId = 'none' | 'hype' | 'lofi' | 'cinematic' | 'tech' | 'cute' | 'news' | 'chill' | 'drama' | 'retro' | 'trap' | 'luxury' | 'variety'

/** 音效氛圍組：同一個動畫在不同氛圍下配不同的聲音 */
export type SoundKit = 'variety' | 'pop' | 'cinematic' | 'tech' | 'cute' | 'clean' | 'hype' | 'soft' | 'retro' | 'luxury'

/** 音效觸發時機：跟著圖層動畫走（改時間、換位置都會自動對齊） */
export type CueOn = 'enter' | 'chars' | 'idle' | 'exit' | 'emphasis'

export interface SoundCue {
  id: string
  sfx: SfxId
  gain: number // 0~1.5
  pitch?: number // 半音，-12~12
  /** 綁定的圖層；沒有綁定時使用 at（絕對時間） */
  layer?: string
  on?: CueOn
  offset?: number // ms，相對於觸發點
  at?: number // ms，絕對時間
}

export interface SoundTrack {
  enabled: boolean
  volume: number // 總音量 0~1
  kit: SoundKit
  bgm: BgmId
  bgmVolume: number // 0~1
  bpm?: number
  cues: SoundCue[]
  /** 使用者自己上傳的音樂或音效（存在 IndexedDB） */
  upload?: { asset: string; name: string; gain: number; offset: number }
}

export type CreationMode = 'variety' | 'caption' | 'poster' | 'slide' | 'number' | 'intro'

export interface RenderOptions {
  /** 不畫背景（透明輸出）；棋盤格只在預覽時另外畫 */
  transparent?: boolean
  /** 預覽用棋盤格 */
  checker?: boolean
  /** 短影音字幕安全區（只在預覽顯示） */
  safeArea?: boolean
  /** 影片背景的目前畫面 */
  videoFrame?: CanvasImageSource | null
  /** 已解碼的圖片素材 */
  images?: Map<string, CanvasImageSource>
  /** 收集各圖層邊界，給編輯器點選與拖曳 */
  collect?: Map<string, LayerBounds>
  /** 選取框 */
  selected?: string | null
  /** 只輸出文字本體（不畫背景與裝飾） */
  textOnly?: boolean
  /** 不畫指定圖層（編輯文字時） */
  hide?: string | null
}

export interface LayerBounds {
  cx: number
  cy: number
  w: number
  h: number
  rotation: number
}
