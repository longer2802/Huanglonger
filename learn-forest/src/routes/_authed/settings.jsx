import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { KeyRound, LogOut, ShieldCheck, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { base44 } from '@/api/base44Client'
import { db } from '@/api/db'
import { getAIUsage } from '@/lib/ai-fns'
import { useAuth } from '@/lib/AuthContext'
import { AI_FEATURE_LABEL, AI_LIMITS } from '@/lib/constants'
import { hashPin, userField } from '@/lib/pin'
import PageHeader from '@/components/lf/PageHeader'
import ParentOnly from '@/components/lf/ParentOnly'

export const Route = createFileRoute('/_authed/settings')({ head: () => ({ meta: [{ title: '設定｜訂正小森林' }] }), component: Page })

const STATUS = { reserved: '進行中', success: '成功', failed: '失敗（仍計次）', blocked: '超過上限未呼叫' }

function Page() {
  const { user, refresh, logout } = useAuth()
  const usageFn = useServerFn(getAIUsage)
  const usage = useQuery({ queryKey: ['aiUsage'], queryFn: () => usageFn() })
  const logs = useQuery({ queryKey: ['aiLogs'], queryFn: () => db.AIUsageLogs.filter({ user_id: user.id }, '-created_date', 30) })
  const [pin, setPin] = useState('')
  const [fam, setFam] = useState(userField(user, 'ai_limit_family') ?? AI_LIMITS.family)
  const [exam, setExam] = useState(userField(user, 'ai_limit_exam') ?? AI_LIMITS.exam_recognition)
  const savePin = async () => {
    if (pin && !/^\d{4,8}$/.test(pin)) return toast.error('PIN 碼請輸入 4 到 8 位數字')
    await base44.auth.updateMe({ parent_pin_hash: pin ? await hashPin(pin, user.id) : '' })
    await refresh(); setPin(''); toast.success(pin ? '已設定家長 PIN 碼' : '已移除 PIN 碼')
  }
  const saveLimits = async () => {
    await base44.auth.updateMe({ ai_limit_family: Math.min(AI_LIMITS.family, Math.max(0, Number(fam))), ai_limit_exam: Math.min(AI_LIMITS.exam_recognition, Math.max(0, Number(exam))) })
    await refresh(); usage.refetch(); toast.success('已更新（上限由伺服器強制，不能超過預設值）')
  }
  const u = usage.data
  return (
    <ParentOnly>
      <PageHeader title="設定" />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="lf-card space-y-3 p-5">
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><Sparkles className="h-5 w-5 text-primary" />今日 AI 使用次數</h2>
          {u ? (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-muted p-3"><p className="text-xl font-bold">{u.used.family}／{u.limits.family}</p><p className="text-xs text-muted-foreground">我的家庭</p></div>
              <div className="rounded-2xl bg-muted p-3"><p className="text-xl font-bold">{u.used.exam_recognition}／{u.limits.exam_recognition}</p><p className="text-xs text-muted-foreground">考卷辨識</p></div>
              <div className="rounded-2xl bg-muted p-3"><p className="text-xl font-bold">{u.used.global}／{u.limits.global}</p><p className="text-xs text-muted-foreground">全 App</p></div>
            </div>
          ) : <p className="text-sm text-muted-foreground">載入中…</p>}
          <p className="text-xs text-muted-foreground">這裡顯示的是「實際呼叫次數」。Base44 不提供 App 讀取剩餘 Credits，所以不顯示剩餘額度。每日以台灣時間 00:00 重新計算。</p>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>家庭每日上限（最多 {AI_LIMITS.family}）</Label><Input type="number" min={0} max={AI_LIMITS.family} className="mt-1 h-12" value={fam} onChange={e => setFam(e.target.value)} /></div>
            <div><Label>考卷辨識每日（最多 {AI_LIMITS.exam_recognition}）</Label><Input type="number" min={0} max={AI_LIMITS.exam_recognition} className="mt-1 h-12" value={exam} onChange={e => setExam(e.target.value)} /></div>
          </div>
          <Button className="h-12" onClick={saveLimits}>儲存上限</Button>
          <ul className="max-h-60 divide-y overflow-y-auto text-sm">{(logs.data ?? []).map(l => <li key={l.id} className="flex justify-between py-2"><span>{l.day}・{AI_FEATURE_LABEL[l.feature]}</span><span className="text-muted-foreground">{STATUS[l.status]}</span></li>)}</ul>
        </section>
        <section className="space-y-5">
          <div className="lf-card space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><KeyRound className="h-5 w-5 text-primary" />家長 PIN 碼</h2>
            <p className="text-sm text-muted-foreground">設定後，從孩子模式切回家長模式需要輸入 PIN 碼。{userField(user, 'parent_pin_hash') ? '目前已設定。' : '目前未設定。'}</p>
            <Input type="password" inputMode="numeric" placeholder="4 到 8 位數字，留空則移除" className="h-12" value={pin} onChange={e => setPin(e.target.value)} />
            <Button className="h-12" onClick={savePin}>儲存 PIN 碼</Button>
          </div>
          <div className="lf-card space-y-2 p-5 text-sm">
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><ShieldCheck className="h-5 w-5 text-primary" />兒童資料保護</h2>
            <p>・考卷圖片在你的裝置上先做個資遮蔽，再以「私有檔案」上傳，只能透過一小時內有效的簽章網址檢視。</p>
            <p>・圖片只有在你勾選同意後才會送交 Base44 內建 AI。</p>
            <p>・每筆資料都綁定你的帳號；資料庫規則限制只有建立者能讀寫，其他家庭無法讀取。</p>
            <p>・在「管理孩子」刪除孩子，會一併刪除考卷、題目、作答與錯題紀錄。</p>
            <p className="text-muted-foreground">注意：孩子模式只是介面上的限制。孩子使用同一個家長帳號，技術上仍能透過帳號讀到答案；PIN 碼不是資安防護。</p>
          </div>
          <Button variant="outline" className="h-12 w-full" onClick={logout}><LogOut className="h-4 w-4" />登出</Button>
        </section>
      </div>
    </ParentOnly>
  )
}
