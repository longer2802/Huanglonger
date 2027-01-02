import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Info, Play, Volume1, Volume2 } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import { TONES, getTonePref, playTone, setTonePref, unlockAudio } from "@/lib/tones";

export const Route = createFileRoute("/_authed/settings/sound")({ head: () => ({ meta: [{ title: "提醒音效｜藥記得" }] }), component: SoundSettings });

function SoundSettings() {
  const [pref, setPref] = useState(null);
  useEffect(() => setPref(getTonePref()), []);
  if (!pref) return <Page title="提醒音效" back />;
  const update = (p) => setPref(setTonePref(p));
  const preview = async (id) => {
    unlockAudio();
    const ok = await playTone({ ...pref, id, repeat: 1 });
    if (!ok && id !== "none") toast.error("這台裝置目前無法播放，請確認手機不是靜音，再點一次試聽");
  };
  return (
    <Page title="提醒音效" back>
      <div className="space-y-4">
        <Card>
          <h2 className="mb-1 text-xl font-bold">選擇提醒鈴聲</h2>
          <p className="mb-3 text-base text-muted-foreground">只套用在這台裝置，每台手機可以選不同的聲音。</p>
          <ul className="space-y-2" role="radiogroup" aria-label="提醒鈴聲">
            {TONES.map((t) => {
              const on = pref.id === t.id;
              return (
                <li key={t.id} className={`flex items-center gap-3 rounded-2xl border p-3 ${on ? "border-primary bg-primary/5 ring-1 ring-primary/30" : "border-border/80 bg-card"}`}>
                  <button type="button" role="radio" aria-checked={on} onClick={() => { update({ id: t.id }); if (t.id !== "none") preview(t.id); }} className="flex min-h-[52px] flex-1 items-center gap-3 text-left">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{on && <Check className="h-4 w-4" />}</span>
                    <span><span className="block text-lg font-bold">{t.name}</span><span className="text-base text-muted-foreground">{t.sub}</span></span>
                  </button>
                  {t.id !== "none" && (
                    <button type="button" onClick={() => preview(t.id)} aria-label={`試聽${t.name}`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                      <Play className="h-5 w-5" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
        {pref.id !== "none" && (
          <Card className="space-y-5">
            <div>
              <label htmlFor="tone-vol" className="mb-2 block text-lg font-bold">音量</label>
              <div className="flex items-center gap-3">
                <Volume1 className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                <input id="tone-vol" type="range" min="0.1" max="1" step="0.1" value={pref.volume} onChange={(e) => update({ volume: e.target.value })} onPointerUp={() => preview(pref.id)} className="h-3 flex-1 accent-[hsl(var(--primary))]" />
                <Volume2 className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">這是 App 內的音量比例，實際大小還是跟著手機音量鍵。</p>
            </div>
            <div>
              <p className="mb-2 text-lg font-bold">重複次數</p>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" aria-pressed={pref.repeat === n} onClick={() => update({ repeat: n })} className={`min-h-[52px] rounded-2xl text-lg font-bold ${pref.repeat === n ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{n} 次</button>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => { unlockAudio(); playTone(pref).then((ok) => !ok && toast.error("目前無法播放，請確認手機不是靜音")); }} className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-primary-foreground">
              <Play className="h-5 w-5" />用目前設定完整試聽
            </button>
          </Card>
        )}
        <Card>
          <h2 className="mb-2 flex items-center gap-2 text-lg font-bold"><Info className="h-5 w-5 text-primary" />什麼時候會響</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-base">
            <li><b>App 開著時</b>：收到吃藥提醒會播放這個鈴聲。</li>
            <li><b>點開通知時</b>：進到「本次用藥」頁面會播放；若手機擋下自動播放，畫面上會出現「播放提醒音」按鈕。</li>
            <li><b>App 完全關閉時</b>：只會有 iPhone 系統的通知聲，網頁 App 無法換成自訂鈴聲。要有系統層級的提醒，請另外使用「加入手機行事曆」。</li>
            <li>手機切到靜音或開啟專注模式時不會響。</li>
          </ul>
        </Card>
      </div>
    </Page>
  );
}
