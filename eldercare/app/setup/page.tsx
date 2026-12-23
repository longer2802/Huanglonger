import Link from 'next/link'
import { firebaseConfigured, missingKeys } from '@/lib/firebaseConfig'

export const metadata = { title: 'Firebase 設定說明｜長輩安心照護管家' }

const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <li className="bg-white rounded-3xl border border-line p-4">
    <h2 className="font-bold text-[1.15rem] flex gap-2">
      <span className="w-8 h-8 rounded-full bg-brand text-white flex items-center justify-center shrink-0 text-[1rem]">{n}</span>
      {title}
    </h2>
    <div className="mt-2 space-y-2 text-[1rem] text-ink/90">{children}</div>
  </li>
)

export default function Setup() {
  const missing = missingKeys()
  return (
    <main className="max-w-lg mx-auto px-5 py-8">
      <Link href="/" className="text-brand font-semibold">
        ← 回到 App
      </Link>
      <h1 className="text-[1.7rem] font-bold mt-3">開啟家人雲端同步</h1>
      <p className={`mt-3 rounded-2xl px-4 py-3 ${firebaseConfigured ? 'bg-leaf-soft text-leaf' : 'bg-sun-soft text-sun'}`}>
        {firebaseConfigured ? '✓ 這個網址已設定 Firebase，家人資料會即時同步。' : `目前是本機預覽模式。尚未設定：${missing.join('、')}`}
      </p>
      <p className="mt-3 text-sub">Firebase 免費方案（Spark）就夠一般家庭使用，不需要綁信用卡。整個設定約 10 分鐘，只需要做一次。</p>
      <ol className="space-y-4 mt-6">
        <Step n={1} title="建立 Firebase 專案">
          <p>到 console.firebase.google.com →「建立專案」，名稱例如 eldercare-family。Google Analytics 可以關閉。</p>
        </Step>
        <Step n={2} title="開啟 Google 登入">
          <p>左側「Authentication」→「開始使用」→「登入方式」→ 啟用「Google」，選一個支援電子郵件後儲存。</p>
          <p>
            再到「設定」→「授權網域」→ 新增你的 Vercel 網址（例如 <code>你的專案.vercel.app</code>）。
          </p>
        </Step>
        <Step n={3} title="建立 Firestore 資料庫">
          <p>左側「Firestore Database」→「建立資料庫」→ 位置選 <b>asia-east1（台灣）</b>→ 以「正式版模式」開始。</p>
        </Step>
        <Step n={4} title="貼上安全規則（最重要）">
          <p>Firestore →「規則」分頁，把專案裡 <code>firestore.rules</code> 的內容整份貼上 →「發布」。</p>
          <p>這份規則確保：只有該家庭成員名單（memberUids）裡的登入者能讀寫；沒拿到邀請碼的人加不進來；每筆資料都會記錄是誰、何時更新。</p>
        </Step>
        <Step n={5} title="取得網頁應用程式設定">
          <p>專案設定（齒輪）→「一般」→「你的應用程式」→ 點「&lt;/&gt;」新增網頁應用程式 → 複製 firebaseConfig 裡的 6 個值。</p>
        </Step>
        <Step n={6} title="填到 Vercel 並重新部署">
          <p>Vercel 專案 → Settings → Environment Variables，新增以下 6 個（Production 與 Preview 都勾）：</p>
          <ul className="font-mono text-[0.8rem] bg-bg rounded-xl p-3 space-y-1 break-all">
            <li>NEXT_PUBLIC_FIREBASE_API_KEY</li>
            <li>NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN</li>
            <li>NEXT_PUBLIC_FIREBASE_PROJECT_ID</li>
            <li>NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET</li>
            <li>NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID</li>
            <li>NEXT_PUBLIC_FIREBASE_APP_ID</li>
          </ul>
          <p>儲存後到 Deployments 按「Redeploy」。這些值會出現在網頁裡，屬於公開識別碼，不是密碼；真正保護資料的是第 4 步的安全規則。</p>
        </Step>
      </ol>
      <p className="mt-6 text-sub text-[0.95rem]">設定完成後，本機預覽模式的資料不會自動搬到雲端，請重新建立照護空間。</p>
    </main>
  )
}
