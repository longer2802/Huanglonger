import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Baby, Lock, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/lib/AuthContext'
import { useChild } from '@/lib/child-context'
import { hashPin, userField } from "@/lib/pin"

export default function ModeSwitch() {
  const { isChild, setMode } = useChild()
  const { user } = useAuth()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [pin, setPin] = useState('')
  const toParent = async () => {
    if (!userField(user, "parent_pin_hash")) { setMode('parent'); return }
    if ((await hashPin(pin, user.id)) === userField(user, "parent_pin_hash")) { setMode('parent'); setOpen(false); setPin('') }
    else toast.error('PIN 碼不正確')
  }
  if (!isChild) {
    return <Button variant="outline" className="h-12 rounded-full" onClick={() => { setMode('child'); nav({ to: '/' }) }}><Baby className="h-4 w-4" /><span className="hidden sm:inline">孩子模式</span></Button>
  }
  return (
    <>
      <Button variant="secondary" className="h-12 rounded-full" onClick={() => (userField(user, "parent_pin_hash") ? setOpen(true) : toParent())}><UserRound className="h-4 w-4" /><span className="hidden sm:inline">家長模式</span></Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Lock className="h-5 w-5" />輸入家長 PIN 碼</DialogTitle></DialogHeader>
          <Input type="password" inputMode="numeric" autoFocus value={pin} onChange={e => setPin(e.target.value)} onKeyDown={e => e.key === 'Enter' && toParent()} className="h-12 text-center text-xl tracking-[0.5em]" />
          <Button className="h-12" onClick={toParent}>切換到家長模式</Button>
        </DialogContent>
      </Dialog>
    </>
  )
}
