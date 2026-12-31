import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Check, CloudUpload, Download, Mic, Play, Plus, Save, Square, Trash2, Upload, Volume2 } from 'lucide-react'
import { useApp } from '../app/store'
import { usePacks } from '../app/hooks'
import { Gate } from '../components/Gate'
import { Banner, Confirm, Section } from '../components/ui'
import { toast } from '../components/toastBus'
import { announce, playRecorded } from '../audio/announce'
import { clearClipCache, decodeClip, playSequence, unlockAudio } from '../audio/engine'
import { decodeWav, durationSec, encodeWav, normalize } from '../audio/pcm'
import { deletePack, exportPack, importPack, newPack, plan, PRESET_PACK_NAMES, progress, savePack, type VoicePack } from '../audio/packs'
import { uploadPack } from '../audio/cloudPacks'
import { Recorder, recordSupport, toWav } from '../audio/recorder'
import { BatchRecord } from './BatchRecord'
import { onVoicesChanged, speechSupported, voices } from '../audio/speech'
import { CLIP_KEYS, CLIP_LABEL, pad3, showNo, speechText, toChinese } from '../lib/numerals'
import type { VoiceSettings } from '../lib/types'

export function VoicePage() {
  return <Gate allow={['admin']} kind="admin"><Voice /></Gate>
}

