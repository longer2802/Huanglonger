import { useEffect, useRef, useState } from "react";
import { normName } from "./market.js";

// OpenStreetMap 行政區行情地圖（Leaflet + 鄉鎮市區界線）。
// Leaflet 與界線檔都在瀏覽器端從公開 CDN 載入，不經伺服器（SSR 時不執行）。
const LEAFLET_VER = "1.9.4";
const CDNS = ["https://cdn.jsdelivr.net/npm/", "https://unpkg.com/"];
const ATLAS = "taiwan-atlas@2021.9.20/towns-10t.json";

const loadScript = (src) => new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = src; s.async = true; s.onload = ok; s.onerror = () => no(new Error("load " + src));
  document.head.appendChild(s);
});
const loadCss = (href) => {
  if (document.querySelector(`link[data-hr="${href}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = href; l.dataset.hr = href;
  document.head.appendChild(l);
};

let leafletP = null;
export function loadLeaflet() {
  if (window.L?.map) return Promise.resolve(window.L);
  if (!leafletP) leafletP = (async () => {
    for (const c of CDNS) {
      try {
        loadCss(`${c}leaflet@${LEAFLET_VER}/dist/leaflet.css`);
        await loadScript(`${c}leaflet@${LEAFLET_VER}/dist/leaflet.js`);
        if (window.L?.map) return window.L;
      } catch { /* 換下一個 CDN */ }
    }
    leafletP = null;
    throw new Error("無法載入地圖元件（Leaflet）");
  })();
  return leafletP;
}

let townsP = null;
export function loadTowns() {
  if (!townsP) townsP = (async () => {
    for (const c of CDNS) {
      try {
        const r = await fetch(c + ATLAS);
        if (r.ok) return topoFeatures(await r.json(), "towns");
      } catch { /* 換下一個 CDN */ }
    }
    townsP = null;
    throw new Error("無法載入行政區界線");
  })();
  return townsP;
}

// TopoJSON → GeoJSON features（支援量化座標與 Polygon / MultiPolygon）
export function topoFeatures(topo, name) {
  const tf = topo.transform;
  const arcs = topo.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map((p) => {
      if (!tf) return [p[0], p[1]];
      x += p[0]; y += p[1];
      return [x * tf.scale[0] + tf.translate[0], y * tf.scale[1] + tf.translate[1]];
    });
  });
  const ring = (ids) => {
    const out = [];
    for (const i of ids) {
      const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
      a.forEach((p, k) => { if (k > 0 || out.length === 0) out.push(p); });
    }
    return out;
  };
  return topo.objects[name].geometries.filter((g) => g.arcs).map((g) => ({
    type: "Feature",
    properties: g.properties || {},
    geometry: g.type === "Polygon"
      ? { type: "Polygon", coordinates: g.arcs.map(ring) }
      : { type: "MultiPolygon", coordinates: g.arcs.map((poly) => poly.map(ring)) },
  }));
}

export const PALETTE = ["#fef3c7", "#fcd34d", "#f59e0b", "#ea580c", "#9a3412"];
// 依該縣市各區中位數的分位數切 5 級
export function breaks(values) {
  const v = values.filter((x) => x > 0).sort((a, b) => a - b);
  if (!v.length) return [];
  return [0.2, 0.4, 0.6, 0.8].map((q) => v[Math.min(v.length - 1, Math.floor(q * v.length))]);
}
export const colorFor = (val, br) => (val > 0 ? PALETTE[br.filter((b) => val >= b).length] : "#cbd5e1");
const wanPing = (v) => (v > 0 ? (v / 10000).toFixed(1) + " 萬" : "無資料");

// rows: [{ district, unitP50, samples }]；某些縣市（新竹市、嘉義市）官方資料只標示到市，整市共用一筆
export function MarketMap({ county, rows, selected, onPick }) {
  const box = useRef(null);
  const st = useRef({});
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let dead = false;
    Promise.all([loadLeaflet(), loadTowns()]).then(([L, towns]) => {
      if (dead || !box.current) return;
      const map = L.map(box.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, zoomSnap: 0.25 });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 貢獻者',
      }).addTo(map);
      map.setView([23.7, 121], 7);
      st.current = { L, map, towns };
      setReady(true);
    }).catch((e) => !dead && setErr(e.message || String(e)));
    return () => { dead = true; st.current.map?.remove(); st.current = {}; };
  }, []);

  useEffect(() => {
    const { L, map, towns } = st.current;
    if (!ready || !L) return;
    st.current.layer?.remove();
    const byD = new Map(rows.map((r) => [r.district, r]));
    const whole = rows.length === 1 && rows[0].district === county ? rows[0] : null;
    const feats = towns.filter((f) => normName(f.properties.COUNTYNAME) === county);
    const br = breaks(rows.map((r) => r.unitP50));
    const layer = L.geoJSON({ type: "FeatureCollection", features: feats }, {
      style: (f) => {
        const d = normName(f.properties.TOWNNAME);
        const r = whole || byD.get(d);
        return { color: d === selected ? "#1d4ed8" : "#475569", weight: d === selected ? 3 : 1, fillOpacity: 0.72, fillColor: colorFor(r?.unitP50, br) };
      },
      onEachFeature: (f, lyr) => {
        const d = normName(f.properties.TOWNNAME);
        const r = whole || byD.get(d);
        lyr.bindTooltip(`${d.length > 2 ? d.replace(/[區鄉鎮市]$/, "") : d}<br><b>${r?.unitP50 > 0 ? (r.unitP50 / 10000).toFixed(1) : "—"}</b>`, { permanent: true, direction: "center", className: "hr-maplabel" + (r && r.samples < 10 ? " few" : "") });
        lyr.on("click", () => onPick && onPick(d));
      },
    }).addTo(map);
    st.current.layer = layer;
    // 選了行政區就自動放大到該區，否則顯示整個縣市
    const target = [];
    if (selected) layer.eachLayer((l) => { if (normName(l.feature.properties.TOWNNAME) === selected) target.push(l); });
    if (target.length) map.fitBounds(L.featureGroup(target).getBounds(), { padding: [16, 16], maxZoom: 14 });
    else if (feats.length) map.fitBounds(layer.getBounds(), { padding: [4, 4] });
  }, [ready, county, rows, selected]);

  return (
    <div className="hr-mapwrap">
      <div ref={box} className="hr-map" data-testid="market-map" />
      <div className="hr-map-unit">標籤數字＝每坪單價中位數（萬元）</div>
      {!ready && !err && <div className="hr-map-msg">地圖載入中…</div>}
      {err && <div className="hr-map-msg warn">{err}。下方表格仍可查看各區中位數。</div>}
    </div>
  );
}

export function MapLegend({ rows }) {
  const br = breaks(rows.map((r) => r.unitP50));
  if (!br.length) return null;
  const edges = [null, ...br, null];
  return (
    <div className="hr-legend">
      {PALETTE.map((c, i) => (
        <span key={c}><i style={{ background: c }} />{i === 0 ? `< ${wanPing(edges[1])}` : i === 4 ? `≥ ${wanPing(edges[4])}` : `${wanPing(edges[i])}～`}</span>
      ))}
      <span><i style={{ background: "#cbd5e1" }} />無資料</span>
    </div>
  );
}
