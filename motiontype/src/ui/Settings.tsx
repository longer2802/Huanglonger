import { Download, HardDrive, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { download, formatBytes } from '../export/download'
import { clearCache, exportBackup, importBackup, requestPersist, storageEstimate } from '../store/storage'
import { Button, Sheet, toast } from './kit'

export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [est, setEst] = useState<{ usage: number; quota: number } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    void storageEstimate().then(setEst)
    void navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [open])

  return (
    <Sheet open={open} onClose={onClose} title="設定">
      <div className="space-y-6">
        <section>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold">
            <HardDrive size={18} /> 本機儲存
          </h3>
          <p className="mt-1 text-[13px] leading-relaxed text-sub">作品存在這台裝置的瀏覽器裡（IndexedDB）。清除瀏覽器資料、或在 iPhone 長時間沒有開啟，可能會刪除作品，請定期備份。</p>
          {est && (
            <p className="mt-2 text-[13px]">
              已使用 {formatBytes(est.usage)}
              {est.quota ? ` / 可用約 ${formatBytes(est.quota)}` : ''}
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  const b = await exportBackup()
                  download(b, `字動森備份-${new Date().toISOString().slice(0, 10)}.json`)
                  toast('已下載備份檔', 'success')
                } catch {
                  toast('備份失敗，請稍後再試', 'error')
                }
              }}
            >
              <Download size={18} /> 備份全部
            </Button>
            <Button variant="secondary" onClick={() => file.current?.click()}>
              <Upload size={18} /> 從備份還原
            </Button>
          </div>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const n = await importBackup(f)
                toast(`已還原 ${n} 件作品`, 'success')
              } catch (err) {
                toast((err as Error).message || '還原失敗', 'error')
              }
            }}
          />
          {persisted === false && (
            <Button
              variant="ghost"
              className="mt-2 w-full"
              onClick={async () => {
                const ok = await requestPersist()
                setPersisted(ok)
                toast(ok ? '已要求瀏覽器保留作品資料' : '瀏覽器沒有同意長期保存，請記得定期備份', ok ? 'success' : 'info')
              }}
            >
              <ShieldCheck size={18} /> 要求瀏覽器長期保存作品
            </Button>
          )}
          <Button
            variant="danger"
            className="mt-2 w-full"
            onClick={async () => {
              await clearCache()
              toast('已清除快取與縮圖（作品不受影響）', 'success')
              void storageEstimate().then(setEst)
            }}
          >
            <Trash2 size={18} /> 清除快取（不刪除作品）
          </Button>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold">隱私</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-sub">
            <li>不需註冊、不需登入、不收集個人資料。</li>
            <li>文字、圖片、影片、字型都在你的裝置上處理，不會上傳。</li>
            <li>只有在你選用時，才會從 Google Fonts 下載字型；語音辨識模型（選用）從 Hugging Face 下載後在本機執行。</li>
          </ul>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold">授權</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-sub">
            字型皆為 SIL Open Font License 1.1（思源黑體、思源宋體、霞鶩文楷、昭源圓體、粉圓體、芫荽、仙人掌明體等），可用於商業影片。影片封裝使用 Mediabunny（MPL-2.0）、GIF 編碼使用 gifenc（MIT）、ZIP 使用 fflate（MIT）。輸出的作品歸你所有，沒有浮水印。
          </p>
        </section>
        <p className="text-center text-[12px] text-sub">字動森 MotionType v1.0 · AI 數位森林</p>
      </div>
    </Sheet>
  )
}