function Voice() {
  const { be, svc, settings } = useApp()
  const [v, setV] = useState<VoiceSettings>(settings.voice)
  const [dirty, setDirty] = useState(false)
  useEffect(() => { if (!dirty) setV(settings.voice) }, [settings.voice, dirty])
  const put = <K extends keyof VoiceSettings>(k: K, x: VoiceSettings[K]) => { setV((o) => ({ ...o, [k]: x })); setDirty(true) }
  const [vs, setVs] = useState(voices())
  useEffect(() => onVoicesChanged(() => setVs(voices())), [])
  const { local, cloud, all, reload } = usePacks()
  const [editing, setEditing] = useState<string | null>(null)
  const [testNo, setTestNo] = useState('58')
  const save = async () => {
    try { await be.db.set(`${svc.paths.settings}/voice`, v); setDirty(false); toast.ok('語音設定已儲存，看板會自動套用') } catch { toast.err('儲存失敗') }
  }
  const test = async () => {
    await unlockAudio()
    const n = Math.min(999, Math.max(1, Number(testNo) || 58))
    const r = await announce(n, { ...v, repeat: 1 }, all).catch((e) => ({ ok: false, reason: String((e as Error)?.message ?? e), usedFallback: false }))
    if (!r.ok) toast.err(r.reason === 'speech-blocked' ? '系統語音被瀏覽器擋住：請再按一次試聽；iPhone 請關閉靜音模式並調高音量' : `試聽失敗：${r.reason}`)
    else if (r.usedFallback) toast.info('錄音不完整，已改用系統語音')
  }
  const pack = local.find((p) => p.id === editing) ?? null
  /** 點一下語音包就選用：改成真人錄音並立即儲存；看板要用，沒上傳過的會自動上傳 */
  const choose = async (id: string) => {
    const next = { ...v, mode: 'recorded' as const, packId: id }
    setV(next)
    try {
      await be.db.set(`${svc.paths.settings}/voice`, next); setDirty(false)
      const p = local.find((x) => x.id === id)
      if (p && be.mode === 'firebase' && !cloud.some((c) => c.id === id)) {
        toast.info(`正在上傳「${p.name}」到雲端，讓看板也能播放…`)
        await uploadPack(be.db, svc.paths.pack(p.id), p); reload()
      }
      toast.ok(id === 'random' ? '已改為每次隨機挑語音包' : id ? `已選用「${all.find((x) => x.id === id)?.name ?? ''}」，看板會自動套用` : '已取消選用')
    } catch { toast.err('選用失敗，請再試一次') }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-3 px-4 pb-28 pt-5">
      <div className="flex items-center gap-2"><Link to="/" className="btn btn-ghost !min-h-10 !px-2.5" aria-label="首頁"><ArrowLeft size={20} /></Link><h1 className="text-xl font-black text-forest">語音設定與真人錄音</h1></div>

      <Section title="播報方式">
        <div className="grid grid-cols-2 gap-2">
          {(['tts', 'recorded'] as const).map((m) => (
            <button key={m} className={`btn h-14 ${v.mode === m ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={v.mode === m} onClick={() => put('mode', m)}>{m === 'tts' ? '系統自動語音' : '真人錄音'}</button>
          ))}
        </div>
        {v.mode === 'recorded' && (
          <div className="mt-3 rounded-xl bg-mist/60 p-3 text-sm" data-testid="active-pack">
            <div className="font-bold">使用的語音包：{v.packId === 'random' ? '每次隨機' : all.find((p) => p.id === v.packId)?.name ?? '尚未選擇'}</div>
            <div className="mt-0.5 text-xs text-ink/60">在下方「語音包」直接點一下就能選用。</div>
            <label className="mt-2 flex items-center gap-2 text-sm font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={v.packId === 'random'} onChange={(e) => choose(e.target.checked ? 'random' : '')} />每次隨機挑一個語音包</label>
          </div>
        )}
        {v.mode === 'recorded' && <p className="mt-2 text-xs text-ink/60">錄音缺片段時，會自動改用系統語音播報，看板會提示。</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className="label">系統語音（優先 zh-TW）</span>
            <select className="field mt-1" value={v.voiceURI} onChange={(e) => put('voiceURI', e.target.value)}>
              <option value="">自動選擇</option>
              {vs.map((x) => <option key={x.voiceURI} value={x.voiceURI}>{x.name}（{x.lang}）</option>)}
            </select>
            {!speechSupported() ? <span className="text-xs font-bold text-danger">這個瀏覽器不支援系統語音</span> : vs.length === 0 && <span className="text-xs text-ink/60">這台裝置沒有中文語音；看板端可能不同，請在看板上試聽。</span>}
          </label>
          <Range label="語速" min={0.5} max={1.5} step={0.05} value={v.rate} onChange={(x) => put('rate', x)} />
          <Range label="音高" min={0.5} max={1.5} step={0.05} value={v.pitch} onChange={(x) => put('pitch', x)} />
          <Range label="音量" min={0.1} max={1} step={0.05} value={v.volume} onChange={(x) => put('volume', x)} />
          <Range label="重複播報次數" min={1} max={4} step={1} value={v.repeat} onChange={(x) => put('repeat', x)} fmt={(x) => `${x} 次`} />
          <Range label="播報間隔" min={0} max={3000} step={100} value={v.intervalMs} onChange={(x) => put('intervalMs', x)} fmt={(x) => `${(x / 1000).toFixed(1)} 秒`} />
          <label className="flex items-center gap-2 font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={v.chime} onChange={(e) => put('chime', e.target.checked)} />播放「叮咚」提示音</label>
          <label className="block sm:col-span-2"><span className="label">播報文案（{'{number}'} 會換成中文號碼）</span>
            <input className="field mt-1" value={v.template} maxLength={80} onChange={(e) => put('template', e.target.value)} />
            <span className="mt-1 block text-sm text-ink/70">預覽：{speechText(v.template, 58)}</span></label>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="block"><span className="label">試聽號碼</span><input inputMode="numeric" className="field num mt-1 !w-24" value={testNo} onChange={(e) => setTestNo(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
          <button className="btn btn-yolk" onClick={test}><Volume2 size={18} aria-hidden />試聽 {showNo(Math.max(1, Number(testNo) || 58))}（{toChinese(Math.min(999, Math.max(1, Number(testNo) || 58)))}號）</button>
        </div>
      </Section>

      <Section title="語音包（真人錄音）" right={<NewPack onDone={(id) => { reload(); setEditing(id) }} />}>
        <Banner tone="info">錄音存在<b>這台裝置</b>。要讓電視播放：①用「匯出語音包」存檔，到電視上「匯入」；或②按「上傳到雲端」，看板會自動下載（存在資料庫免費額度內，不需要付費的 Cloud Storage）。</Banner>
        <ImportPack onDone={reload} />
        <ul className="mt-3 space-y-2">
          {local.map((p) => <PackRow key={p.id} p={p} open={editing === p.id} onOpen={() => setEditing(editing === p.id ? null : p.id)} onChanged={reload} cloud={cloud.some((c) => c.id === p.id)} active={v.mode === 'recorded' && v.packId === p.id} onSelect={() => void choose(p.id)} />)}
          {cloud.filter((c) => !local.some((l) => l.id === c.id)).map((p) => (
            <li key={p.id} className={`card overflow-hidden ${v.mode === 'recorded' && v.packId === p.id ? 'ring-2 ring-forest' : ''}`}>
              <PackHead p={p} cloud active={v.mode === 'recorded' && v.packId === p.id} onSelect={() => void choose(p.id)} />
              <div className="border-t border-line p-2"><button className="btn btn-ghost w-full !min-h-10 text-sm" onClick={async () => { await savePack(p); reload(); toast.ok('已下載到這台裝置') }}><Download size={16} aria-hidden />下載到這台（才能錄音、修改）</button></div>
            </li>
          ))}
          {!local.length && !cloud.length && <li className="text-sm text-ink/50">還沒有語音包，按右上角「新增」開始錄音。</li>}
        </ul>
        {pack && <Studio p={pack} onChanged={reload} />}
      </Section>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 p-3 backdrop-blur">
          <div className="mx-auto flex max-w-3xl gap-2">
            <button className="btn btn-ghost flex-1" onClick={() => { setV(settings.voice); setDirty(false) }}>放棄</button>
            <button className="btn btn-primary flex-[2]" onClick={save}><Save size={18} aria-hidden />儲存語音設定</button>
          </div>
        </div>
      )}
    </main>
  )
}

function Range({ label, min, max, step, value, onChange, fmt }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="block"><span className="label">{label}：{fmt ? fmt(value) : value.toFixed(2)}</span>
      <input type="range" className="mt-1 w-full accent-forest" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>
  )
}

function NewPack({ onDone }: { onDone: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(PRESET_PACK_NAMES[0])
  if (!open) return <button className="btn btn-ghost !min-h-10" onClick={() => setOpen(true)}><Plus size={18} aria-hidden />新增</button>
  return (
    <div className="flex items-center gap-1">
      <input className="field !min-h-10 !w-36" list="pack-names" value={name} onChange={(e) => setName(e.target.value)} aria-label="語音包名稱" />
      <datalist id="pack-names">{PRESET_PACK_NAMES.map((x) => <option key={x} value={x} />)}</datalist>
      <button className="btn btn-primary !min-h-10" onClick={async () => { const p = newPack(name.trim().slice(0, 30) || '新的語音包'); await savePack(p); setOpen(false); onDone(p.id) }}>建立</button>
    </div>
  )
}

function ImportPack({ onDone }: { onDone: () => void }) {
  return (
    <label className="btn btn-ghost mt-2 cursor-pointer"><Upload size={18} aria-hidden />匯入語音包
      <input type="file" accept=".json,application/json" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]
        if (!f) return
        try { const p = importPack(JSON.parse(await f.text())); await savePack(p); clearClipCache(); onDone(); toast.ok(`已匯入「${p.name}」`) } catch (err) { toast.err((err as Error).message) }
        e.target.value = ''
      }} /></label>
  )
}

function PackHead({ p, cloud, active, onSelect }: { p: VoicePack; cloud: boolean; active: boolean; onSelect: () => void }) {
  const pr = progress(p)
  const full = Object.keys(p.clips).filter((k) => k.startsWith('n')).length
  return (
    <button className="flex w-full items-center gap-3 p-3 text-left" onClick={onSelect} aria-pressed={active} data-testid={`pack-${p.name}`}>
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${active ? 'border-forest bg-forest text-white' : 'border-line bg-white'}`} aria-hidden>{active && <Check size={16} />}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-lg font-black">{p.name}</span>
          {active && <span className="chip bg-forest text-white">使用中</span>}
          {cloud && <span className="chip bg-mist text-forest">已上傳雲端</span>}
        </span>
        <span className="mt-0.5 block text-xs text-ink/60">完整號碼 {full} 個・基本片段 {pr.done}/{pr.total}</span>
        <span className="mt-1 block h-1.5 w-full rounded bg-mist"><span className="block h-1.5 rounded bg-leaf" style={{ width: `${Math.min(100, (full / 100) * 100)}%` }} /></span>
      </span>
    </button>
  )
}

function PackRow({ p, open, onOpen, onChanged, cloud, active, onSelect }: { p: VoicePack; open: boolean; onOpen: () => void; onChanged: () => void; cloud: boolean; active: boolean; onSelect: () => void }) {
  const { be, svc } = useApp()
  const [del, setDel] = useState(false)
  const exp = () => {
    const blob = new Blob([JSON.stringify(exportPack(p))], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `艾格熊語音包-${p.name}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const act = 'btn btn-ghost !min-h-11 flex-col !gap-0.5 !px-1 text-xs'
  return (
    <li className={`card overflow-hidden ${active ? 'ring-2 ring-forest' : ''}`}>
      <PackHead p={p} cloud={cloud} active={active} onSelect={onSelect} />
      <div className={`grid gap-1.5 border-t border-line p-2 ${be.mode === 'firebase' ? 'grid-cols-4' : 'grid-cols-3'}`}>
        <button className={act} onClick={onOpen} aria-expanded={open}><Mic size={18} aria-hidden />{open ? '收合' : '錄音'}</button>
        <button className={act} onClick={exp}><Download size={18} aria-hidden />匯出</button>
        {be.mode === 'firebase' && <button className={act} onClick={() => void uploadPack(be.db, svc.paths.pack(p.id), p).then(() => { onChanged(); toast.ok('已上傳，看板會自動下載') }, () => toast.err('上傳失敗'))}><CloudUpload size={18} aria-hidden />{cloud ? '重新上傳' : '上傳雲端'}</button>}
        <button className={`${act} !text-danger`} onClick={() => setDel(true)} aria-label={`刪除 ${p.name}`}><Trash2 size={18} aria-hidden />刪除</button>
      </div>
      <Confirm open={del} title={`刪除「${p.name}」？`} body={cloud ? '這台裝置上的錄音會刪除，雲端的也會一併刪除。' : '這台裝置上的錄音會刪除。若沒有匯出，無法復原。'} okLabel="刪除" danger onClose={() => setDel(false)}
        onOk={async () => { await deletePack(p.id); if (cloud) await be.db.remove(svc.paths.pack(p.id)).catch(() => {}); onChanged() }} />
    </li>
  )
}

function Studio({ p, onChanged }: { p: VoicePack; onChanged: () => void }) {
  const sup = recordSupport()
  const [rec, setRec] = useState<{ key: string; r: Recorder } | null>(null)
  const [gain, setGain] = useState(1)
  const [trim, setTrim] = useState(true)
  const [fullNo, setFullNo] = useState('')
  const [testNo, setTestNo] = useState('105')
  const fullKeys = useMemo(() => Object.keys(p.clips).filter((k) => k.startsWith('n')).sort(), [p])

  const store = async (key: string, wav: ArrayBuffer) => {
    await savePack({ ...p, clips: { ...p.clips, [key]: wav } })
    clearClipCache(); onChanged()
    await play(key, wav)
  }
  const play = async (key: string, wav = p.clips[key]) => {
    if (!wav) return
    await unlockAudio()
    try { await playSequence([await decodeClip(`tmp:${key}:${wav.byteLength}`, wav)]) } catch { toast.err('無法播放') }
  }
  const start = async (key: string) => {
    if (rec) return
    await unlockAudio()
    const r = new Recorder()
    try { await r.start(); setRec({ key, r }) } catch (e) { toast.err(`無法錄音：${(e as Error).message}`) }
  }
  const stop = async () => {
    if (!rec) return
    const { key, r } = rec
    setRec(null)
    try { await store(key, await toWav(await r.stop(), { gain, trim })) } catch (e) { toast.err((e as Error).message) }
  }
  const upload = async (key: string, f: File | undefined) => {
    if (!f) return
    try { await store(key, await toWav(f, { gain, trim })) } catch { toast.err('無法讀取這個音檔') }
  }
  const adjust = async (key: string) => {
    const w = decodeWav(p.clips[key])
    await store(key, encodeWav(normalize(w.data, 0.89, gain), w.rate))
  }
  const remove = async (key: string) => {
    const c = { ...p.clips }
    delete c[key]
    await savePack({ ...p, clips: c }); clearClipCache(); onChanged()
  }
  const testAll = async () => {
    await unlockAudio()
    const n = Math.min(999, Math.max(1, Number(testNo) || 1))
    const pl = plan(p, n)
    if (pl.missing.length) { toast.err(`還缺：${pl.missing.map((k) => CLIP_LABEL[k as keyof typeof CLIP_LABEL] ?? k).join('、')}`); return }
    try { await playRecorded(p, n) } catch { toast.err('播放失敗') }
  }

  const row = (key: string, label: string) => {
    const has = !!p.clips[key]
    const on = rec?.key === key
    return (
      <li key={key} className={`flex flex-wrap items-center gap-2 rounded-xl border p-2 ${has ? 'border-leaf/40 bg-mist/50' : 'border-line bg-white'}`} data-testid={`clip-${key}`}>
        <span className="flex min-w-0 basis-full items-baseline gap-2 sm:basis-auto sm:flex-1"><span className="shrink-0 whitespace-nowrap font-black">{label}</span>
        <span className="min-w-0 truncate text-xs text-ink/60">{has ? `${durationSec(p.clips[key]).toFixed(2)} 秒` : '尚未錄製'}</span></span>
        <span className="flex w-full items-center gap-1.5 sm:w-auto">
        {on
          ? <button className="btn bg-danger !min-h-11 min-w-0 flex-1 !px-2 whitespace-nowrap text-white sm:flex-none" onClick={stop}><Square size={16} aria-hidden />停止錄音</button>
          : <button className="btn btn-ghost !min-h-11 min-w-0 flex-1 !px-2 whitespace-nowrap sm:flex-none" disabled={!!rec || !sup.ok} onClick={() => start(key)}><Mic size={16} aria-hidden />{has ? '重新錄音' : '開始錄音'}</button>}
        <button className="btn btn-ghost !min-h-11 !px-2" disabled={!has} onClick={() => play(key)} aria-label={`播放 ${label}`}><Play size={16} /></button>
        <label className="btn btn-ghost !min-h-11 cursor-pointer !px-2.5" aria-label={`上傳 ${label}`}><Upload size={16} aria-hidden /><input type="file" accept="audio/*" className="hidden" onChange={(e) => void upload(key, e.target.files?.[0])} /></label>
        <button className="btn btn-ghost !min-h-11 !px-2" disabled={!has} onClick={() => adjust(key)} title="套用目前音量" aria-label={`調整 ${label} 音量`}><Volume2 size={16} /></button>
        <button className="btn btn-ghost !min-h-11 !px-2" disabled={!has} onClick={() => remove(key)} aria-label={`刪除 ${label}`}><Trash2 size={16} /></button>
        </span>
      </li>
    )
  }

  return (
    <div className="mt-4 rounded-2xl border-2 border-forest/20 p-3">
      <h3 className="font-black text-forest">錄音中心：{p.name}</h3>
      {!sup.ok && <div className="mt-2"><Banner tone="danger">{sup.reason}。仍可用「上傳」按鈕匯入音檔。</Banner></div>}
      <p className="mt-1 text-xs text-ink/60">格式：{sup.mime || '瀏覽器預設'} → 自動轉成 WAV（所有裝置都能播）。建議在安靜的地方、手機離嘴巴約 20 公分，每個字講完就停。</p>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm font-bold">音量 {gain.toFixed(1)}x<input type="range" min={0.4} max={1.6} step={0.1} value={gain} onChange={(e) => setGain(Number(e.target.value))} className="accent-forest" /></label>
        <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={trim} onChange={(e) => setTrim(e.target.checked)} />自動裁切頭尾靜音</label>
      </div>
      <ul className="mt-2 space-y-1.5">{CLIP_KEYS.map((k) => row(k, CLIP_LABEL[k]))}</ul>

      <BatchRecord p={p} gain={gain} onChanged={onChanged} />

      <div className="mt-4 border-t border-line pt-3">
        <h4 className="font-black">完整號碼錄音（選用，優先於組合）</h4>
        <div className="mt-2 flex items-end gap-2">
          <label className="block"><span className="label">號碼</span><input inputMode="numeric" className="field num mt-1 !w-24" value={fullNo} onChange={(e) => setFullNo(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
          <span className="pb-3 text-sm text-ink/60">{Number(fullNo) ? `念「${toChinese(Number(fullNo))}號」` : ''}</span>
        </div>
        <ul className="mt-2 space-y-1.5">
          {Number(fullNo) >= 1 && !p.clips[`n${pad3(Number(fullNo))}`] && row(`n${pad3(Number(fullNo))}`, showNo(Number(fullNo)))}
          {fullKeys.map((k) => row(k, showNo(Number(k.slice(1)))))}
        </ul>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <label className="block"><span className="label">整組試播號碼</span><input inputMode="numeric" className="field num mt-1 !w-24" value={testNo} onChange={(e) => setTestNo(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
        <button className="btn btn-yolk" onClick={testAll}><Play size={18} aria-hidden />試播（{plan(p, Math.min(999, Math.max(1, Number(testNo) || 1))).keys.map((k) => CLIP_LABEL[k as keyof typeof CLIP_LABEL] ?? showNo(Number(k.slice(1)))).join('＋')}）</button>
      </div>
    </div>
  )
}
