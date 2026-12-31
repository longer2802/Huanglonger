import { useState } from 'react'
import { ImagePlus, Store } from 'lucide-react'
import { useApp } from '../app/store'
import { shrinkImage } from '../lib/image'
import { Mark } from './ui'
import { toast } from './toastBus'

/** 初始登錄：店家第一次使用時填店名、標語、上傳 Logo（之後可在「營業設定 → 店家資訊」修改） */
export function StoreSetup() {
  const { be, svc, settings } = useApp()
  const [name, setName] = useState(settings.storeName === '我的店' ? '' : settings.storeName)
  const [slogan, setSlogan] = useState(settings.slogan)
  const [logo, setLogo] = useState<string | null>(settings.logoDataUrl ?? null)
  const [busy, setBusy] = useState(false)
  const save = async (skip = false) => {
    if (!skip && !name.trim()) { toast.err('請輸入店名'); return }
    setBusy(true)
    try {
      await be.db.set(svc.paths.settings, { ...settings, ...(skip ? {} : { storeName: name.trim().slice(0, 30), slogan: slogan.trim().slice(0, 40), logoDataUrl: logo }), setupDone: true })
      toast.ok(skip ? '之後可以到「營業設定」填寫店家資訊' : '店家資訊已儲存，看板會自動套用')
    } catch { toast.err('儲存失敗（需要管理者權限）') } finally { setBusy(false) }
  }
  return (
    <section className="card mb-5 space-y-3 border-forest/30 p-4" data-testid="store-setup" aria-labelledby="setup-title">
      <h2 id="setup-title" className="flex items-center gap-2 text-lg font-black text-forest"><Store size={22} aria-hidden />歡迎使用移動叫號機</h2>
      <p className="text-[15px] text-ink/75">先登錄你的店家資訊，看板、顧客查詢頁和叫號手機都會顯示。</p>
      <label className="block"><span className="label">店名</span>
        <input className="field mt-1" value={name} maxLength={30} placeholder="例如：森林早午餐" onChange={(e) => setName(e.target.value)} aria-label="店名" /></label>
      <label className="block"><span className="label">店家標語（slogan）</span>
        <input className="field mt-1" value={slogan} maxLength={40} placeholder="例如：每天的第一口幸福" onChange={(e) => setSlogan(e.target.value)} aria-label="店家標語" /></label>
      <div>
        <span className="label">店家 Logo（可之後再上傳）</span>
        <div className="mt-1 flex items-center gap-3">
          <Mark size={56} src={logo} alt="店家 Logo" />
          <label className="btn btn-ghost cursor-pointer"><ImagePlus size={18} aria-hidden />{logo ? '更換' : '上傳'}
            <input type="file" accept="image/*" className="hidden" data-testid="setup-logo" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setLogo(await shrinkImage(f, 256, 'image/png')) }} /></label>
          {logo && <button className="btn btn-ghost" onClick={() => setLogo(null)}>移除</button>}
        </div>
      </div>
      <div className="flex gap-2 pt-1">
        <button className="btn btn-ghost flex-1" disabled={busy} onClick={() => void save(true)}>稍後再說</button>
        <button className="btn btn-primary flex-[2]" disabled={busy} onClick={() => void save()}>儲存店家資訊</button>
      </div>
    </section>
  )
}
