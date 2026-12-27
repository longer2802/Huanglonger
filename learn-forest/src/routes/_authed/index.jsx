import { createFileRoute, Link } from '@tanstack/react-router'
import { BookOpenCheck, Camera, ClipboardList, PlayCircle, Repeat } from 'lucide-react'
import { useChild } from '@/lib/child-context'
import { useHomeData } from '@/hooks/useHomeData'
import Avatar from '@/components/lf/Avatar'
import ProgressRing from '@/components/lf/ProgressRing'
import Loading from '@/components/lf/Loading'
import RecentExams from '@/components/home/RecentExams'
import WeakTags from '@/components/home/WeakTags'
import ForestCard from '@/components/home/ForestCard'
import ForestArt from '@/components/lf/ForestArt'

export const Route = createFileRoute('/_authed/')({ head: () => ({ meta: [{ title: '首頁｜訂正小森林' }] }), component: Home })

function Home() {
  const { child, isChild } = useChild()
  const { data, isPending } = useHomeData(child.id)
  const continueTo = data?.activeSessions?.[0] ? { to: '/correct/$sessionId', params: { sessionId: data.activeSessions[0].id } } : { to: '/correct' }
  const quick = [
    !isChild && { label: '拍攝考卷', icon: Camera, link: { to: '/exams/new' } },
    { label: '繼續訂正', icon: PlayCircle, link: continueTo },
    { label: '錯題練習', icon: Repeat, link: { to: '/wrongbook' } },
    { label: '考前複習', icon: BookOpenCheck, link: isChild ? { to: '/review' } : { to: '/papers' } },
  ].filter(Boolean)
  return (
    <div className="space-y-5">
      <section className="flex items-center gap-4">
        <Avatar name={child.avatar} size={64} />
        <div>
          <p className="text-sm text-muted-foreground">{child.grade}</p>
          <h1 className="font-heading text-2xl font-bold">{child.nickname}</h1>
          <p className="text-muted-foreground">今天也一起進步一點點！</p>
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="lf-card flex items-center gap-5 p-5">
          {isPending ? <Loading /> : (
            <>
              <ProgressRing pct={data.pct}><div><p className="text-3xl font-bold">{data.pct}%</p><p className="text-xs text-muted-foreground">今日進度</p></div></ProgressRing>
              <dl className="grid flex-1 grid-cols-1 gap-2 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">需要訂正</dt><dd className="font-semibold">{data.need} 題</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">今日已完成</dt><dd className="font-semibold text-primary">{data.doneToday} 題</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">剩餘</dt><dd className="font-semibold">{data.remaining} 題</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">今日待複習</dt><dd className="font-semibold">{data.due} 題</dd></div>
              </dl>
            </>
          )}
        </section>

        {isChild ? (
          <Link {...continueTo} className="lf-card relative flex min-h-40 flex-col justify-between overflow-hidden bg-primary p-5 text-primary-foreground">
            <PlayCircle className="h-10 w-10" /><div><p className="font-heading text-2xl font-bold">開始今天的訂正</p><p className="text-primary-foreground/80">一題一題慢慢來</p></div>
          </Link>
        ) : (
          <Link to="/exams/new" className="lf-card relative flex min-h-40 items-center justify-between overflow-hidden bg-primary p-5 text-primary-foreground">
            <div className="relative z-10">
              <span className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-primary-foreground/15"><Camera className="h-8 w-8" /></span>
              <p className="font-heading text-2xl font-bold">拍攝考卷</p>
              <p className="text-primary-foreground/80">拍下已批改的考卷，找出錯題</p>
            </div>
            <ForestArt stage="tree" className="pointer-events-none absolute -bottom-4 -right-6 w-48 opacity-90" />
          </Link>
        )}
      </div>

      <section className={`grid gap-3 ${quick.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
        {quick.map(q => (
          <Link key={q.label} {...q.link} className="lf-card flex min-h-24 flex-col items-center justify-center gap-2 p-3 text-center font-medium hover:border-primary">
            <q.icon className="h-7 w-7 text-primary" aria-hidden="true" />{q.label}
          </Link>
        ))}
      </section>

      {!isPending && (
        <div className="grid gap-5 md:grid-cols-2">
          <RecentExams exams={data.exams} hidden={isChild} />
          <div className="space-y-5">
            <WeakTags rows={data.weak} />
            <ForestCard count={data.corrected} />
          </div>
        </div>
      )}
      {!isPending && isChild && data.activeSessions.length === 0 && data.remaining === 0 && (
        <p className="flex items-center justify-center gap-2 text-muted-foreground"><ClipboardList className="h-4 w-4" />今天沒有待訂正的題目，可以到錯題本練習喔！</p>
      )}
    </div>
  )
}
