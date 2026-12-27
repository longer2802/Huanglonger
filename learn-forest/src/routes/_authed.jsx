import { createFileRoute, Outlet } from '@tanstack/react-router'
import { AuthGateError, requireSignedIn } from '@/components/auth/AuthGate'
import { ChildProvider, useChild } from '@/lib/child-context'
import AppShell from '@/components/lf/AppShell'
import Loading from '@/components/lf/Loading'
import ChildForm from '@/components/children/ChildForm'

export const Route = createFileRoute('/_authed')({ ssr: false, beforeLoad: requireSignedIn, errorComponent: AuthGateError, component: Layout })

function Gate() {
  const { loading, child } = useChild()
  if (loading) return <Loading />
  if (!child) return <Welcome />
  return <Outlet />
}

function Welcome() {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-heading text-2xl font-bold">歡迎來到訂正小森林</h1>
      <p className="mt-2 text-muted-foreground">每一次訂正，都是一次成長。先新增一位孩子吧。</p>
      <div className="lf-card mt-6 p-5"><ChildForm /></div>
    </div>
  )
}

function Layout() {
  return (
    <ChildProvider>
      <AppShell><Gate /></AppShell>
    </ChildProvider>
  )
}
