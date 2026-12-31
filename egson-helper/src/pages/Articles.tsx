import { useEffect, useState } from "react";
import { Pin } from "lucide-react";
import type { Me } from "../App";
import { api } from "../api";
import { Page, Spinner, ErrorBox } from "../ui";

type A = { id: string; title: string; body: string; pinned: boolean; updated_at: string };
export const CAT = { rules: "制度規範", rewards: "獎勵活動" } as const;

export default function Articles({ category }: { me: Me; category: "rules" | "rewards" }) {
  const [list, setList] = useState<A[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    api<A[]>("listArticles", { category }).then((l) => { setList(l); if (l.length === 1) setOpen(l[0].id); }).catch((e) => setErr(e.message));
  }, [category]);
  return (
    <Page title={CAT[category]}>
      {err && <ErrorBox text={err} />}
      {!list ? !err && <Spinner /> : list.length === 0 ? (
        <div className="card text-center text-[var(--mute)]">店長還沒有發布{CAT[category]}內容</div>
      ) : list.map((a) => (
        <div key={a.id} className="card">
          <button className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(open === a.id ? null : a.id)}>
            {a.pinned && <Pin size={16} className="text-[var(--accent)]" />}
            <span className="flex-1 font-bold">{a.title}</span>
            <span className="text-xs text-[var(--mute)]">{new Date(a.updated_at).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" })}</span>
          </button>
          {/* 純文字顯示，不解析 HTML */}
          {open === a.id && <div className="mt-3 whitespace-pre-wrap border-t border-[var(--line)] pt-3 leading-relaxed">{a.body}</div>}
        </div>
      ))}
    </Page>
  );
}
