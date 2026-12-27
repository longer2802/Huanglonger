import { Link } from '@tanstack/react-router'
import { ChevronDown, UserPlus } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useChild } from '@/lib/child-context'
import Avatar from '@/components/lf/Avatar'

export default function ChildSwitcher() {
  const { children, child, selectChild, isChild } = useChild()
  if (!child) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="lf-tap flex items-center gap-2 rounded-full border border-border bg-card px-2 pr-3" disabled={isChild && children.length < 2}>
        <Avatar name={child.avatar} size={32} />
        <span className="max-w-24 truncate text-sm font-medium">{child.nickname}</span>
        <ChevronDown className="h-4 w-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {children.map(c => (
          <DropdownMenuItem key={c.id} onClick={() => selectChild(c.id)} className="gap-2 py-2">
            <Avatar name={c.avatar} size={28} />{c.nickname}<span className="ml-auto text-xs text-muted-foreground">{c.grade}</span>
          </DropdownMenuItem>
        ))}
        {!isChild && (<><DropdownMenuSeparator /><DropdownMenuItem asChild><Link to="/children" className="gap-2 py-2"><UserPlus className="h-4 w-4" />管理孩子</Link></DropdownMenuItem></>)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
