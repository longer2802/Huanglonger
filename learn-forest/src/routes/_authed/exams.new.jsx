import { useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Camera, ImagePlus, Loader2, ShieldCheck, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { db, core } from '@/api/db'
import { useChild } from '@/lib/child-context'
import { taipeiDay } from '@/lib/dates'
import { renderEdited, sha256 } from '@/lib/image'
import ExamMetaForm from '@/components/exams/ExamMetaForm'
import PageEditor from '@/components/exams/PageEditor'
import PageHeader from '@/components/lf/PageHeader'
import ParentOnly from '@/components/lf/ParentOnly'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_authed/exams/new')({ head: () => ({ meta: [{ title: '拍攝考卷｜訂正小森林' }] }), component: Page })

let seq = 0
function Page() {
  const { child } = useChild()
  const nav = useNavigate()
  const cam = useRef(null), album = useRef(null)
  const [pages, setPages] = useState([])
  const [sel, setSel] = useState(0)
  const [meta, setMeta] = useState({ child_id: child.id, grade: child.grade, subject: '數學', exam_type: '期末考', title: '', exam_date: taipeiDay() })
  const [masked, setMasked] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState('')
  const [dupes, setDupes] = useState(null)

  const addFiles = list => {
    const files = [...(list ?? [])]
    if (files.some(f => f.type === 'application/pdf')) toast.error('目前版本不支援 PDF。請把每一頁截圖或拍照後再上傳。')
    const imgs = files.filter(f => f.type.startsWith('image/'))
    if (!imgs.length) return
    setPages(p => { const next = [...p, ...imgs.map(f => ({ id: ++seq, src: URL.createObjectURL(f), edits: { rotate: 0, crop: null, masks: [] } }))]; setSel(p.length); return next })
  }

  const prepare = async () => {
    const out = []
    for (const p of pages) {
      const r = await renderEdited(p.src, p.edits)
      out.push({ ...r, hash: await sha256(r.blob), masked: p.edits.masks.length > 0 })
    }
    return out
  }

  const submit = async (force = false, prepared = null) => {
    if (!pages.length) return toast.error('請先拍攝或選擇考卷照片')
    if (!meta.title.trim()) return toast.error('請輸入考試名稱')
    if (!masked) return toast.error('請先確認已遮蔽孩子的個資')
    setBusy('正在處理圖片…')
    try {
      const ready = prepared ?? await prepare()
      if (!force) {
        const found = []
        for (const r of ready) { const hit = await db.ExamPages.filter({ image_hash: r.hash }, 'created_date', 1); if (hit[0]) found.push(hit[0]) }
        if (found.length) { setDupes({ found, ready }); setBusy(''); return }
      }
      setBusy('正在建立考卷…')
      const exam = await db.Exams.create({ ...meta, title: meta.title.trim(), recognition_status: consent ? 'uploaded' : 'manual', total_questions: 0, wrong_count: 0, pending_count: 0, corrected_count: 0, progress: 0 })
      for (const [i, r] of ready.entries()) {
        setBusy(`正在上傳第 ${i + 1}／${ready.length} 頁…`)
        const file = new File([r.blob], `page-${i + 1}.jpg`, { type: 'image/jpeg' })
        const { file_uri } = await core.UploadPrivateFile({ file })
        await db.ExamPages.create({ exam_id: exam.id, child_id: meta.child_id, page_number: i + 1, file_uri, width: r.width, height: r.height, image_hash: r.hash, privacy_masked: true, ai_consent: consent, ai_status: 'none' })
      }
      nav({ to: '/exams/$examId', params: { examId: exam.id }, search: consent ? { recognize: 1 } : {} })
    } catch (e) { toast.error(e.message ?? '上傳失敗'); setBusy('') }
  }

  return (
    <ParentOnly>
      <PageHeader title="拍攝考卷" subtitle="支援一份考卷多張照片。圖片在你的裝置上處理，遮蔽後才上傳。" />
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
      <input ref={album} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Button className="h-16 text-base" onClick={() => cam.current.click()}><Camera className="h-6 w-6" />手機直接拍照</Button>
        <Button variant="outline" className="h-16 text-base" onClick={() => album.current.click()}><ImagePlus className="h-6 w-6" />相簿或電腦選擇圖片</Button>
      </div>

      {pages.length > 0 && (
        <div className="mt-5 space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {pages.map((p, i) => <button key={p.id} onClick={() => setSel(i)} className={cn('h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2', i === sel ? 'border-primary' : 'border-transparent')}><img src={p.src} alt={`第 ${i + 1} 頁`} className="h-full w-full object-cover" /></button>)}
            <button onClick={() => cam.current.click()} className="grid h-20 w-16 shrink-0 place-items-center rounded-xl border-2 border-dashed text-xs text-muted-foreground">再拍<br />一張</button>
          </div>
          {pages[sel] && <div className="lf-card p-4"><p className="mb-2 text-sm font-medium">第 {sel + 1} 頁</p>
            <PageEditor page={pages[sel]} onChange={np => setPages(ps => ps.map(x => (x.id === np.id ? np : x)))} onRemove={() => { setPages(ps => ps.filter((_, i) => i !== sel)); setSel(0) }} />
            <Button variant="link" className="mt-1 px-0" onClick={() => { const i = sel; const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'environment'; inp.onchange = ev => { const f = ev.target.files?.[0]; if (f) setPages(ps => ps.map((x, j) => (j === i ? { ...x, src: URL.createObjectURL(f), edits: { rotate: 0, crop: null, masks: [] } } : x))) }; inp.click() }}>重新拍攝這一頁</Button>
          </div>}
        </div>
      )}

      <section className="lf-card mt-5 space-y-4 p-5">
        <h2 className="font-heading text-lg font-bold">考卷資料</h2>
        <ExamMetaForm meta={meta} setMeta={setMeta} />
        <div className="space-y-3 rounded-2xl bg-muted/60 p-4">
          <p className="flex items-center gap-2 font-medium"><ShieldCheck className="h-5 w-5 text-primary" />兒童資料保護</p>
          <label className="flex items-start gap-3 text-sm"><Checkbox className="mt-0.5 h-5 w-5" checked={masked} onCheckedChange={v => setMasked(!!v)} />我已用「遮蔽個資」塗黑孩子的姓名、學校、班級、座號（若卷面沒有則免）。</label>
          <label className="flex items-start gap-3 text-sm"><Checkbox className="mt-0.5 h-5 w-5" checked={consent} onCheckedChange={v => setConsent(!!v)} />同意把遮蔽後的圖片送交 Base44 內建 AI 辨識錯題（每頁算 1 次 AI 使用）。不勾選也可以，之後用手動框選錯題。</label>
          <p className="text-xs text-muted-foreground">圖片以私有檔案儲存，只能透過短期簽章網址檢視。</p>
        </div>
        <Button className="h-14 w-full text-base" disabled={!!busy} onClick={() => submit(false)}>{busy ? <><Loader2 className="h-5 w-5 animate-spin" />{busy}</> : <><Upload className="h-5 w-5" />{consent ? '上傳並開始 AI 辨識' : '上傳（手動框選錯題）'}</>}</Button>
      </section>

      {dupes && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
          <div className="lf-card max-w-sm p-5">
            <p className="font-heading text-lg font-bold">這些照片之前上傳過</p>
            <p className="mt-1 text-sm text-muted-foreground">有 {dupes.found.length} 張圖片和已上傳的考卷完全相同。重複上傳會再次使用 AI 次數。</p>
            <div className="mt-4 flex gap-2">
              <Button variant="outline" className="h-12 flex-1" onClick={() => { const id = dupes.found[0].exam_id; setDupes(null); nav({ to: '/exams/$examId', params: { examId: id } }) }}>查看原考卷</Button>
              <Button className="h-12 flex-1" onClick={() => { const r = dupes.ready; setDupes(null); submit(true, r) }}>仍要上傳</Button>
            </div>
          </div>
        </div>
      )}
    </ParentOnly>
  )
}
