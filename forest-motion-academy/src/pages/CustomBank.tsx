import { useEffect, useRef, useState } from 'react'
import { Page, Btn } from '../components/ui'
import { db, uid, type CustomBank as Bank, type CustomQuestionRow } from '../storage/db'
import { COLUMNS, TEMPLATE_ROWS, fromXLSX, parseCSV, parseJSON, questionsToTable, rowToQuestion, tableToRows, toCSV, toXLSX, type ImportRow } from '../services/importService'
import { SUBJECT_NAME, type Subject } from '../types/question'
import { textToDrafts } from '../ocr/OcrProvider'
import { ParentGate } from '../components/ParentGate'

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function CustomBank() {
  const [ok, setOk] = useState(false)
  const [banks, setBanks] = useState<Bank[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [bankId, setBankId] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportRow[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [list, setList] = useState<CustomQuestionRow[]>([])
  const [paste, setPaste] = useState('')
  const [pGrade, setPGrade] = useState(2)
  const [pSubject, setPSubject] = useState<Subject>('math')
  const fileRef = useRef<HTMLInputElement>(null)
  const reload = async () => {
    const b = await db.banks.toArray()
    setBanks(b)
    const c: Record<string, number> = {}
    for (const x of b) c[x.id] = await db.custom.where('bankId').equals(x.id).count()
    setCounts(c)
    if (bankId) setList(await db.custom.where('bankId').equals(bankId).toArray())
  }
  useEffect(() => {
    void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankId])

  if (!ok) return <ParentGate title="自訂題庫" onPass={() => setOk(true)} />

  const createBank = async () => {
    const name = prompt('題庫名稱（例如：二年級第三課）')?.trim()
    if (!name) return
    const id = uid()
    await db.banks.put({ id, name, createdAt: Date.now() })
    setBankId(id)
  }
  const onFile = async (f: File) => {
    setErr(null)
    try {
      let rows: Record<string, string>[]
      if (/\.xlsx$/i.test(f.name)) rows = tableToRows(fromXLSX(new Uint8Array(await f.arrayBuffer())))
      else if (/\.json$/i.test(f.name)) rows = parseJSON(await f.text())
      else if (/\.csv$/i.test(f.name) || f.type === 'text/csv') rows = tableToRows(parseCSV(await f.text()))
      else throw new Error('只支援 .csv、.xlsx、.json 檔案')
      if (!rows.length) throw new Error('檔案裡沒有題目')
      setPreview(rows.map((r, i) => rowToQuestion(r, i + 2, bankId ?? 'custom')))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }
  const fromPaste = () => {
    const drafts = textToDrafts(paste)
    if (!drafts.length) return setErr('沒有辨認出題目，請確認格式（題號、(A)(B)(C)(D) 選項、答案：B）')
    setPreview(
      drafts.map((d, i) =>
        rowToQuestion(
          { 年級: String(pGrade), 科目: SUBJECT_NAME[pSubject], 題型: d.options.length === 2 ? '二選一' : '四選一', 題目: d.question, 選項A: d.options[0] ?? '', 選項B: d.options[1] ?? '', 選項C: d.options[2] ?? '', 選項D: d.options[3] ?? '', 正確答案: d.answer },
          i + 1,
          bankId ?? 'custom',
        ),
      ),
    )
  }
  const confirmImport = async () => {
    if (!bankId || !preview) return
    const good = preview.filter((r) => r.question).map((r) => ({ ...r.question!, bankId, updatedAt: Date.now() }))
    await db.custom.bulkPut(good)
    setPreview(null)
    setPaste('')
    await reload()
  }
  const exportBank = async (fmt: 'csv' | 'xlsx' | 'json') => {
    if (!bankId) return
    const qs = await db.custom.where('bankId').equals(bankId).toArray()
    const name = banks.find((b) => b.id === bankId)?.name ?? '題庫'
    if (fmt === 'json') download(`${name}.json`, JSON.stringify(qs.map(({ bankId: _b, updatedAt: _u, ...q }) => q), null, 2), 'application/json')
    else if (fmt === 'csv') download(`${name}.csv`, toCSV(questionsToTable(qs)), 'text/csv')
    else download(`${name}.xlsx`, toXLSX(questionsToTable(qs)) as BlobPart, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  }
  const deleteBank = async () => {
    if (!bankId || !confirm('確定刪除這個題庫和裡面所有題目？此動作無法復原。')) return
    await db.custom.where('bankId').equals(bankId).delete()
    await db.banks.delete(bankId)
    setBankId(null)
    await reload()
  }
  const goodCount = preview?.filter((r) => r.question).length ?? 0

  return (
    <Page title="自訂題庫">
      <p className="mb-4 font-bold text-forest-deep/70">家長或老師可以匯入自己的題目（CSV、Excel、JSON），遊戲時在「選擇科目」選用。題目只存在這台裝置。</p>
      <div className="mb-4 flex flex-wrap gap-2">
        <Btn onClick={() => void createBank()}>＋ 新增題庫</Btn>
        <Btn tone="cream" onClick={() => download('題庫範本.csv', toCSV(TEMPLATE_ROWS), 'text/csv')}>
          下載 CSV 範本
        </Btn>
        <Btn tone="cream" onClick={() => download('題庫範本.xlsx', toXLSX(TEMPLATE_ROWS) as BlobPart, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}>
          下載 Excel 範本
        </Btn>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {banks.map((b) => (
          <button key={b.id} onClick={() => setBankId(b.id)} className={`rounded-2xl px-4 py-2 font-black ${bankId === b.id ? 'bg-forest text-cream' : 'bg-white ring-1 ring-forest/20'}`}>
            {b.name}（{counts[b.id] ?? 0} 題）
          </button>
        ))}
        {!banks.length && <p className="font-bold text-forest-deep/60">還沒有自訂題庫。</p>}
      </div>

      {bankId && (
        <>
          <section className="card mb-4 space-y-3 p-4">
            <h2 className="text-lg font-black">匯入題目</h2>
            <p className="text-sm font-bold text-forest-deep/70">欄位：{COLUMNS.join('、')}。正確答案可填文字或 A～D；是非題填「對／錯」。</p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.json,text/csv,application/json"
              className="block w-full text-sm"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void onFile(f)
                e.target.value = ''
              }}
            />
            <details className="rounded-xl bg-forest/5 p-3">
              <summary className="cursor-pointer font-black">從考卷文字建立（貼上文字）</summary>
              <p className="mt-2 text-sm font-bold text-forest-deep/70">把考卷文字貼在這裡（例如用手機內建的「擷取文字」功能複製）。系統會拆成題目草稿，<b>請逐題確認年級、科目與答案</b>後再匯入。拍照自動辨識（OCR）尚未內建，見下方說明。</p>
              <div className="mt-2 flex flex-wrap gap-2 text-sm font-bold">
                <label>
                  年級{' '}
                  <select value={pGrade} onChange={(e) => setPGrade(Number(e.target.value))} className="rounded-lg p-1 ring-1 ring-forest/20">
                    {[1, 2, 3, 4, 5, 6].map((g) => (
                      <option key={g} value={g}>
                        {g} 年級
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  科目{' '}
                  <select value={pSubject} onChange={(e) => setPSubject(e.target.value as Subject)} className="rounded-lg p-1 ring-1 ring-forest/20">
                    {(Object.keys(SUBJECT_NAME) as Subject[]).map((s) => (
                      <option key={s} value={s}>
                        {SUBJECT_NAME[s]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={6} className="mt-2 w-full rounded-xl p-2 ring-1 ring-forest/20" placeholder={'1. 8×7＝？\n(A) 56 (B) 54 (C) 48 (D) 64\n答案：A'} />
              <Btn className="mt-2 py-2" onClick={fromPaste} disabled={!paste.trim()}>
                產生草稿
              </Btn>
            </details>
            {err && <p className="rounded-xl bg-coral/15 p-2 font-bold" role="alert">{err}</p>}
          </section>

          {preview && (
            <section className="card mb-4 p-4">
              <h2 className="text-lg font-black">
                匯入預覽：可匯入 {goodCount} 題，有問題 {preview.length - goodCount} 題
              </h2>
              <p className="text-sm font-bold text-forest-deep/70">有問題的題目不會匯入。請修改檔案後重新上傳。</p>
              <ul className="mt-2 max-h-96 divide-y divide-forest/10 overflow-y-auto">
                {preview.map((r) => (
                  <li key={r.row} className="py-2 text-sm font-bold">
                    <span className="mr-2 text-forest-deep/50">第 {r.row} 列</span>
                    {r.question ? (
                      <>
                        <span className="text-forest">✓</span> {SUBJECT_NAME[r.question.subject]}・{r.question.grade} 年級・{r.question.question}（答案：{r.question.correctAnswer}）
                      </>
                    ) : (
                      <span className="text-[#B2432A]">✗ {r.errors.join('；')}</span>
                    )}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <Btn onClick={() => void confirmImport()} disabled={!goodCount}>
                  確認匯入 {goodCount} 題
                </Btn>
                <Btn tone="cream" onClick={() => setPreview(null)}>
                  取消
                </Btn>
              </div>
            </section>
          )}

          <section className="card mb-4 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex-1 text-lg font-black">題目列表（{list.length}）</h2>
              <Btn tone="cream" className="py-2 text-sm" onClick={() => void exportBank('csv')}>
                匯出 CSV
              </Btn>
              <Btn tone="cream" className="py-2 text-sm" onClick={() => void exportBank('xlsx')}>
                匯出 Excel
              </Btn>
              <Btn tone="cream" className="py-2 text-sm" onClick={() => void exportBank('json')}>
                匯出 JSON
              </Btn>
              <Btn tone="coral" className="py-2 text-sm" onClick={() => void deleteBank()}>
                刪除題庫
              </Btn>
            </div>
            <ul className="mt-2 divide-y divide-forest/10">
              {list.map((q) => (
                <li key={q.id} className="flex items-center gap-2 py-2 text-sm font-bold">
                  <span className="flex-1">
                    {SUBJECT_NAME[q.subject]}・{q.grade} 年級・{q.question}（{q.correctAnswer}）
                  </span>
                  <button
                    className="rounded-full bg-coral/15 px-2 py-1 text-xs"
                    onClick={async () => {
                      await db.custom.delete(q.id)
                      await reload()
                    }}
                  >
                    刪除
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <section className="card p-4 text-sm font-bold text-forest-deep/70">
        <h2 className="mb-1 text-base font-black text-forest-deep">拍照辨識（OCR）說明</h2>
        第一版尚未內建 OCR 引擎：免費的本機 OCR（Tesseract.js）繁體中文語言檔約數十 MB，且手寫與排版複雜的考卷辨識率不穩定。程式已預留 OcrProvider 介面，未來啟用時照片只在本機辨識、不上傳，辨識結果一律要家長確認才會成為題目。目前請改用上方「貼上文字」功能。
      </section>
    </Page>
  )
}
