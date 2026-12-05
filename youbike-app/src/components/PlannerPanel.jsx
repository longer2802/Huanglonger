import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Map as MapIcon, Play, Route, X } from "lucide-react";
import NetworkFilter from "@/components/NetworkFilter";
import RoutePointsEditor from "@/components/RoutePointsEditor";
import LocationSuggestions from "@/components/LocationSuggestions";
import TripSummary from "@/components/TripSummary";
import AvailabilityStats from "@/components/AvailabilityStats";
import CityCounts from "@/components/CityCounts";
import CityStationList from "@/components/CityStationList";
import { Button } from "@/components/ui/button";
import { geocodeAddress } from "@/lib/server-fns";
import { geocodeQuery } from "@/lib/youbike-core";
import { pointLabel, stationValue } from "@/lib/youbike";

function formatTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("zh-TW", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Taipei",
    });
  } catch {
    return "";
  }
}

// 台／臺 視為相同，並忽略「YouBike2.0_」前綴
const norm = (text) => String(text || "").toLowerCase().replace(/臺/g, "台");

// 用座標（沒有座標時用文字）辨識一個起點／終點有沒有被換掉
const pointKey = (value) => (value?.lat != null ? `${value.lat},${value.lng}` : `text:${value?.label ?? ""}`);

export default function PlannerPanel({
  filter,
  onFilterChange,
  stations,
  stationsLoading,
  stationsError,
  onRefresh,
  fetchedAt,
  points,
  onTextChange,
  onSelectValue,
  onAddVia,
  onRemovePoint,
  onReverse,
  onUseMyLocation,
  onPickFromMap,
  trip,
  onPlan,
  planning,
  planError,
  stats,
  cities,
  selectedCity,
  onSelectCity,
  onShowStation,
  onStartRide,
  checkingStart,
  onShowMap,
  routeName,
  onRouteNameChange,
  routeNamePlaceholder,
}) {
  const geocode = useServerFn(geocodeAddress);
  const [activeField, setActiveField] = useState(null);
  const [addressResults, setAddressResults] = useState([]);
  const [addressError, setAddressError] = useState(null);
  const [geocoding, setGeocoding] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [pickerCity, setPickerCity] = useState("");
  const [viaNotice, setViaNotice] = useState("");
  const comboRef = useRef(null);
  const plannedRef = useRef(null);

  // 記住「上一次規劃」用的起終點與中繼點
  useEffect(() => {
    if (!trip) return;
    plannedRef.current =
      points.length > 2
        ? {
            start: pointKey(points[0].value),
            end: pointKey(points[points.length - 1].value),
            viaIds: points.slice(1, -1).map((point) => point.id),
          }
        : null;
  }, [trip, points]);

  // 規劃過後改了起點或終點：上一條路線的中繼點不再適用，直接移除並明確告知，
  // 避免被偷偷帶進新路線（反轉順序則保留）
  useEffect(() => {
    const planned = plannedRef.current;
    if (!planned || points.length <= 2) return;
    const start = pointKey(points[0].value);
    const end = pointKey(points[points.length - 1].value);
    if (start === planned.start && end === planned.end) return;
    if (start === planned.end && end === planned.start) return;
    plannedRef.current = null;
    const stale = points
      .map((point, index) => ({ point, index }))
      .filter(({ point, index }) => index > 0 && index < points.length - 1 && planned.viaIds.includes(point.id));
    if (!stale.length) return;
    setViaNotice(
      `起點或終點已更改，已移除上一條路線的中繼點：${stale
        .map(({ point }) => point.value?.label || "未命名")
        .join("、")}。需要的話請重新新增。`
    );
    // 由後往前移除，前面的索引才不會位移
    stale.reverse().forEach(({ index }) => onRemovePoint(index));
  }, [points, onRemovePoint]);

  const { stationMatches, totalMatches } = useMemo(() => {
    const pool = pickerCity ? stations.filter((station) => station.city === pickerCity) : stations;
    const keyword = norm(searchTerm.trim()).replace(/^youbike\s*2\.0_?/, "");
    const bikesOf = (station) => station.bikes + station.ebikes;

    if (!keyword) {
      const sorted = [...pool].sort((a, b) => bikesOf(b) - bikesOf(a));
      return { stationMatches: sorted.slice(0, 50), totalMatches: pool.length };
    }

    const terms = keyword.split(/\s+/).filter(Boolean);
    const matches = pool.filter((station) => {
      const haystack = norm(`${station.name} ${station.district} ${station.address} ${station.city}`);
      return terms.every((term) => haystack.includes(term));
    });
    const nameOf = (station) => norm(station.name).replace(/^youbike2\.0_/, "");
    const rank = (station) =>
      nameOf(station).startsWith(terms[0]) ? 0 : nameOf(station).includes(terms[0]) ? 1 : 2;
    matches.sort((a, b) => rank(a) - rank(b) || bikesOf(b) - bikesOf(a));
    return { stationMatches: matches.slice(0, 50), totalMatches: matches.length };
  }, [stations, searchTerm, pickerCity]);

  const closeSuggestions = useCallback(() => {
    setActiveField(null);
    setAddressResults([]);
    setAddressError(null);
    setSearchTerm("");
  }, []);

  const activateField = (index) => {
    if (activeField !== index) setPickerCity(selectedCity || "");
    setActiveField(index);
    setAddressResults([]);
    setAddressError(null);
    setSearchTerm("");
  };

  useEffect(() => {
    if (activeField == null) return undefined;
    const handlePointerDown = (event) => {
      if (comboRef.current && !comboRef.current.contains(event.target)) closeSuggestions();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [activeField, closeSuggestions]);

  // 中繼點被移除時，關閉已不存在欄位的清單
  useEffect(() => {
    if (activeField != null && activeField >= points.length) closeSuggestions();
  }, [points.length, activeField, closeSuggestions]);

  const selectStation = (station) => {
    onSelectValue(activeField, stationValue(station));
    closeSuggestions();
  };

  const selectAddress = (result) => {
    onSelectValue(activeField, {
      label: result.label,
      station: null,
      lat: result.lat,
      lng: result.lng,
      kind: "address",
    });
    closeSuggestions();
  };

  const handleGeocode = async () => {
    const keyword = searchTerm.trim();
    if (keyword.length < 2) return;
    if (keyword.length > 120) {
      setAddressError("地址太長，請縮短關鍵字。");
      return;
    }
    setGeocoding(true);
    setAddressError(null);
    setAddressResults([]);
    try {
      let result;
      try {
        result = { results: await geocodeQuery(keyword), error: null };
      } catch {
        result = await geocode({ data: { query: keyword } });
      }
      if (result?.error) {
        setAddressError(result.error);
        return;
      }
      const results = result?.results || [];
      setAddressResults(results);
      if (!results.length) setAddressError("找不到這個地址，請換個關鍵字。");
    } catch (error) {
      setAddressError(error?.message || "地址搜尋失敗。");
    } finally {
      setGeocoding(false);
    }
  };

  const ready = points.every((point) => point.value?.lat);
  const canPlan = ready && !planning;
  const vias = points.slice(1, -1);

  return (
    <div className="space-y-3">
      <NetworkFilter value={filter} onChange={onFilterChange} />

      <label className="block rounded-2xl border border-border bg-card px-3 py-2">
        <span className="text-[10px] font-medium text-muted-foreground">路線名稱（完成後會存入活動紀錄）</span>
        <input
          value={routeName}
          onChange={(event) => onRouteNameChange(event.target.value.slice(0, 40))}
          placeholder={`未填寫時自動命名為「${routeNamePlaceholder}」`}
          className="block h-7 w-full bg-transparent text-sm font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground"
        />
      </label>

      <div ref={comboRef}>
        <RoutePointsEditor
          points={points}
          activeIndex={activeField}
          onFocus={activateField}
          onTextChange={(index, text) => {
            if (activeField !== index) activateField(index);
            setSearchTerm(text);
            onTextChange(index, text);
          }}
          onToggleList={(index) => (activeField === index ? closeSuggestions() : activateField(index))}
          onPickFromMap={(index) => {
            const city = activeField === index ? pickerCity : selectedCity;
            closeSuggestions();
            onPickFromMap(index, city || null);
          }}
          onRemove={(index) => {
            closeSuggestions();
            onRemovePoint(index);
          }}
          onAddVia={() => {
            closeSuggestions();
            setViaNotice("");
            onAddVia();
          }}
          onReverse={() => {
            closeSuggestions();
            onReverse();
          }}
          onUseMyLocation={() => {
            closeSuggestions();
            onUseMyLocation();
          }}
          renderSuggestions={() => (
            <LocationSuggestions
              query={searchTerm}
              fieldLabel={pointLabel(activeField, points.length)}
              stationMatches={stationMatches}
              addressResults={addressResults}
              geocoding={geocoding}
              addressError={addressError}
              onSelectStation={selectStation}
              onSelectAddress={selectAddress}
              onGeocode={handleGeocode}
              onClose={closeSuggestions}
              cities={cities}
              pickerCity={pickerCity}
              onPickerCityChange={setPickerCity}
              totalMatches={totalMatches}
              onPickFromMap={() => {
                const index = activeField;
                const city = pickerCity;
                closeSuggestions();
                onPickFromMap(index, city || null);
              }}
            />
          )}
        />

      </div>

      {viaNotice && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl bg-brand/15 px-3 py-2 text-[11px] leading-relaxed text-foreground"
        >
          <span className="flex-1">{viaNotice}</span>
          <button
            type="button"
            onClick={() => setViaNotice("")}
            aria-label="關閉提示"
            className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-secondary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </p>
      )}

      {/* 規劃前清楚列出會經過的中繼點，每一個都能直接移除 */}
      {vias.length > 0 && (
        <div data-via-summary className="rounded-xl border border-brand/60 bg-brand/10 px-3 py-2">
          <p className="text-[11px] font-semibold">這次規劃會經過 {vias.length} 個中繼點</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {vias.map((point, i) => (
              <span
                key={point.id}
                className="flex max-w-full items-center gap-1 rounded-full border border-border bg-card py-0.5 pl-2.5 pr-0.5 text-[11px]"
              >
                <span className="truncate">
                  {i + 1}. {point.value?.label || "（尚未選擇）"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    closeSuggestions();
                    onRemovePoint(i + 1);
                  }}
                  aria-label={`移除中繼點 ${i + 1}`}
                  className="flex shrink-0 items-center gap-0.5 rounded-full px-2 py-1 font-medium text-destructive hover:bg-destructive/10"
                >
                  <X className="h-3 w-3" />
                  移除
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <Button
        type="button"
        onClick={() => {
          closeSuggestions();
          setViaNotice("");
          onPlan();
        }}
        disabled={!canPlan}
        className="h-11 w-full rounded-xl bg-brand text-foreground hover:bg-brand-active disabled:opacity-50"
      >
        {planning ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Route className="mr-1.5 h-4 w-4" />}
        {planning ? "規劃中…" : trip ? "重新規劃路線" : "規劃路線"}
      </Button>

      <p className="px-1 text-[10px] leading-relaxed text-muted-foreground">
        📍 起點就是你現在的位置（300 公尺內）時，按下規劃會直接開始騎乘；人不在起點則顯示路線預覽。
      </p>

      {!ready && (
        <p className="px-1 text-[10px] text-muted-foreground">
          用「選站」從清單挑選，或按「地圖」直接在地圖上點站點；起終點也可輸入地址，系統會自動找最近的站點。
        </p>
      )}

      {planError && (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 text-[11px] leading-relaxed text-destructive">{planError}</p>
      )}

      {stationsError && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-destructive/10 px-3 py-2">
          <p className="text-[11px] text-destructive">{stationsError}</p>
          <Button type="button" variant="outline" size="sm" onClick={onRefresh} className="h-7 rounded-lg text-[10px]">
            重試
          </Button>
        </div>
      )}

      {trip && (
        <div className="space-y-2.5 rounded-2xl border-2 border-route-bike/40 bg-route-bike/5 p-3">
          <p className="text-xs leading-relaxed">
            <span className="font-semibold text-route-bike">預覽路線</span>
            <span className="block text-[10px] text-muted-foreground">
              你目前不在起點。到了起點後按「抵達起點後開始」，會用手機 GPS（免費）開始計時並記錄路線。
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={onShowMap} className="h-11 rounded-xl text-xs">
              <MapIcon className="mr-1 h-4 w-4" />
              在地圖上預覽
            </Button>
            <Button
              type="button"
              onClick={onStartRide}
              disabled={checkingStart}
              className="h-11 rounded-xl bg-station-available px-2 text-xs font-semibold text-white hover:bg-station-available/90"
            >
              <Play className="mr-1 h-4 w-4 fill-current" />
              {checkingStart ? "確認位置中…" : "抵達起點後開始"}
            </Button>
          </div>
        </div>
      )}

      <TripSummary trip={trip} />
      <AvailabilityStats stats={stats} loading={stationsLoading} />
      <CityCounts cities={cities} selectedCity={selectedCity} onSelect={onSelectCity} loading={stationsLoading} />
      {selectedCity && (
        <CityStationList key={selectedCity} city={selectedCity} stations={stations} onSelectStation={onShowStation} />
      )}

      <p className="px-1 text-[10px] leading-relaxed text-muted-foreground">
        站點資料每分鐘更新；路線距離與時間由免費開放的 OSRM 依 OpenStreetMap 路網估算（免金鑰、無 Google Maps 費用），不含借還車時間。
        {fetchedAt ? ` 更新於 ${formatTime(fetchedAt)}` : ""}
      </p>
      <p className="px-1 text-[9px] text-muted-foreground/80">地圖與路網 © OpenStreetMap contributors</p>
    </div>
  );
}
