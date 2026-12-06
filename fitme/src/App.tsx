import { Heart, Shirt, Sparkles, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import AITryOn, { AIHostSheet, HostChip, useAIHost } from "./components/AITryOn";
import { Favorites, Wardrobe } from "./components/Closet";
import GarmentImport from "./components/GarmentImport";
import { Onboarding, ProfilePage } from "./components/Profile";
import SizeSheet from "./components/SizeSheet";
import TryOnView from "./components/TryOnView";
import { ConfirmHost, Seg, useToast } from "./components/ui";
import * as db from "./lib/db";
import type { BodyPhoto, BodyProfile, Garment, Look, Session } from "./lib/types";
import { layerOf } from "./lib/types";

type Tab = "tryon" | "closet" | "fav" | "me";
const TABS: [Tab, string, typeof Shirt][] = [["tryon", "我的試衣間", Sparkles], ["closet", "我的衣櫃", Shirt], ["fav", "購物收藏", Heart], ["me", "個人身形", UserRound]];

function useDebouncedSave<T>(value: T | undefined, save: (v: T) => Promise<void>, onErr: (e: Error) => void, ms = 400) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current || value === undefined) return void (first.current = false);
    const t = setTimeout(() => save(value).catch(onErr), ms);
    return () => clearTimeout(t);
  }, [value, save, onErr, ms]);
}

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [storeErr, setStoreErr] = useState<string | null>(null);
  const [profile, setProfile] = useState<BodyProfile>();
  const [photo, setPhoto] = useState<BodyPhoto>();
  const [garments, setGarments] = useState<Garment[]>([]);
  const [session, setSession] = useState<Session>({ transforms: {} });
  const [tab, setTab] = useState<Tab>("tryon");
  const [importing, setImporting] = useState<{ kind?: "top" | "bottom"; owned?: boolean } | null>(null);
  const [sizeFor, setSizeFor] = useState<Garment | null>(null);
  const [toastNode, toast] = useToast();
  const [mode, setModeState] = useState<"ai" | "2d">("ai");
  const setMode = (m: "ai" | "2d") => {
    setModeState(m);
    db.kvSet("tryonMode", m).catch(onErr);
  };
  const [hostOpen, setHostOpen] = useState(false);
  const ai = useAIHost();
  const [looks, setLooks] = useState<Look[]>([]);
  const saveLooks = (l: Look[]) => {
    setLooks(l);
    db.saveLooks(l).catch(onErr);
  };
  const onErr = useCallback((e: Error) => setStoreErr(`無法儲存到本機：${e.message}`), []);

  const load = useCallback(async () => {
    try {
      const [p, ph, gs, s, m, lk] = await Promise.all([db.getProfile(), db.getBodyPhoto(), db.listGarments(), db.getSession(), db.kvGet<"ai" | "2d">("tryonMode"), db.getLooks()]);
      if (m) setModeState(m);
      setLooks(lk ?? []);
      setProfile(p);
      setPhoto(ph);
      setGarments(gs);
      setSession(s ?? { transforms: {} });
    } catch (e) {
      setStoreErr(`這個瀏覽器無法使用本機儲存，資料不會保留：${(e as Error).message}`);
    }
    setLoaded(true);
  }, []);
  useEffect(() => void load(), [load]);

  useDebouncedSave(profile, db.saveProfile, onErr);
  useDebouncedSave(session, db.saveSession, onErr, 300);

  const savePhoto = (p: BodyPhoto) => {
    setPhoto(p);
    // 換照片後衣服位置要重新定位
    setSession((s) => ({ ...s, transforms: {} }));
    db.saveBodyPhoto(p).catch(onErr);
  };
  const saveGarment = (g: Garment) => {
    setGarments((gs) => (gs.some((x) => x.id === g.id) ? gs.map((x) => (x.id === g.id ? g : x)) : [...gs, g]));
    db.putGarment(g).catch(onErr);
  };
  const removeGarment = (g: Garment) => {
    setGarments((gs) => gs.filter((x) => x.id !== g.id));
    setSession((s) => ({ ...s, topId: s.topId === g.id ? undefined : s.topId, bottomId: s.bottomId === g.id ? undefined : s.bottomId }));
    db.deleteGarment(g.id).catch(onErr);
  };
  const tryOn = (g: Garment) => {
    const slot = layerOf(g.category);
    setSession((s) => ({ ...s, [slot === "top" ? "topId" : "bottomId"]: g.id, transforms: { ...s.transforms, [slot]: undefined } }));
    setTab("tryon");
  };

  if (!loaded) return <div className="flex h-[100dvh] items-center justify-center text-forest-700">FitMe.</div>;

  const header = (
    <header className="pt-safe px-4 pb-2 pt-4">
      <div className="mx-auto flex max-w-lg items-end justify-between">
        <div>
          <h1 className="text-[28px] font-black leading-none tracking-tight text-forest-800">FitMe.</h1>
          <p className="mt-1 text-xs font-medium tracking-[.2em] text-slate-500">我的口袋試衣間</p>
        </div>
        {profile?.nickname ? <span className="text-sm text-slate-500">嗨，{profile.nickname}</span> : null}
      </div>
    </header>
  );
  const banner = storeErr ? <p role="alert" className="mx-auto mb-3 max-w-lg rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{storeErr}</p> : null;

  if (!profile)
    return (
      <div className="min-h-[100dvh] overflow-x-hidden">
        {header}
        <main className="px-4">
          {banner}
          <p className="mx-auto mb-3 max-w-lg text-sm text-slate-600">先試穿，再下單；買得好看，也買得合身。第一次使用先建立你的身形資料。</p>
          <ConfirmHost />
          <Onboarding onDone={(p, ph) => { setProfile(p); savePhoto(ph); db.saveProfile(p).catch(onErr); }} />
        </main>
      </div>
    );

  return (
    <div className="min-h-[100dvh] overflow-x-hidden pb-24">
      {header}
      <main className="mx-auto max-w-lg px-4">
        {banner}
        {tab === "tryon" ? (
          photo ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <Seg label="試穿模式" value={mode} onChange={setMode} options={[["ai", "AI 生成穿搭"], ["2d", "基礎模式（2D）"]]} />
                </div>
                {mode === "2d" ? <HostChip state={ai.state} /> : null}
              </div>
              {mode === "ai" ? (
                <AITryOn
                  photo={photo}
                  garments={garments.filter((g) => g.category === "tee" || g.category === "pants")}
                  topId={session.topId}
                  bottomId={session.bottomId}
                  ctl={ai}
                  onPick={(g) => setSession((s) => ({ ...s, [layerOf(g.category) === "top" ? "topId" : "bottomId"]: g.id }))}
                  onUnpick={(slot) => setSession((s) => ({ ...s, [slot === "top" ? "topId" : "bottomId"]: undefined }))}
                  onOpenHost={() => setHostOpen(true)}
                  onImport={(kind) => setImporting({ kind })}
                  onPhoto={() => setTab("me")}
                  onSize={setSizeFor}
                  onSaveGarment={saveGarment}
                  toast={toast}
                  onFavorite={(gs, preview) => {
                    gs.forEach((g) => saveGarment({ ...g, fav: { status: g.fav?.status ?? "considering", preview, savedAt: Date.now(), ai: true } }));
                    toast("已把商品與 AI 穿搭照加入購物收藏");
                  }}
                  onSaveLook={(l) => saveLooks([...looks, { ...l, id: db.newId(), createdAt: Date.now() }])}
                />
              ) : (
              <TryOnView
                photo={photo}
                garments={garments.filter((g) => g.category === "tee" || g.category === "pants")}
                session={session}
                onSession={setSession}
                onImport={(kind) => setImporting({ kind })}
                onSize={setSizeFor}
                toast={toast}
                onFavorite={(gs, preview) => {
                  gs.forEach((g) => saveGarment({ ...g, fav: { status: g.fav?.status ?? "considering", preview, savedAt: Date.now() } }));
                  toast("已加入購物收藏");
                }}
              />
              )}
            </div>
          ) : (
            <div className="card space-y-3 text-center">
              <p className="text-sm text-slate-600">還沒有全身照片。先到「個人身形」上傳一張，才能試穿。</p>
              <button className="btn-primary" onClick={() => setTab("me")}>前往上傳</button>
            </div>
          )
        ) : tab === "closet" ? (
          <Wardrobe garments={garments} onAdd={() => setImporting({ owned: true })} onTry={tryOn} onSave={saveGarment} onDelete={removeGarment} />
        ) : tab === "fav" ? (
          <Favorites garments={garments} looks={looks} onDeleteLook={(l) => saveLooks(looks.filter((x) => x.id !== l.id))} onSave={saveGarment} onDelete={removeGarment} onTry={tryOn} />
        ) : (
          <ProfilePage
            profile={profile}
            photo={photo}
            onProfile={setProfile}
            onPhoto={savePhoto}
            onDeletePhoto={() => { setPhoto(undefined); db.deleteBodyPhoto().catch(onErr); toast("已刪除個人照片"); }}
            onExport={db.exportBackup}
            onImport={async (f) => { try { await db.importBackup(f); await load(); toast("已匯入備份"); } catch (e) { setStoreErr((e as Error).message); } }}
            onClearAll={async () => { await db.clearAll().catch(onErr); setProfile(undefined); setPhoto(undefined); setGarments([]); setLooks([]); setSession({ transforms: {} }); setTab("tryon"); }}
          />
        )}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-cream-200 bg-white/95 backdrop-blur" aria-label="主要功能">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {TABS.map(([t, label, Icon]) => (
            <button key={t} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)} className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${tab === t ? "text-forest-700" : "text-slate-400"}`}>
              <Icon className="h-5 w-5" strokeWidth={tab === t ? 2.4 : 1.8} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {importing ? (
        <GarmentImport
          kind={importing.kind}
          owned={importing.owned}
          onClose={() => setImporting(null)}
          onSave={(g) => {
            saveGarment(g);
            setImporting(null);
            if (importing.owned) return toast("已存入衣櫃");
            if (g.category === "tee" || g.category === "pants") tryOn(g);
          }}
        />
      ) : null}
      {sizeFor && profile ? <SizeSheet garment={sizeFor} profile={profile} onClose={() => setSizeFor(null)} onSave={saveGarment} /> : null}
      {hostOpen ? <AIHostSheet ctl={ai} onClose={() => setHostOpen(false)} toast={toast} /> : null}
      {toastNode}
      <ConfirmHost />
    </div>
  );
}
