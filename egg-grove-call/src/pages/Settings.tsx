import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DISPLAY_TEXT_DEFAULT, normalizeDisplayText, pick, themeVars, type DisplayText } from '../lib/screenText'
import { LinesField, ThemePicker } from '../components/ScreenTextFields'
import { ImagePlus, Monitor, RotateCcw, Save, Star, Trash2, UserCheck } from 'lucide-react'
import { useApp, useNow, useValue } from '../app/store'
import { Gate } from '../components/Gate'
import { Banner, Confirm, Section, HomeButton } from '../components/ui'
import { toast } from '../components/toastBus'
import { leaseAlive } from '../lib/queue'
import { shrinkImage } from '../lib/image'
import { showNo } from '../lib/numerals'
import { WEEKDAY_LABEL } from '../lib/time'
import type { AdSlide, DisplayDevice, Member, PairingRequest, PrimaryLease, Role, StoreSettings } from '../lib/types'

export function SettingsPage() {
  return <Gate allow={['admin']} kind="admin"><Settings /></Gate>
}

function Settings() {
  const { be, svc, settings } = useApp()
  const [d, setD] = useState<StoreSettings>(settings)
  const [dirty, setDirty] = useState(false)
  useEffect(() => { if (!dirty) setD(settings) }, [settings, dirty])
  const put = <K extends keyof StoreSettings>(k: K, v: StoreSettings[K]) => { setD((x) => ({ ...x, [k]: v })); setDirty(true) }
  const save = async () => {
    try { await be.db.set(svc.paths.settings, d); setDirty(false); toast.ok('設定已儲存') } catch { toast.err('儲存失敗（需要管理者權限）') }
  }
  const [confirm, setConfirm] = useState(false)
  return (
    <main className="mx-auto max-w-3xl space-y-3 px-4 pb-28 pt-5">
      <div className="flex items-center gap-2"><HomeButton /><h1 className="text-xl font-black text-forest">系統設定</h1></div>

      <Pairing />
      <Devices />
      <Members />

      <Section title="店家資訊">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="店名"><input className="field" value={d.storeName} maxLength={30} onChange={(e) => put('storeName', e.target.value)} /></Field>
          <Field label="英文名稱（可留空）"><input className="field" value={d.brand} maxLength={30} onChange={(e) => put('brand', e.target.value)} /></Field>
          <Field label="品牌標語" wide><input className="field" value={d.slogan} maxLength={40} onChange={(e) => put('slogan', e.target.value)} /></Field>
          <Field label="店家 Logo（建議正方形圖片）" wide>
            <div className="flex items-center gap-3">
              {d.logoDataUrl ? <img src={d.logoDataUrl} alt="Logo" className="h-14 w-14 rounded-xl object-contain" /> : <span className="text-sm text-ink/50">目前使用移動叫號機圖示</span>}
              <label className="btn btn-ghost cursor-pointer"><ImagePlus size={18} aria-hidden />上傳<input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) put('logoDataUrl', await shrinkImage(f, 256, 'image/png')) }} /></label>
              {d.logoDataUrl && <button className="btn btn-ghost" onClick={() => put('logoDataUrl', null)}>移除</button>}
            </div>
          </Field>
        </div>
      </Section>

      <DisplayTextSection value={d.displayText} onChange={(v) => put('displayText', v)} />

      <Section title="營業時間（台北時間）">
        <ul className="space-y-2">
          {d.hours.map((h, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <span className="w-14 font-bold">星期{WEEKDAY_LABEL[i]}</span>
              <label className="inline-flex items-center gap-1 text-sm"><input type="checkbox" className="h-5 w-5 accent-forest" checked={h.closed} onChange={(e) => put('hours', d.hours.map((x, j) => (j === i ? { ...x, closed: e.target.checked } : x)))} />公休</label>
              <input type="time" className="field !w-32" disabled={h.closed} value={h.open} onChange={(e) => put('hours', d.hours.map((x, j) => (j === i ? { ...x, open: e.target.value } : x)))} aria-label={`星期${WEEKDAY_LABEL[i]}開始`} />
              <span>～</span>
              <input type="time" className="field !w-32" disabled={h.closed} value={h.close} onChange={(e) => put('hours', d.hours.map((x, j) => (j === i ? { ...x, close: e.target.value } : x)))} aria-label={`星期${WEEKDAY_LABEL[i]}結束`} />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="號碼規則">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="每日起始號碼"><input type="number" min={1} max={999} className="field num" value={d.startNumber} onChange={(e) => put('startNumber', Math.min(999, Math.max(1, Number(e.target.value) || 1)))} /></Field>
          <Field label="超過幾秒還沒播的叫號不再補播"><input type="number" min={30} max={1800} className="field num" value={d.staleSec} onChange={(e) => put('staleSec', Math.max(30, Number(e.target.value) || 180))} /></Field>
          <Field label="等待變黃色（分鐘）"><input type="number" min={1} className="field num" value={d.warnMin} onChange={(e) => put('warnMin', Math.max(1, Number(e.target.value) || 3))} /></Field>
          <Field label="等待變紅色（分鐘）"><input type="number" min={1} className="field num" value={d.alertMin} onChange={(e) => put('alertMin', Math.max(1, Number(e.target.value) || 5))} /></Field>
        </div>
        <label className="mt-3 flex items-start gap-2 text-[15px]"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-forest" checked={d.specificUpdatesCounter} onChange={(e) => put('specificUpdatesCounter', e.target.checked)} />
          <span>指定叫號時，連續計數器跟著往後推<br /><span className="text-sm text-ink/60">關閉（預設）：叫 053 後按「下一號」仍從原本順序繼續；開啟：下一號從 054 開始。</span></span></label>
      </Section>

      <Ads d={d} put={put} />

      <Section title="語音"><Link to="/voice" className="btn btn-ghost">前往語音設定與真人錄音</Link></Section>

      <Section title="重置">
        <p className="text-sm text-ink/70">開始新的一輪叫號（從 {showNo(d.startNumber)} 號）。今天與過去的紀錄全部保留。換日會自動重新計號，通常不需要手動重置。</p>
        <button className="btn btn-danger mt-2" onClick={() => setConfirm(true)}><RotateCcw size={18} aria-hidden />手動重置號碼</button>
      </Section>
      <Confirm open={confirm} title="手動重置號碼？" body="號碼會從起始號碼重新開始。" step2="確定要重置嗎？" okLabel="重置" danger onClose={() => setConfirm(false)}
        onOk={() => void svc.restart(settings.startNumber).then(() => toast.ok('已重置'), () => toast.err('重置失敗'))} />

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 p-3 backdrop-blur">
          <div className="mx-auto flex max-w-3xl gap-2">
            <button className="btn btn-ghost flex-1" onClick={() => { setD(settings); setDirty(false) }}>放棄變更</button>
            <button className="btn btn-primary flex-[2]" onClick={save}><Save size={18} aria-hidden />儲存設定</button>
          </div>
        </div>
      )}
    </main>
  )
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={`block ${wide ? 'sm:col-span-2' : ''}`}><span className="label">{label}</span><div className="mt-1">{children}</div></label>
}

