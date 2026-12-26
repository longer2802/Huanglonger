import { anim, grad, solid, st, step, strokes, type TemplateDef, type TemplateText } from './schema'

/** 主文字圖層（使用者輸入的文字） */
export function main(style: TemplateText['style'], a: TemplateText['anim'], extra: Partial<TemplateText> = {}): TemplateText {
  return { kind: 'text', role: 'main', from: 'main', x: 0.5, y: 0.5, boxW: 0.86, boxH: 0.46, style, anim: a, ...extra }
}

export const BIG_NUM = { color: '#FF2D2D', scale: 1.38, anim: 'slam' as const, delay: 520 }

// A 台灣綜藝系列
export const VARIETY: TemplateDef[] = [
  {
    id: 'tw-variety-burst',
    no: 1,
    name: '台灣綜藝爆字',
    category: 'variety',
    mode: 'variety',
    tags: ['立體黃字', '綜藝', '爆字', '放射線'],
    featured: true,
    duration: 3000,
    sample: '真的假的！',
    background: { type: 'solid', color: '#FFB800' },
    decor: [
      { type: 'rays', enabled: true, colors: ['#FF5A1F', '#FFC21A'], opacity: 1, amount: 20, speed: 1 },
      { type: 'exclaim', enabled: true, colors: ['#FFFFFF', '#1A1A1A'], opacity: 1, amount: 4 },
    ],
    layers: [
      main(
        st('Noto Sans TC', 900, 220, grad(90, '#FFF6A8', '#FFE03A', '#FFB300'), {
          strokes: strokes(['#1A1A1A', 10], ['#FFFFFF', 12], ['#1A1A1A', 9]),
          extrude: { depth: 18, color: '#B4360C', angle: 70 },
          highlight: { color: '#FFFFFF', opacity: 0.55 },
          letterSpacing: 0.01,
          lineHeight: 1.12,
        }),
        anim(step('slam', 620), step('shake', 1000, { intensity: 0.35 }), step('none', 300)),
        { autoEmphasis: BIG_NUM, rotation: -4 },
      ),
    ],
  },
  {
    id: 'rainbow-bounce',
    no: 2,
    name: '彩虹立體彈跳',
    category: 'variety',
    mode: 'variety',
    tags: ['彩虹泡泡', '彈跳', '立體', '可愛'],
    featured: true,
    duration: 3000,
    sample: '今晚吃火鍋！',
    background: { type: 'gradient', colors: ['#7FD3FF', '#C9F0FF'], angle: 90 },
    decor: [
      { type: 'dots', enabled: true, colors: ['rgba(255,255,255,0.55)'], opacity: 1, size: 1.2, speed: 1 },
      { type: 'sparkles', enabled: true, colors: ['#FFFFFF', '#FFF27A'], opacity: 1, amount: 12 },
    ],
    layers: [
      main(
        st('Chiron GoRound TC', 900, 210, { type: 'rainbow', saturation: 92, lightness: 60 }, {
          strokes: strokes(['#FFFFFF', 13], ['#1E2A55', 9]),
          extrude: { depth: 16, color: '#1E2A55', angle: 80, shade: false },
          highlight: { color: '#FFFFFF', opacity: 0.6 },
          lineHeight: 1.15,
        }),
        anim(step('popChars', 520, { stagger: 75 }), step('wave', 1400, { intensity: 0.8 }), step('none', 300)),
        { autoEmphasis: { scale: 1.25, anim: 'bounce', delay: 300 } },
      ),
    ],
  },
  {
    id: 'red-white-shock',
    no: 13,
    name: '紅白震驚',
    category: 'variety',
    mode: 'variety',
    tags: ['震驚', '速度線', '紅色'],
    duration: 3000,
    sample: '什麼？！',
    background: { type: 'solid', color: '#E1061A' },
    decor: [{ type: 'speedlines', enabled: true, colors: ['#FFFFFF'], opacity: 0.85, amount: 80, speed: 1 }],
    layers: [
      main(
        st('Noto Sans TC', 900, 230, solid('#FFFFFF'), {
          strokes: strokes(['#E1061A', 8], ['#1A1A1A', 14]),
          shadow: { color: 'rgba(0,0,0,0.5)', blur: 0, x: 14, y: 16 },
          skewX: -8,
        }),
        anim(step('zoom', 380, { ease: 'expoOut' }), step('shake', 900, { intensity: 1.3 })),
      ),
    ],
  },
  {
    id: 'roast-bubble',
    no: 14,
    name: '爆笑吐槽',
    category: 'variety',
    mode: 'variety',
    tags: ['吐槽', '對話框', '網點'],
    duration: 3000,
    sample: '你認真？',
    background: { type: 'solid', color: '#FFE45C' },
    decor: [{ type: 'halftone', enabled: true, colors: ['#FF9F1C'], opacity: 0.7, size: 1 }],
    layers: [
      { kind: 'shape', shape: 'bubble', x: 0.5, y: 0.47, w: 0.82, h: 0.28, fill: '#FFFFFF', stroke: '#1A1A1A', strokeWidth: 10, rotation: -3, anim: anim(step('jelly', 700)) },
      main(
        st('Huninn', 900, 170, solid('#1A1A1A'), { strokes: strokes(['#FF4FA0', 6]) }),
        anim(step('jelly', 760, { delay: 120 }), step('swing', 1600, { intensity: 0.8 })),
        { y: 0.47, boxW: 0.7, boxH: 0.2, rotation: -3 },
      ),
    ],
  },
  {
    id: 'comic-explosion',
    no: 3,
    name: '漫畫爆炸登場',
    category: 'variety',
    mode: 'variety',
    tags: ['漫畫爆炸', '爆炸框', '速度線'],
    featured: true,
    duration: 3000,
    sample: '登場！',
    background: { type: 'solid', color: '#FFFFFF' },
    decor: [
      { type: 'speedlines', enabled: true, colors: ['#1A1A1A'], opacity: 0.9, amount: 90, size: 1.1 },
      { type: 'burst', enabled: true, colors: ['#FFE600', '#1A1A1A'], opacity: 1, amount: 15, size: 0.86 },
    ],
    layers: [
      main(
        st('Noto Sans TC', 900, 200, solid('#FF2A2A'), {
          strokes: strokes(['#FFFFFF', 9], ['#1A1A1A', 10]),
          extrude: { depth: 14, color: '#1A1A1A', angle: 60, shade: false },
          highlight: { color: '#FFFFFF', opacity: 0.35 },
        }),
        anim(step('burst', 780, { delay: 150 }), step('shake', 1200, { intensity: 0.4 })),
        { boxW: 0.62, boxH: 0.3, rotation: -6 },
      ),
    ],
  },
  {
    id: 'mega-slam',
    no: 15,
    name: '巨大重砸',
    category: 'variety',
    mode: 'variety',
    tags: ['重砸', '巨大', '長陰影'],
    duration: 3000,
    sample: '重點來了',
    background: { type: 'solid', color: '#121212' },
    decor: [{ type: 'grain', enabled: true, colors: ['#ffffff'], opacity: 1 }],
    layers: [
      main(
        st('Noto Sans TC', 900, 280, solid('#FFFFFF'), {
          strokes: strokes(['#121212', 6]),
          longShadow: { color: '#D4F56A', length: 34, angle: 45 },
          lineHeight: 1.05,
        }),
        anim(step('slam', 560, { intensity: 1.6 }), step('heartbeat', 1100, { intensity: 0.5 })),
      ),
    ],
  },
  {
    id: 'warning-alert',
    no: 16,
    name: '驚嘆警告',
    category: 'variety',
    mode: 'variety',
    tags: ['警告', '注意', '印章'],
    duration: 3000,
    sample: '注意！',
    background: { type: 'solid', color: '#FFD60A' },
    decor: [
      { type: 'frame', enabled: true, colors: ['#1A1A1A'], opacity: 1 },
      { type: 'exclaim', enabled: true, colors: ['#E5262B', '#1A1A1A'], opacity: 1, amount: 4 },
    ],
    layers: [
      { kind: 'shape', shape: 'rect', x: 0.5, y: 0.5, w: 0.84, h: 0.24, fill: '#1A1A1A', radius: 24, anim: anim(step('stamp', 520)) },
      main(
        st('Noto Sans TC', 900, 190, solid('#FFD60A'), { letterSpacing: 0.06 }),
        anim(step('stamp', 520), step('blink', 700, { loops: 3 })),
        { boxW: 0.76, boxH: 0.2 },
      ),
    ],
  },
  {
    id: 'silly-shake',
    no: 17,
    name: '搞笑抖動',
    category: 'variety',
    mode: 'variety',
    tags: ['抖動', '可愛', '多色'],
    duration: 3000,
    sample: '笑死我了',
    background: { type: 'gradient', colors: ['#FFD3E8', '#FFF1C9'], angle: 120 },
    decor: [{ type: 'confetti', enabled: true, colors: ['#FF6FA8', '#FFC93C', '#5CC9F5', '#7BD389'], opacity: 0.9, amount: 40 }],
    layers: [
      main(
        st('Chiron GoRound TC', 900, 200, { type: 'perChar', colors: ['#FF4F8B', '#FF9F1C', '#2EC4B6', '#5B6CFF'] }, {
          strokes: strokes(['#FFFFFF', 12], ['#3A2A4A', 7]),
          extrude: { depth: 10, color: '#3A2A4A', angle: 90, shade: false },
        }),
        anim(step('popChars', 450, { stagger: 60 }), step('shake', 1000, { intensity: 0.9 })),
      ),
    ],
  },
  {
    id: 'variety-lower-third',
    no: 18,
    name: '綜藝字幕條',
    category: 'variety',
    mode: 'caption',
    tags: ['字幕條', '透明背景', '下方字幕'],
    duration: 3000,
    sample: '這真的太扯了吧',
    background: { type: 'transparent' },
    decor: [],
    layers: [
      { kind: 'shape', shape: 'rect', x: 0.5, y: 0.8, w: 0.92, h: 0.09, fill: '#FFE14D', radius: 18, stroke: '#1A1A1A', strokeWidth: 8, anim: anim(step('slideLeft', 420, { ease: 'expoOut' })) },
      { kind: 'text', role: 'tag', text: '精彩畫面', x: 0.2, y: 0.735, boxW: 0.3, boxH: 0.05, rotation: -4, style: st('Noto Sans TC', 900, 60, solid('#FFFFFF'), { box: { color: '#E5262B', padding: 18, radius: 10 } }), anim: anim(step('popChars', 360, { delay: 260, stagger: 40 })) },
      main(
        st('Noto Sans TC', 900, 96, solid('#1A1A1A'), { strokes: strokes(['#FFFFFF', 4]) }),
        anim(step('revealChars', 300, { stagger: 35, delay: 200 }), step('none', 1000)),
        { y: 0.8, boxW: 0.86, boxH: 0.075 },
      ),
    ],
  },
  {
    id: 'question-pop',
    no: 19,
    name: '問號登場',
    category: 'variety',
    mode: 'variety',
    tags: ['問號', '疑問', '旋轉'],
    duration: 3000,
    sample: '這是什麼？',
    background: { type: 'solid', color: '#5B3FD9' },
    decor: [{ type: 'dots', enabled: true, colors: ['rgba(255,255,255,0.18)'], opacity: 1, size: 1.4 }],
    layers: [
      { kind: 'text', role: 'deco', text: '？', x: 0.74, y: 0.3, boxW: 0.5, boxH: 0.3, rotation: 14, style: st('Noto Sans TC', 900, 520, solid('rgba(255,255,255,0.14)')), anim: anim(step('spin', 800), step('swing', 2200, { intensity: 1.5 })) },
      main(
        st('Noto Sans TC', 900, 200, solid('#FFFFFF'), {
          strokes: strokes(['#1A1046', 12]),
          extrude: { depth: 14, color: '#FFC93C', angle: 90, shade: false },
        }),
        anim(step('spin', 700, { ease: 'backOut' }), step('swing', 1800, { intensity: 0.7 })),
      ),
    ],
  },
]
