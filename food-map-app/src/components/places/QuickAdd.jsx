import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ClipboardPaste, Crosshair, ImagePlus, Loader2, MapPin, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { expandMapsLink, geocodeAddress } from "@/lib/server-fns";
import { parsePastedText } from "@/lib/mapsLink";
import { locateAddress, PRECISION_LABEL } from "@/lib/quickLocate";
import { createPlace } from "@/lib/localPlaces";
import { putCover } from "@/lib/photoStore";
import { createScreenshotJob } from "@/lib/screenshotFill";
import { progressLabel } from "@/lib/ocr";
import { isHttpsUrl, isValidLat, isValidLng } from "@/lib/places";
import CategoryPicker from "@/components/places/CategoryPicker";
import { distanceMeters } from "@/lib/distance";
import { normalizeText } from "@/lib/text";
import { useMyLocation } from "@/hooks/useMyLocation";

const CoordPreviewMap = lazy(() => import("@/components/places/CoordPreviewMap"));

function findDuplicate(places, name, spot) {
  const key = normalizeText(name);
  if (!key) return null;
  return (
    places.find((place) => {
      if (normalizeText(place.name) !== key) return false;
      if (!spot || typeof place.lat !== "number") return true;
      const meters = distanceMeters(spot, { lat: place.lat, lng: place.lng });
      return meters != null && meters <= 200;
    }) ?? null
  );
}