function Pairing() {
  const { be, svc } = useApp()
  const [sp] = useSearchParams()
  const [code, setCode] = useState(sp.get('pair') ?? '')
  const [role, setRole] = useState<Role>('display')
  const reqs = useValue<Record<string, PairingRequest>>(svc.paths.pairings)
  const now = useNow()
  const live = Object.entries(reqs ?? {}).filter(([, r]) => r.expiresAt > now)
  const hit = reqs?.[code]
  const approve = async (c: string, r: PairingRequest, as: Role) => {
    if (r.expiresAt <= be.db.now()) { toast.err('配對碼已過期，請在裝置上重新產生'); return }
    try {
      await be.db.set(svc.paths.member(r.uid), { role: as, name: r.deviceName.slice(0, 40), addedAt: be.db.now() })
      await be.db.remove(svc.paths.pairing(c))
      toast.ok(`已核准「${r.deviceName}」為${as === 'display' ? '顯示看板' : as === 'staff' ? '店員' : '管理者'}`)
      setCode('')
    } catch { toast.err('核准失敗') }
  }
  return (
    <Section title="裝置配對" id="pairing">
      <p className="text-sm text-ink/70">在電視或店員手機打開看板／遙控器，選「這台裝置申請配對」，會出現 6 位數配對碼（10 分鐘內有效、只能用一次）。授權一定要在這裡由管理者核准。</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="block"><span className="label">配對碼</span><input inputMode="numeric" maxLength={6} className="field num mt-1 !w-40 text-2xl tracking-widest" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} aria-label="配對碼" /></label>
        <label className="block"><span className="label">角色</span>
          <select className="field mt-1 !w-36" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="display">顯示看板</option><option value="staff">店員</option><option value="admin">管理者</option>
          </select></label>
        <button className="btn btn-primary" disabled={!hit} onClick={() => hit && approve(code, hit, role)}><UserCheck size={18} aria-hidden />核准</button>
      </div>
      {code.length === 6 && !hit && <p className="mt-2 text-sm font-bold text-danger">找不到這組配對碼（可能已過期或輸入錯誤）</p>}
      {hit && <p className="mt-2 text-sm font-bold text-forest">裝置名稱：{hit.deviceName}（請確認是你眼前的裝置）</p>}
      {live.length > 0 && (
        <ul className="mt-3 divide-y divide-line text-sm">
          {live.map(([c, r]) => <li key={c} className="flex items-center gap-2 py-2"><span className="num font-bold">{c}</span><span className="flex-1">{r.deviceName}・剩 {Math.ceil((r.expiresAt - now) / 60000)} 分</span>
            <button className="btn btn-ghost !min-h-9 !px-3" onClick={() => setCode(c)}>選擇</button>
            <button className="btn btn-ghost !min-h-9 !px-3" onClick={() => void be.db.remove(svc.paths.pairing(c))} aria-label="拒絕">拒絕</button></li>)}
        </ul>
      )}
    </Section>
  )
}

