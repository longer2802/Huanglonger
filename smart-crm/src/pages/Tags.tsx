import { useState } from "react";
import { Plus } from "lucide-react";
import { ErrorBox, Field, GROUP_LABEL, Loading, Modal, PageHeader, Tabs, ask, errToast, toast } from "../components/ui";
import { useLive } from "../lib/hooks";
import { list, save } from "../lib/db";
import { createTag, mergeTags, tagUsage } from "../lib/store";
import type { Tag, TagGroup } from "../lib/types";

const GROUPS: TagGroup[] = ["segment", "need", "interest", "scenario", "custom"];

export default function Tags() {
  const { data, error } = useLive(async () => {
    const [tags, customers, products] = await Promise.all([list("tags"), list("customers"), list("products")]);
    const usage = new Map(tags.map((t) => [t.id, tagUsage(t.id, customers, products)]));
    return { tags, usage };
  });
  const [g, setG] = useState<TagGroup>("segment");
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<Tag | null>(null);
  const [merge, setMerge] = useState<Tag | null>(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const rows = data.tags.filter((t) => t.group === g).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "zh-Hant"));
  return (
    <>
      <PageHeader title="標籤管理" sub="客戶與商品共用同一套標籤，推薦引擎依此比對" />
      <Tabs tabs={GROUPS.map((x) => ({ id: x, label: GROUP_LABEL[x], count: data.tags.filter((t) => t.group === x && t.active).length }))} value={g} onChange={setG} />
      <form
        className="inline"
        style={{ marginBottom: 12 }}
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await createTag(name, g);
            setName("");
            toast("已新增標籤");
          } catch (err) {
            errToast(err);
          }
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`新增${GROUP_LABEL[g]}標籤`} aria-label="新標籤名稱" style={{ flex: 1 }} maxLength={30} />
        <button className="btn btn-primary" disabled={!name.trim()}>
          <Plus size={16} /> 新增
        </button>
      </form>
      <div className="list">
        {rows.map((t) => {
          const u = data.usage.get(t.id)!;
          return (
            <div key={t.id} className="item" style={{ cursor: "default", opacity: t.active ? 1 : 0.6 }}>
              <div className="row-main">
                <b>{t.name}</b>
                <div className="meta">
                  客戶 {u.customers}・商品 {u.products}
                  {!t.active && (t.mergedInto ? `・已合併到「${data.tags.find((x) => x.id === t.mergedInto)?.name ?? "?"}」` : "・已停用")}
                </div>
              </div>
              <button className="btn btn-sm" onClick={() => setEdit(t)}>
                改名
              </button>
              {t.active && (
                <button className="btn btn-sm" onClick={() => setMerge(t)}>
                  合併
                </button>
              )}
              <button
                className="btn btn-sm btn-ghost"
                onClick={async () => {
                  if (t.active && !(await ask({ title: "停用標籤", message: `停用「${t.name}」後，新資料不能再選它，推薦引擎也不再比對它；已套用的資料會保留，隨時可以重新啟用。`, confirmText: "停用" }))) return;
                  await save("tags", { ...t, active: !t.active, mergedInto: t.active ? t.mergedInto : null });
                  toast(t.active ? "已停用" : "已重新啟用");
                }}
              >
                {t.active ? "停用" : "啟用"}
              </button>
            </div>
          );
        })}
      </div>
      {edit && <RenameDialog tag={edit} tags={data.tags} onClose={() => setEdit(null)} />}
      {merge && <MergeDialog tag={merge} tags={data.tags.filter((x) => x.active && x.id !== merge.id)} onClose={() => setMerge(null)} />}
    </>
  );
}

function RenameDialog({ tag, tags, onClose }: { tag: Tag; tags: Tag[]; onClose: () => void }) {
  const [n, setN] = useState(tag.name);
  return (
    <Modal
      title="修改標籤名稱"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            onClick={async () => {
              const v = n.trim();
              if (!v) return errToast("請輸入名稱");
              if (tags.some((t) => t.id !== tag.id && t.group === tag.group && t.name === v)) return errToast("已有同名標籤，請改用「合併」");
              await save("tags", { ...tag, name: v });
              toast("已修改");
              onClose();
            }}
          >
            儲存
          </button>
        </>
      }
    >
      <Field label="名稱">
        <input value={n} onChange={(e) => setN(e.target.value)} maxLength={30} />
      </Field>
      <p className="small muted">改名後，所有使用這個標籤的客戶與商品都會一起更新。</p>
    </Modal>
  );
}

function MergeDialog({ tag, tags, onClose }: { tag: Tag; tags: Tag[]; onClose: () => void }) {
  const [to, setTo] = useState("");
  return (
    <Modal
      title={`合併「${tag.name}」`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            disabled={!to}
            onClick={async () => {
              try {
                await mergeTags(tag.id, to);
                toast("已合併");
                onClose();
              } catch (e) {
                errToast(e);
              }
            }}
          >
            合併
          </button>
        </>
      }
    >
      <Field label="合併到" hint="所有客戶、商品上的這個標籤都會換成目標標籤，原標籤會停用">
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">請選擇</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}（{GROUP_LABEL[t.group]}）
            </option>
          ))}
        </select>
      </Field>
    </Modal>
  );
}
