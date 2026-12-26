import { renderFrame } from '../src/engine/render'
import { ensureFonts } from '../src/engine/fonts'
import { TEMPLATES, newProject } from '../src/templates'

const params = new URLSearchParams(location.search)
const t = Number(params.get('t') ?? 2400)
const only = params.get('id')
const size = params.get('size') ?? undefined
const text = params.get('text') ?? undefined
const g = document.getElementById('g')!
;(async () => {
  const list = only ? TEMPLATES.filter((x) => x.id === only) : TEMPLATES
  const projects = list.map((d) => newProject({ templateId: d.id, size, text }))
  await Promise.all(projects.map((p) => ensureFonts(p)))
  for (const p of projects) {
    const fig = document.createElement('figure')
    const c = document.createElement('canvas')
    const s = 360 / Math.max(p.width, p.height)
    c.width = Math.round(p.width * s)
    c.height = Math.round(p.height * s)
    fig.append(c, `${p.templateId}`)
    g.append(fig)
    renderFrame(p, t, c.getContext('2d')!, { scale: s, checker: true })
  }
  ;(window as any).done = true
})().catch((e) => { document.body.append(String(e?.stack || e)); (window as any).done = true })