function Members() {
  const { be, svc, owner, user } = useApp()
  const ms = useValue<Record<string, Member>>(svc.paths.members)
  const list = Object.entries(ms ?? {}).sort((a, b) => a[1].addedAt - b[1].addedAt)
  const label = { admin: '管理者', staff: '店員', display: '顯示看板' }
  return (
    <Section title={`成員與權限（${list.length}）`}>
      <ul className="divide-y divide-line">
        {list.map(([uid, m]) => (
          <li key={uid} className="flex flex-wrap items-center gap-2 py-2">
            <span className="min-w-0 flex-1 truncate font-bold">{m.name}{uid === owner ? '（店主）' : uid === user?.uid ? '（你）' : ''}</span>
            <select className="field !min-h-10 !w-32" value={m.role} disabled={uid === owner} onChange={(e) => void be.db.set(svc.paths.member(uid), { ...m, role: e.target.value }).then(() => toast.ok('已更新'), () => toast.err('更新失敗'))} aria-label={`${m.name} 的角色`}>
              {Object.entries(label).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {uid !== owner && <button className="btn btn-danger !min-h-10 !px-3" onClick={() => { if (confirm(`移除「${m.name}」？這台裝置將無法再操作。`)) void be.db.remove(svc.paths.member(uid)) }} aria-label={`移除 ${m.name}`}><Trash2 size={16} /></button>}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Devices() {
  const { be, svc } = useApp()
  const devs = useValue<Record<string, DisplayDevice>>(svc.paths.devices)
  const primary = useValue<PrimaryLease>(svc.paths.primary)
  const now = useNow(3000)
  const list = Object.entries(devs ?? {}).sort((a, b) => b[1].lastSeen - a[1].lastSeen)
  const alive = leaseAlive(primary, now)
  const setPrimary = async (id: string, d: DisplayDevice) => {
    try { await be.db.set(svc.paths.primary, { deviceId: id, uid: d.uid, heartbeatAt: be.db.now() }); toast.ok(`已指定「${d.name}」為主要播報裝置`) } catch { toast.err('指定失敗') }
  }
  const online = (d: DisplayDevice) => d.online && now - d.lastSeen < 40_000
  return (
    <Section title="顯示看板">
      {list.length === 0 ? <p className="text-sm text-ink/50">還沒有看板連線過。</p> : (
        <ul className="divide-y divide-line">
          {list.map(([id, d]) => (
            <li key={id} className="flex flex-wrap items-center gap-2 py-2">
              <Monitor size={18} className="text-leaf" aria-hidden />
              <span className="min-w-0 flex-1"><b>{d.name}</b> <span className="text-xs text-ink/55">{online(d) ? '在線' : '離線'}・聲音{d.audio === 'unlocked' ? '已啟用' : '未啟用'}{d.speech === 'missing' ? '・無中文語音' : ''}</span></span>
              {primary?.deviceId === id && alive ? <span className="chip bg-forest text-white"><Star size={13} aria-hidden />主要播報</span>
                : <button className="btn btn-ghost !min-h-9 !px-3 text-sm" disabled={!online(d)} onClick={() => setPrimary(id, d)}>設為主要播報</button>}
              <button className="btn btn-ghost !min-h-9 !px-2.5" onClick={() => void be.db.remove(svc.paths.device(id))} aria-label={`移除 ${d.name}`}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-ink/55">同一時間只有一台會發出聲音，避免回音。主要裝置離線超過 20 秒，另一台勾選「負責語音播報」的看板會自動接手。</p>
    </Section>
  )
}

function Ads({ d, put }: { d: StoreSettings; put: <K extends keyof StoreSettings>(k: K, v: StoreSettings[K]) => void }) {
  const { be, svc } = useApp()
  const ads = useValue<Record<string, AdSlide>>(svc.paths.ads)
  const list = useMemo(() => Object.values(ads ?? {}).sort((a, b) => a.order - b.order), [ads])
  const add = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) {
      if (list.length >= 12) { toast.err('最多 12 張'); break }
      try {
        const id = `a${Date.now().toString(36)}`
        await be.db.set(svc.paths.ad(id), { id, title: f.name.replace(/\.[^.]+$/, '').slice(0, 40), dataUrl: await shrinkImage(f, 1280), order: (list.at(-1)?.order ?? 0) + 1 })
      } catch { toast.err(`「${f.name}」上傳失敗`) }
    }
  }
  const move = async (i: number, dir: -1 | 1) => {
    const a = list[i], b = list[i + dir]
    if (!a || !b) return
    await be.db.update(svc.paths.ads, { [`${a.id}/order`]: b.order, [`${b.id}/order`]: a.order })
  }
  return (
    <Section title="廣告輪播">
      <label className="flex items-center gap-2 text-[15px] font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={d.ads.enabled} onChange={(e) => put('ads', { ...d.ads, enabled: e.target.checked })} />沒有新叫號時顯示宣傳圖片</label>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <Field label="閒置多久開始（秒）"><input type="number" min={10} className="field num" value={d.ads.idleSec} onChange={(e) => put('ads', { ...d.ads, idleSec: Math.max(10, Number(e.target.value) || 90) })} /></Field>
        <Field label="每張停留（秒）"><input type="number" min={3} className="field num" value={d.ads.slideSec} onChange={(e) => put('ads', { ...d.ads, slideSec: Math.max(3, Number(e.target.value) || 8) })} /></Field>
      </div>
      <p className="mt-2 text-xs text-ink/55">新品、優惠、菜單、品牌故事、LINE 官方帳號 QR Code。圖片會縮小後存在資料庫（免費額度內），有新叫號會立刻回到叫號畫面，輪播時仍保留待取餐號碼。</p>
      {list.length === 0 && <Banner tone="info">還沒有圖片</Banner>}
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {list.map((a, i) => (
          <li key={a.id} className="card overflow-hidden">
            <img src={a.dataUrl} alt={a.title} className="aspect-video w-full object-cover" />
            <div className="flex items-center gap-1 p-1.5 text-xs">
              <span className="min-w-0 flex-1 truncate">{i + 1}. {a.title}</span>
              <button className="btn btn-ghost !min-h-8 !px-2" onClick={() => move(i, -1)} disabled={i === 0} aria-label="往前">↑</button>
              <button className="btn btn-ghost !min-h-8 !px-2" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="往後">↓</button>
              <button className="btn btn-ghost !min-h-8 !px-2" onClick={() => void be.db.remove(svc.paths.ad(a.id))} aria-label="刪除"><Trash2 size={14} /></button>
            </div>
          </li>
        ))}
      </ul>
      <label className="btn btn-ghost mt-2 cursor-pointer"><ImagePlus size={18} aria-hidden />加入圖片<input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void add(e.target.files)} /></label>
    </Section>
  )
}

/** 電視看板的文字、配色、大小與輪播訊息 */
function DisplayTextSection({ value, onChange }: { value: StoreSettings['displayText']; onChange: (v: DisplayText) => void }) {
  const raw: DisplayText = { ...DISPLAY_TEXT_DEFAULT, ...(value ?? {}) }
  const T = normalizeDisplayText(value)
  const set = <K extends keyof DisplayText>(k: K, v: DisplayText[K]) => onChange({ ...raw, [k]: v })
  const [seed, setSeed] = useState(8)
  const vars = themeVars(T.theme, seed)
  const sizes: [keyof DisplayText, string, number, number][] = [['labelSize', '標題文字', 50, 250], ['numberSize', '叫號數字', 50, 130], ['waitingSize', '待取餐號碼', 50, 160], ['messageSize', '輪播訊息', 50, 250]]
  return (
    <Section title="看板文字與排版" id="display-text">
      <p className="text-sm text-ink/70">改好按下方「儲存」，店裡的電視看板會立即套用。</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <LinesField label="叫號時的標題（一行一個）" hint="填多個會每次叫號隨機換一個，例如：請取餐、您的餐點好了、熱騰騰上桌囉" value={T.callLabels} onChange={(v) => set('callLabels', v)} len={20} testId="dt-labels" />
        <LinesField label="輪播訊息（一行一則，可留空）" hint="例如：今日新品 起司蛋餅、外帶請到右邊櫃台；每隔幾秒自動換下一則" value={T.messages} onChange={(v) => set('messages', v)} testId="dt-messages" />
        <Field label="還沒叫號時"><input className="field" value={raw.idleLabel} maxLength={20} onChange={(e) => set('idleLabel', e.target.value)} /></Field>
        <Field label="暫停叫號時"><input className="field" value={raw.closedLabel} maxLength={20} onChange={(e) => set('closedLabel', e.target.value)} /></Field>
        <Field label="待取餐區標題"><input className="field" value={raw.waitingLabel} maxLength={12} onChange={(e) => set('waitingLabel', e.target.value)} aria-label="待取餐區標題" /></Field>
        <Field label={`輪播訊息間隔：${T.rotateSec} 秒`}><input type="range" className="w-full accent-forest" min={3} max={60} value={T.rotateSec} onChange={(e) => set('rotateSec', Number(e.target.value))} /></Field>
        {sizes.map(([k, t, lo, hi]) => (
          <Field key={k} label={`${t}大小：${T[k] as number}%`}><input type="range" className="w-full accent-forest" min={lo} max={hi} step={5} value={T[k] as number} onChange={(e) => set(k, Number(e.target.value) as never)} aria-label={`看板${t}大小`} /></Field>
        ))}
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-bold sm:col-span-2">
          <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-forest" checked={T.showSlogan} onChange={(e) => set('showSlogan', e.target.checked)} />顯示店家標語</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-forest" checked={T.showClock} onChange={(e) => set('showClock', e.target.checked)} />顯示時鐘</label>
        </div>
        <div className="sm:col-span-2"><ThemePicker value={T.theme} onChange={(v) => set('theme', v)} /></div>
      </div>
      <div className="mt-3">
        <div className="flex items-center justify-between"><span className="label">預覽（電視畫面）</span>
          <button type="button" className="btn btn-ghost !min-h-9 !px-2.5 text-sm" onClick={() => setSeed((x) => x + 1)}>模擬下一號</button></div>
        <div className="mt-1 flex aspect-video flex-col overflow-hidden rounded-2xl border border-line bg-cream text-ink" style={vars as React.CSSProperties} data-testid="dt-preview">
          <div className="flex flex-1 flex-col items-center justify-center">
            <div className="font-black text-leaf" style={{ fontSize: `${(18 * T.labelSize) / 100}px` }}>{pick(T.callLabels, seed)}</div>
            <div className="num font-extrabold leading-none text-forest" style={{ fontSize: `${(86 * T.numberSize) / 100}px` }}>{String(seed % 100).padStart(2, '0')}</div>
            {T.messages[0] && <div className="mt-1 rounded-lg bg-mist px-2 py-0.5 font-black text-forest" style={{ fontSize: `${(12 * T.messageSize) / 100}px` }}>{T.messages[seed % T.messages.length]}</div>}
          </div>
          <div className="m-2 flex items-center gap-2 rounded-xl px-2 py-1" style={{ background: 'var(--egc-panel)' }}>
            <span className="text-xs font-black text-leaf">{T.waitingLabel}</span>
            {[3, 5, 6].map((n) => <span key={n} className="num rounded-md bg-mist px-1.5 font-extrabold text-forest" style={{ fontSize: `${(18 * T.waitingSize) / 100}px` }}>{String(n).padStart(2, '0')}</span>)}
          </div>
        </div>
      </div>
    </Section>
  )
}
