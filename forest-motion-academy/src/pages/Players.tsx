import { useEffect, useState } from 'react'
import { Page, Btn, PLAYER_COLORS } from '../components/ui'
import { ParentGate } from '../components/ParentGate'
import { deleteProfile, listProfiles, saveProfile } from '../services/learningService'
import type { Profile } from '../storage/db'
import { CHARACTERS, Character, type CharacterId } from '../characters/Characters'

const COLORS = [...PLAYER_COLORS, '#287653', '#E8743B']

export default function Players() {
  const [ok, setOk] = useState(false)
  const [list, setList] = useState<Profile[]>([])
  const [edit, setEdit] = useState<Partial<Profile> | null>(null)
  const reload = () => void listProfiles().then(setList)
  useEffect(reload, [])
  if (!ok) return <ParentGate title="玩家檔案" onPass={() => setOk(true)} />
  return (
    <Page title="玩家檔案" back="/settings">
      <p className="mb-4 font-bold text-forest-deep/70">請使用暱稱，不需要填真實姓名、學校或照片。每位玩家有自己的錯題本和學習森林。</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((p) => (
          <div key={p.id} className="card flex items-center gap-3 p-4" style={{ borderLeft: `8px solid ${p.color}` }}>
            <Character id={p.character as CharacterId} size={60} />
            <div className="flex-1">
              <div className="text-xl font-black">{p.nickname}</div>
              <div className="text-sm font-bold">{p.grade} 年級</div>
            </div>
            <Btn tone="cream" className="py-2 text-sm" onClick={() => setEdit(p)}>
              編輯
            </Btn>
          </div>
        ))}
      </div>
      <Btn className="mt-4" onClick={() => setEdit({ nickname: '', grade: 2, character: 'bear', color: COLORS[list.length % COLORS.length] })}>
        ＋ 新增玩家
      </Btn>
      {edit && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-forest-deep/50 p-4" role="dialog" aria-modal>
          <form
            className="card w-full max-w-md space-y-3 p-5"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!edit.nickname?.trim()) return
              await saveProfile({ id: edit.id, nickname: edit.nickname.trim().slice(0, 12), grade: edit.grade ?? 2, character: edit.character ?? 'bear', color: edit.color ?? COLORS[0] })
              setEdit(null)
              reload()
            }}
          >
            <h2 className="text-xl font-black">{edit.id ? '編輯玩家' : '新增玩家'}</h2>
            <label className="block font-bold">
              暱稱（最多 12 字）
              <input value={edit.nickname ?? ''} maxLength={12} onChange={(e) => setEdit({ ...edit, nickname: e.target.value })} className="mt-1 block w-full rounded-xl p-2 ring-1 ring-forest/20" autoFocus />
            </label>
            <div className="font-bold">
              年級
              <div className="mt-1 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6].map((g) => (
                  <button type="button" key={g} onClick={() => setEdit({ ...edit, grade: g })} className={`rounded-xl px-3 py-1 ${edit.grade === g ? 'bg-forest text-cream' : 'bg-white ring-1 ring-forest/20'}`}>
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <div className="font-bold">
              角色
              <div className="mt-1 flex flex-wrap gap-2">
                {Object.keys(CHARACTERS).map((c) => (
                  <button type="button" key={c} onClick={() => setEdit({ ...edit, character: c })} className={`rounded-xl p-1 ${edit.character === c ? 'ring-4 ring-forest' : 'ring-1 ring-forest/20'}`} aria-label={CHARACTERS[c as CharacterId].name}>
                    <Character id={c as CharacterId} size={48} />
                  </button>
                ))}
              </div>
            </div>
            <div className="font-bold">
              代表色
              <div className="mt-1 flex gap-2">
                {COLORS.map((c) => (
                  <button type="button" key={c} onClick={() => setEdit({ ...edit, color: c })} className={`h-9 w-9 rounded-full ${edit.color === c ? 'ring-4 ring-forest-deep' : ''}`} style={{ background: c }} aria-label={c} />
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Btn type="submit">儲存</Btn>
              <Btn type="button" tone="cream" onClick={() => setEdit(null)}>
                取消
              </Btn>
              {edit.id && (
                <Btn
                  type="button"
                  tone="coral"
                  className="ml-auto"
                  onClick={async () => {
                    if (!confirm(`確定刪除「${edit.nickname}」和這位玩家的所有學習紀錄？此動作無法復原。`)) return
                    await deleteProfile(edit.id!)
                    setEdit(null)
                    reload()
                  }}
                >
                  刪除
                </Btn>
              )}
            </div>
          </form>
        </div>
      )}
    </Page>
  )
}
