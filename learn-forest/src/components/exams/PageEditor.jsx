import { useEffect, useState } from 'react'
import { Crop, EyeOff, Maximize2, RotateCcw, RotateCw, Trash2, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import RectDrawer from '@/components/lf/RectDrawer'
import { renderEdited } from '@/lib/image'
import { cn } from '@/lib/utils'

const pct = v => `${v * 100}%`

// 單頁編輯：旋轉、裁切、個資遮蔽、放大預覽
export default function PageEditor({ page, onChange, onRemove }) {
  const [tool, setTool] = useState(null)
  const [preview, setPreview] = useState(null)
  const [zoom, setZoom] = useState(false)
  const e = page.edits
  useEffect(() => {
    let url
    renderEdited(page.src, { rotate: e.rotate }, 1400).then(({ blob }) => { url = URL.createObjectURL(blob); setPreview(url) })
    return () => url && URL.revokeObjectURL(url)
  }, [page.src, e.rotate])
  const set = patch => onChange({ ...page, edits: { ...e, ...patch } })
  const rotate = d => set({ rotate: (e.rotate + d + 360) % 360, crop: null, masks: [] })
  const onRect = r => { if (tool === 'crop') { set({ crop: r }); setTool(null) } else if (tool === 'mask') set({ masks: [...e.masks, r] }) }
  const Tool = ({ id, icon: Icon, label }) => <Button type="button" variant={tool === id ? 'default' : 'outline'} className="h-12" onClick={() => setTool(tool === id ? null : id)}><Icon className="h-4 w-4" />{label}</Button>
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-12" onClick={() => rotate(-90)} aria-label="向左旋轉"><RotateCcw className="h-4 w-4" /></Button>
        <Button type="button" variant="outline" className="h-12" onClick={() => rotate(90)} aria-label="向右旋轉"><RotateCw className="h-4 w-4" /></Button>
        <Tool id="crop" icon={Crop} label="裁切" />
        <Tool id="mask" icon={EyeOff} label="遮蔽個資" />
        <Button type="button" variant="outline" className="h-12" disabled={!e.masks.length} onClick={() => set({ masks: e.masks.slice(0, -1) })}><Undo2 className="h-4 w-4" />復原遮蔽</Button>
        {e.crop && <Button type="button" variant="outline" className="h-12" onClick={() => set({ crop: null })}>取消裁切</Button>}
        <Button type="button" variant="outline" className="h-12" onClick={() => setZoom(true)} aria-label="放大預覽"><Maximize2 className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" className="h-12 text-destructive" onClick={onRemove}><Trash2 className="h-4 w-4" />刪除此頁</Button>
      </div>
      {tool && <p className="rounded-xl bg-secondary/40 px-3 py-2 text-sm">{tool === 'crop' ? '在圖片上拖曳出要保留的範圍。' : '拖曳框住孩子姓名、學校、班級、座號等個資，會塗黑後才上傳。'}</p>}
      <div className="mx-auto max-w-xl overflow-hidden rounded-2xl border bg-muted">
        {preview ? (
          <RectDrawer active={!!tool} onRect={onRect} className={tool === 'mask' ? 'bg-black/70' : 'border-2 border-dashed border-primary bg-primary/10'}>
            <img src={preview} alt="考卷預覽" className="block w-full" draggable={false} />
            {e.masks.map((m, i) => <div key={i} className="pointer-events-none absolute bg-black" style={{ left: pct(m.x), top: pct(m.y), width: pct(m.w), height: pct(m.h) }} />)}
            {e.crop && <div className={cn('pointer-events-none absolute border-2 border-primary')} style={{ left: pct(e.crop.x), top: pct(e.crop.y), width: pct(e.crop.w), height: pct(e.crop.h), boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)' }} />}
          </RectDrawer>
        ) : <div className="h-64" />}
      </div>
      <Dialog open={zoom} onOpenChange={setZoom}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-auto"><DialogHeader><DialogTitle>放大預覽</DialogTitle></DialogHeader>{preview && <img src={preview} alt="" className="w-full" />}</DialogContent>
      </Dialog>
    </div>
  )
}
