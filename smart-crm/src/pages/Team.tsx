import { Cloud, ShieldCheck, Users } from "lucide-react";
import { PageHeader } from "../components/ui";
import { useSettings } from "../lib/hooks";
import { getSession } from "../lib/db";

export default function Team() {
  const s = useSettings();
  const sess = getSession();
  return (
    <>
      <PageHeader title="團隊管理" sub="第一階段為單人使用；資料結構已支援多人與多租戶" />
      <div className="card">
        <h3>
          <Users size={16} /> 目前狀態
        </h3>
        <dl className="kv" style={{ marginTop: 8 }}>
          <dt>使用者</dt>
          <dd>本機使用者（{s?.userName || "未命名"}）</dd>
          <dt>工作空間</dt>
          <dd>{sess.workspaceId === "ws_demo" ? "示範資料" : "正式資料"}</dd>
          <dt>方案</dt>
          <dd>免費版（free）— 本系統沒有串接任何付款功能</dd>
        </dl>
      </div>
      <div className="card">
        <h3>
          <ShieldCheck size={16} /> 已具備的多人基礎
        </h3>
        <ul className="small">
          <li>每筆資料都有 workspaceId、ownerId、建立者、修改者、版本號與軟刪除欄位。</li>
          <li>資料存取層只回傳「同一工作空間、且是自己擁有或被指派」的資料（已有自動化測試）。</li>
          <li>已撰寫 Firestore Security Rules 草稿（firestore.rules），依工作空間成員與角色限制讀寫。</li>
          <li>設定中保留 plan 欄位（free／pro／team），未串接任何付費。</li>
        </ul>
      </div>
      <div className="card">
        <h3>
          <Cloud size={16} /> 邀請成員、跨裝置同步
        </h3>
        <p className="small">
          需要雲端資料庫與登入（規劃使用 Firebase 免費 Spark 方案）。這必須用你自己的 Google 帳號建立 Firebase 專案並提供設定值，目前<b>尚未啟用</b>，所以這裡沒有「邀請成員」按鈕。設定步驟請見專案文件 docs/DEPLOYMENT.md。
        </p>
        <p className="small muted">在啟用之前，請用「資料備份」匯出／還原在不同裝置間搬移資料。</p>
      </div>
    </>
  );
}
