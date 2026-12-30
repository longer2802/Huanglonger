import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Page, Btn, Chip } from '../components/ui'
import { ParentGate } from '../components/ParentGate'
import { useSettings } from '../stores/settings'
import { DEFAULT_RULES } from '../game-engine/scoring'
import { CameraManager } from '../camera/CameraManager'
import { clearLearning, exportBackup, importBackup } from '../services/learningService'
import { speechSupported, hasVoice, speak } from '../audio/speech'
import { sfx } from '../audio/sfx'
import { PERFORMANCE, type PerformanceMode } from '../vision/config'

export default function Settings() {
  const [ok, setOk] = useState(false)
  const st = useSettings()
  const [cams, setCams] = useState<MediaDeviceInfo[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ok) void new CameraManager().listDevices().then(setCams)
  }, [ok])
  if (!ok) return <ParentGate title="家長設定" onPass={() => setOk(true)} />
  const r = st.rules
  const setRule = (k: keyof typeof r, v: number) => st.set({ rules: { ...r, [k]: v } })

  return (
    <Page title="家長設定">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Link to="/players" className="btn3d bg-white px-4 py-2 text-forest-deep" style={{ ['--shade' as string]: '#D9CDB2' }}>
            玩家檔案
          </Link>
          <Link to="/custom" className="btn3d bg-white px-4 py-2 text-forest-deep" style={{ ['--shade' as string]: '#D9CDB2' }}>
            自訂題庫
          </Link>
        </div>

        <Section title="畫面與鏡頭">
          <Row label="遊戲畫面">
            <Chip active={st.view === 'avatar'} onClick={() => st.set({ view: 'avatar' })}>
              虛擬角色（建議，不顯示真實影像）
            </Chip>
            <Chip active={st.view === 'skeleton'} onClick={() => st.set({ view: 'skeleton' })}>
              半透明骨架
            </Chip>
            <Chip active={st.view === 'mirror'} onClick={() => st.set({ view: 'mirror' })}>
              即時鏡像
            </Chip>
          </Row>
          <Row label="鏡頭">
            <Chip active={st.facing === 'user'} onClick={() => st.set({ facing: 'user', deviceId: null })}>
              前鏡頭
            </Chip>
            <Chip active={st.facing === 'environment'} onClick={() => st.set({ facing: 'environment', deviceId: null })}>
              後鏡頭
            </Chip>
            {cams.length > 1 &&
              cams.map((c, i) => (
                <Chip key={c.deviceId || i} active={st.deviceId === c.deviceId} onClick={() => st.set({ deviceId: c.deviceId })}>
                  {c.label || `鏡頭 ${i + 1}`}
                </Chip>
              ))}
          </Row>
          <Row label="左右鏡像">
            <Chip active={st.mirror} onClick={() => st.set({ mirror: true })}>
              開（像照鏡子，建議）
            </Chip>
            <Chip active={!st.mirror} onClick={() => st.set({ mirror: false })}>
              關
            </Chip>
          </Row>
          <Row label="效能模式">
            {(Object.keys(PERFORMANCE) as PerformanceMode[]).map((m) => (
              <Chip key={m} active={st.perf === m} onClick={() => st.set({ perf: m })}>
                {m === 'high' ? '高效能' : m === 'standard' ? '標準（建議）' : '省電'}（{PERFORMANCE[m].detectFps} fps）
              </Chip>
            ))}
          </Row>
          <Row label="診斷面板">
            <Chip active={st.diagnostics} onClick={() => st.set({ diagnostics: !st.diagnostics })}>
              {st.diagnostics ? '已開啟' : '關閉'}
            </Chip>
          </Row>
        </Section>

        <Section title="聲音與語音">
          <Row label="音效">
            <Chip active={st.sound} onClick={() => st.set({ sound: !st.sound })}>
              {st.sound ? '開' : '關'}
            </Chip>
            <input type="range" min={0} max={1} step={0.1} value={st.volume} onChange={(e) => st.set({ volume: Number(e.target.value) })} aria-label="音量" />
            <Btn tone="cream" className="py-1 text-sm" onClick={() => sfx.correct()}>
              試聽
            </Btn>
          </Row>
          <Row label="語音念題">
            <Chip active={st.voice} onClick={() => st.set({ voice: !st.voice })}>
              {st.voice ? '開' : '關'}
            </Chip>
            <span className="text-sm font-bold">語速</span>
            <input type="range" min={0.6} max={1.3} step={0.1} value={st.rate} onChange={(e) => st.set({ rate: Number(e.target.value) })} aria-label="語速" />
            <Btn tone="cream" className="py-1 text-sm" onClick={() => void speak([{ text: '你好，我是森林小熊。', lang: 'zh' }, { text: 'Hello!', lang: 'en' }], 5000)}>
              試聽
            </Btn>
          </Row>
          <p className="text-sm font-bold text-forest-deep/70">
            {!speechSupported() ? '這個瀏覽器不支援語音念題，題目會只用文字顯示。' : `中文語音：${hasVoice('zh') ? '有' : '找不到（會改用預設聲音或只顯示文字）'}；英文語音：${hasVoice('en') ? '有' : '找不到（英文聽力題會自動略過）'}`}
          </p>
        </Section>

        <Section title="遊戲規則">
          <Row label="答題時間">
            {[10, 15, 20, 30].map((n) => (
              <Chip key={n} active={st.answerSec === n} onClick={() => st.set({ answerSec: n })}>
                {n} 秒
              </Chip>
            ))}
          </Row>
          <Row label="解析顯示">
            {[5, 7, 10, 15].map((n) => (
              <Chip key={n} active={st.explanationSec === n} onClick={() => st.set({ explanationSec: n })}>
                {n} 秒
              </Chip>
            ))}
          </Row>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Num label="答對得分" v={r.correct} on={(v) => setRule('correct', v)} />
            <Num label="連對 3 題加分" v={r.streak3Bonus} on={(v) => setRule('streak3Bonus', v)} />
            <Num label="連對 5 題加分" v={r.streak5Bonus} on={(v) => setRule('streak5Bonus', v)} />
            <Num label="答錯扣分（0 = 不扣）" v={r.wrong} on={(v) => setRule('wrong', Math.min(0, v))} />
            <Num label="補答得分" v={r.steal} on={(v) => setRule('steal', v)} />
          </div>
          <Btn tone="cream" className="py-2 text-sm" onClick={() => st.set({ rules: DEFAULT_RULES })}>
            恢復預設規則
          </Btn>
        </Section>

        <Section title="資料管理">
          <p className="text-sm font-bold text-forest-deep/70">所有學習紀錄只存在這台裝置的瀏覽器裡。清除瀏覽器資料或換裝置前，請先匯出備份。</p>
          <div className="flex flex-wrap gap-2">
            <Btn
              tone="cream"
              onClick={async () => {
                const d = await exportBackup()
                const url = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }))
                const a = document.createElement('a')
                a.href = url
                a.download = `森友體感學堂備份-${new Date().toISOString().slice(0, 10)}.json`
                a.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
              }}
            >
              匯出備份
            </Btn>
            <Btn tone="cream" onClick={() => fileRef.current?.click()}>
              匯入備份
            </Btn>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  await importBackup(JSON.parse(await f.text()))
                  setMsg('備份已匯入。')
                } catch (er) {
                  setMsg(er instanceof Error ? er.message : String(er))
                }
              }}
            />
            <Btn
              tone="coral"
              onClick={async () => {
                if (!confirm('確定要清除所有玩家檔案、錯題本與學習森林嗎？（自訂題庫會保留）此動作無法復原，建議先匯出備份。')) return
                await clearLearning()
                setMsg('學習資料已清除。')
              }}
            >
              清除學習資料
            </Btn>
          </div>
          {msg && <p className="font-bold">{msg}</p>}
        </Section>
        <p className="text-center text-xs font-bold text-forest-deep/50">版本 {__APP_VERSION__}</p>
      </div>
    </Page>
  )
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="card space-y-3 p-4">
    <h2 className="text-lg font-black">{title}</h2>
    {children}
  </section>
)
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="w-20 shrink-0 font-black">{label}</span>
    {children}
  </div>
)
const Num = ({ label, v, on }: { label: string; v: number; on: (v: number) => void }) => (
  <label className="text-sm font-bold">
    {label}
    <input type="number" step={10} value={v} onChange={(e) => on(Number(e.target.value) || 0)} className="mt-1 block w-full rounded-xl p-2 ring-1 ring-forest/20" />
  </label>
)