// One box for anything: a Google Maps link, an address, or just the name.
// Location comes from the link, the address, GPS, or a long-press on the map.
export default function QuickAdd({ atlas, places = [], initialSpot = null, startWithGps = false, onCancel, onSaved }) {
  const expand = useServerFn(expandMapsLink);
  const geocode = useServerFn(geocodeAddress);
  const { me, locating, error: gpsError, request: requestGps } = useMyLocation();

  const [input, setInput] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState("其他");
  const [sourceUrl, setSourceUrl] = useState("");
  const [spot, setSpot] = useState(initialSpot ? { ...initialSpot, precision: "map" } : null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const nameRef = useRef(null);
  const gpsStarted = useRef(false);
  const fileRef = useRef(null);
  const shotJob = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [shotBusy, setShotBusy] = useState(false);
  const [shotStatus, setShotStatus] = useState("");

  useEffect(() => {
    if (!photo) {
      setPhotoUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(photo);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => () => shotJob.current?.cancel(), []);

  useEffect(() => {
    if (startWithGps && !gpsStarted.current) {
      gpsStarted.current = true;
      requestGps();
    }
  }, [startWithGps, requestGps]);

  useEffect(() => {
    if (me) {
      setSpot({ lat: me.lat, lng: me.lng, precision: "gps" });
      setMessage("");
    }
  }, [me]);

  const region = useMemo(() => {
    if (!spot || !atlas) return null;
    return atlas.locate(spot.lat, spot.lng);
  }, [spot, atlas]);

  const duplicate = useMemo(() => findDuplicate(places, name, spot), [places, name, spot]);

  useEffect(() => {
    setConfirmDuplicate(false);
  }, [duplicate]);

  const analyse = async (raw) => {
    const text = String(raw ?? input).trim();
    if (!text || busy) return;
    setBusy(true);
    setMessage("");

    try {
      const pasted = parsePastedText(text);
      let nextName = pasted.name;
      let nextAddress = pasted.address;
      let found = null;

      if (pasted.url) {
        setSourceUrl(pasted.url);
        const link = await expand({ data: { url: pasted.url } });
        if (link?.ok) {
          nextName = nextName || link.name || "";
          nextAddress = nextAddress || link.address || "";
          if (link.lat != null && link.lng != null) {
            found = { lat: link.lat, lng: link.lng, precision: link.precise ? "google" : "googleArea" };
          }
          if (!nextName) {
            setMessage(`連結裡沒有店名，請手動輸入。（連結內容：${link.resolved ?? ""}）`);
          }
        } else {
          setMessage("這個連結讀不到店家資料，可以改貼地址，或用定位／地圖選點。");
        }
      } else if (pasted.otherUrl && isHttpsUrl(pasted.otherUrl)) {
        setSourceUrl(pasted.otherUrl);
      }

      if (!found && nextAddress && atlas) {
        found = await locateAddress(nextAddress, atlas, geocode);
        if (!found) setMessage("找不到這個地址的位置，可以用定位或在地圖上選點。");
      }

      if (nextName) setName(nextName);
      if (nextAddress) setAddress(nextAddress);
      if (found) {
        setSpot({ lat: found.lat, lng: found.lng, precision: found.precision });
        if (nextName) setMessage("");
      } else if (!pasted.url && !nextAddress && nextName) {
        setMessage("已填入店名。再按「用我現在的位置」，或回地圖長按選點。");
      }

      if (!nextName) requestAnimationFrame(() => nameRef.current?.focus());
    } catch {
      setMessage("查詢失敗，請確認網路後再試一次。");
    } finally {
      setBusy(false);
    }
  };

  // A screenshot only ever fills the address, the phone number and the shop
  // photo. The shop name and everything else on the screen is ignored.
  const handleScreenshot = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || shotBusy) return;

    setShotBusy(true);
    setShotStatus("讀取截圖…");
    setMessage("");
    const job = createScreenshotJob({
      onProgress: (progress) => {
        const percent = Number.isFinite(progress?.progress) ? Math.round(progress.progress * 100) : null;
        setShotStatus(`${progressLabel(progress?.status)}${percent != null ? ` ${percent}%` : ""}`);
      },
    });
    shotJob.current = job;

    try {
      const result = await job.run(file);
      const filled = [];
      if (result.address && !address.trim()) {
        setAddress(result.address);
        filled.push("地址");
        if (!spot && atlas) {
          const found = await locateAddress(result.address, atlas, geocode).catch(() => null);
          if (found) setSpot({ lat: found.lat, lng: found.lng, precision: found.precision });
        }
      }
      if (result.phone && !phone.trim()) {
        setPhone(result.phone);
        filled.push("電話");
      }
      if (result.photo) {
        setPhoto(result.photo);
        filled.push("照片");
      }
      setMessage(
        filled.length
          ? `已從截圖補上：${filled.join("、")}。請確認是否正確。`
          : "截圖裡沒找到地址、電話或照片，可以換一張有店家照片、地址與電話的畫面。",
      );
      if (!name.trim()) requestAnimationFrame(() => nameRef.current?.focus());
    } catch (error) {
      if (error?.message !== "cancelled") setMessage("截圖讀取失敗，請換一張圖片再試。");
    } finally {
      if (shotJob.current === job) shotJob.current = null;
      setShotBusy(false);
      setShotStatus("");
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInput(text);
        analyse(text);
        return;
      }
      setMessage("剪貼簿是空的，先在 Google 地圖按「分享 → 複製」。");
    } catch {
      setMessage("無法讀取剪貼簿，請長按輸入框選「貼上」。");
    }
  };

  const canSave = name.trim().length > 0 && !saving;

  const save = async () => {
    if (!canSave) return;
    if (duplicate && !confirmDuplicate) {
      setConfirmDuplicate(true);
      return;
    }
    setSaving(true);
    try {
      const hasSpot = spot && isValidLat(spot.lat) && isValidLng(spot.lng);
      const record = {
        name: name.trim().slice(0, 120),
        phone: phone.trim().slice(0, 40),
        category,
        address: address.trim().slice(0, 300),
        county_code: region?.county_code ?? "",
        county_name: region?.county_name ?? "",
        town_code: region?.town_code ?? "",
        town_name: region?.town_name ?? "",
        location_status: hasSpot ? "confirmed" : "pending",
        visit_status: "want",
        source_platform: sourceUrl ? "Google 商家" : "其他",
        source_url: isHttpsUrl(sourceUrl) ? sourceUrl : "",
        note: "",
        tags: [],
      };
      if (hasSpot) {
        record.lat = Number(spot.lat.toFixed(6));
        record.lng = Number(spot.lng.toFixed(6));
      }
      const saved = await createPlace(record);
      if (photo && saved?.id) {
        try {
          await putCover(saved.id, photo);
        } catch {
          // The place is saved; only the photo could not be stored on this device.
        }
      }
      onSaved?.(saved);
    } catch {
      setMessage("儲存失敗，請再試一次。");
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-background">
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur">
        <button
          type="button"
          onClick={onCancel}
          className="grid h-10 w-10 place-items-center rounded-full text-foreground"
          aria-label="返回"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display text-base font-bold text-primary">快速新增</h1>
      </header>

      <main className="flex-1 space-y-5 px-4 pb-32 pt-4">
        <section className="space-y-2">
          <label htmlFor="quick-input" className="text-sm font-semibold text-foreground">
            貼上 Google 地圖連結、地址或店名
          </label>
          <textarea
            id="quick-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            rows={3}
            placeholder="例：https://maps.app.goo.gl/…&#10;或：904屏東縣九如鄉成功二街40號"
            className="w-full resize-none rounded-xl border border-input bg-card px-3 py-2 text-base outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={pasteFromClipboard} disabled={busy}>
              <ClipboardPaste className="h-4 w-4" />
              貼上
            </Button>
            <Button type="button" className="h-11 rounded-xl" onClick={() => analyse()} disabled={busy || !input.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span>{busy ? "查詢中…" : "找位置"}</span>
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-xl"
            onClick={requestGps}
            disabled={locating}
          >
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
            <span>{locating ? "定位中…" : "我在這家店（用我現在的位置）"}</span>
          </Button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleScreenshot} />
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-xl"
            onClick={() => fileRef.current?.click()}
            disabled={shotBusy}
          >
            {shotBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            <span>{shotBusy ? shotStatus || "辨識中…" : "加入截圖（只抓地址、電話、照片）"}</span>
          </Button>
          {shotBusy ? (
            <button
              type="button"
              onClick={() => shotJob.current?.cancel()}
              className="w-full text-center text-[12px] text-muted-foreground underline"
            >
              取消辨識
            </button>
          ) : null}
          {gpsError ? <p className="text-[12px] text-[color:var(--map-pin)]">{gpsError}</p> : null}
          {message ? <p className="break-all text-[12px] leading-relaxed text-muted-foreground">{message}</p> : null}
        </section>

        {spot ? (
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[color:var(--map-pin)]" />
              <span>
                {PRECISION_LABEL[spot.precision] ?? "大約位置"}
                {region ? `・${region.county_name}${region.town_name}` : ""}
              </span>
            </div>
            <Suspense fallback={<div className="h-40 w-full animate-pulse rounded-2xl bg-secondary" />}>
              <CoordPreviewMap
                lat={spot.lat}
                lng={spot.lng}
                onMove={(lat, lng) => setSpot({ lat, lng, precision: "map" })}
              />
            </Suspense>
            <p className="text-[11px] text-muted-foreground">大頭針可以拖曳，放到店門口最準。</p>
          </section>
        ) : null}

        {photoUrl ? (
          <section className="space-y-1.5">
            <span className="text-sm font-semibold text-foreground">店家照片</span>
            <div className="relative overflow-hidden rounded-2xl border border-border">
              <img src={photoUrl} alt="店家照片" className="block max-h-56 w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhoto(null)}
                className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white"
                aria-label="移除照片"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">照片只存在這支手機。</p>
          </section>
        ) : null}

        <section className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="quick-name" className="text-sm font-semibold text-foreground">
              店名
            </label>
            <Input
              id="quick-name"
              ref={nameRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="必填"
              className="h-11 rounded-xl bg-card text-base"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="quick-phone" className="text-sm font-semibold text-foreground">
              電話 <span className="font-normal text-muted-foreground">（選填）</span>
            </label>
            <Input
              id="quick-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="h-11 rounded-xl bg-card text-base"
            />
          </div>
          {address ? (
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              <span>{`地址：${address}`}</span>
            </p>
          ) : null}
          <div className="space-y-1.5">
            <span className="text-sm font-semibold text-foreground">分類</span>
            <CategoryPicker value={category} onChange={setCategory} />
          </div>
        </section>

        {duplicate ? (
          <p className="rounded-xl bg-[#FBE6E2] px-3 py-2 text-[12px] leading-relaxed text-[color:var(--map-pin)]">
            <span>
              {confirmDuplicate
                ? `已經有「${duplicate.name}」了。確定要再新增一筆，請再按一次儲存。`
                : `收藏裡已經有「${duplicate.name}」。`}
            </span>
          </p>
        ) : null}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background/95 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] pt-3 backdrop-blur">
        <div className="mx-auto max-w-lg">
          <Button type="button" className="h-12 w-full rounded-xl text-base" onClick={save} disabled={!canSave}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{spot ? "儲存" : "先儲存（位置之後再補）"}</span>
          </Button>
        </div>
      </footer>
    </div>
  );
}
