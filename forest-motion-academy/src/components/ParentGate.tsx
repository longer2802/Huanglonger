import { useMemo, useState } from 'react'
import { Page, Btn } from './ui'

/** 家長確認：簡單的乘法題，避免幼兒誤觸設定（不是安全機制） */
export function ParentGate({ title, onPass }: { title: string; onPass: () => void }) {
  const [a, b] = useMemo(() => [6 + Math.floor(Math.random() * 4), 6 + Math.floor(Math.random() * 4)], [])
  const [v, setV] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <Page title={title}>
      <div className="card mx-auto max-w-sm p-6 text-center">
        <h2 className="text-xl font-black">家長確認</h2>
        <p className="mt-1 text-sm font-bold text-forest-deep/70">這裡是家長設定區，請回答下面的問題。</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (Number(v) === a * b) onPass()
            else setBad(true)
          }}
        >
          <label className="mt-4 block text-2xl font-black">
            {a} × {b} ＝{' '}
            <input inputMode="numeric" value={v} onChange={(e) => (setV(e.target.value), setBad(false))} className="w-24 rounded-xl p-2 text-center ring-2 ring-forest/30" aria-label="答案" autoFocus />
          </label>
          {bad && <p className="mt-2 font-bold text-[#B2432A]">答案不對，請再試一次。</p>}
          <Btn className="mt-4" type="submit">
            進入
          </Btn>
        </form>
      </div>
    </Page>
  )
}
