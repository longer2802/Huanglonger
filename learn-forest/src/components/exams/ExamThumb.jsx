import { useQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import { db } from '@/api/db'
import { useSignedUrl } from '@/hooks/useSignedUrl'

export default function ExamThumb({ exam, className = '' }) {
  const page = useQuery({ queryKey: ['coverPage', exam.id], queryFn: async () => (await db.ExamPages.filter({ exam_id: exam.id }, 'page_number', 1))[0] ?? null })
  const url = useSignedUrl(page.data?.file_uri)
  return (
    <div className={`shrink-0 overflow-hidden rounded-xl border bg-muted ${className}`}>
      {url.data ? <img src={url.data} alt="" className="h-full w-full object-cover object-top" /> : <FileText className="m-auto mt-4 h-6 w-6 text-muted-foreground" />}
    </div>
  )
}
