'use client'
import { useEffect, useMemo, useState } from 'react'
import { Copy, Share2 } from 'lucide-react'
import { buildHandover } from '@/lib/handover'
import { useFam } from './useFamily'
import { Btn, Sheet } from './ui'
import { canShare, copyText, shareText } from './share'

export function HandoverSheet({ onClose }: { onClose: () => void }) {
  const { family, visits, meds, expenses, contacts, events, nameOf, loaded } = useFam()
  // 打開的當下就用最新（即時同步中的）資料組合
  const text = useMemo(() => buildHandover({ family, visits, meds, expenses, contacts, events, nameOf }), [family, visits, meds, expenses, contacts, events, nameOf])
  const [share, setShare] = useState(false)
  useEffect(() => setShare(canShare()), [])
  const title = `${family.profile.title || family.profile.name || '長輩'}現況交接`
  return (
    <Sheet
      title="長輩最新現況交接卡"
      onClose={onClose}
      footer={
        <div className="flex gap-2 pb-1">
          <Btn className="flex-1 min-h-14" onClick={() => copyText(text)}>
            <Copy size={20} /> 一鍵複製文字
          </Btn>
          {share && (
            <Btn variant="soft" className="flex-1 min-h-14" onClick={() => shareText(title, text)}>
              <Share2 size={20} /> 分享
            </Btn>
          )}
        </div>
      }
    >
      {!loaded && <p className="text-sub">正在讀取最新資料…</p>}
      <pre aria-label="交接卡內容" className="whitespace-pre-wrap font-sans text-[1rem] leading-relaxed bg-white rounded-2xl border border-line p-4 select-all">
        {text}
      </pre>
      <p className="text-faint text-[0.85rem]">內容來自目前同步的最新資料；修改資料後重新打開就會更新。</p>
    </Sheet>
  )
}
