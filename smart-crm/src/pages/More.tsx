import { CalendarDays, Database, Handshake, LifeBuoy, Settings, Share2, Tags, Users } from "lucide-react";
import { PageHeader } from "../components/ui";

const ITEMS = [
  { href: "#/opportunities", icon: Handshake, label: "銷售機會", sub: "八階段看板" },
  { href: "#/service", icon: LifeBuoy, label: "客戶服務", sub: "服務案件六階段" },
  { href: "#/calendar", icon: CalendarDays, label: "行事曆", sub: "月曆、議程、匯出 .ics" },
  { href: "#/referrals", icon: Share2, label: "人脈轉介", sub: "轉介與關係圖" },
  { href: "#/tags", icon: Tags, label: "標籤管理", sub: "族群、需求、合併停用" },
  { href: "#/backup", icon: Database, label: "資料備份", sub: "匯出、還原、示範資料" },
  { href: "#/team", icon: Users, label: "團隊管理", sub: "單人版說明" },
  { href: "#/settings", icon: Settings, label: "系統設定", sub: "週期、階段、外觀" },
];

export default function More() {
  return (
    <>
      <PageHeader title="更多功能" />
      <nav className="menu-grid" aria-label="更多功能">
        {ITEMS.map((i) => (
          <a key={i.href} href={i.href}>
            <i.icon size={22} />
            <b>{i.label}</b>
            <small>{i.sub}</small>
          </a>
        ))}
      </nav>
      <p className="small muted" style={{ marginTop: 20 }}>
        智能客戶管理系統CRM 免費使用、不使用付費 AI、不上傳客戶資料。資料存在這台裝置，請定期備份。
      </p>
    </>
  );
}
