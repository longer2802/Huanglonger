import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { useChild } from '@/lib/child-context'
import { deleteChildCascade } from '@/lib/workflows'
import ChildForm from '@/components/children/ChildForm'
import Avatar from '@/components/lf/Avatar'
import PageHeader from '@/components/lf/PageHeader'
import ParentOnly from '@/components/lf/ParentOnly'

export const Route = createFileRoute('/_authed/children')({ head: () => ({ meta: [{ title: '管理孩子｜訂正小森林' }] }), component: Page })

function Page() {
  const { children, refreshChildren } = useChild()
  const [edit, setEdit] = useState(null)
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)
  const remove = async () => {
    setBusy(true)
    try { await deleteChildCascade(del.id); await refreshChildren(); toast.success('已刪除孩子及所有相關紀錄') } catch (e) { toast.error(e.message) } finally { setBusy(false); setDel(null) }
  }
  return (
    <ParentOnly>
      <PageHeader title="管理孩子" subtitle="一個家長帳號可以新增多位孩子" action={<Button className="h-12" onClick={() => setEdit({})}><Plus className="h-4 w-4" />新增</Button>} />
      <div className="grid gap-3 sm:grid-cols-2">
        {children.map(c => (
          <div key={c.id} className="lf-card flex items-center gap-3 p-4">
            <Avatar name={c.avatar} size={56} />
            <div className="flex-1"><p className="font-medium">{c.nickname}</p><p className="text-sm text-muted-foreground">{c.grade}</p></div>
            <Button variant="ghost" size="icon" className="h-12 w-12" aria-label="編輯" onClick={() => setEdit(c)}><Pencil className="h-5 w-5" /></Button>
            <Button variant="ghost" size="icon" className="h-12 w-12 text-destructive" aria-label="刪除" onClick={() => setDel(c)}><Trash2 className="h-5 w-5" /></Button>
          </div>
        ))}
      </div>
      <Dialog open={!!edit} onOpenChange={o => !o && setEdit(null)}>
        <DialogContent><DialogHeader><DialogTitle>{edit?.id ? '編輯孩子' : '新增孩子'}</DialogTitle></DialogHeader>{edit && <ChildForm initial={edit.id ? edit : null} onDone={() => setEdit(null)} />}</DialogContent>
      </Dialog>
      <AlertDialog open={!!del} onOpenChange={o => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>刪除「{del?.nickname}」？</AlertDialogTitle>
            <AlertDialogDescription>會一併刪除這位孩子的考卷、題目、作答紀錄、錯題本、複習與報告，無法復原。</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={remove} className="bg-destructive">{busy ? '刪除中…' : '確定刪除'}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ParentOnly>
  )
}
