/** 裝潢風格與材質庫 */
import type { StyleSettings } from "./types";

export const MATERIALS: { key: string; name: string; kind: "floor" | "wall" | "surface" | "any" }[] = [
  { key: "wood-light", name: "淺木紋", kind: "any" },
  { key: "wood-dark", name: "深木紋", kind: "any" },
  { key: "concrete", name: "水泥", kind: "any" },
  { key: "tile-white", name: "白色磁磚", kind: "any" },
  { key: "tile-retro", name: "復古磁磚", kind: "any" },
  { key: "marble", name: "大理石", kind: "any" },
  { key: "steel", name: "不鏽鋼", kind: "surface" },
  { key: "metal-matte", name: "霧面金屬", kind: "surface" },
  { key: "glass", name: "透明玻璃", kind: "surface" },
  { key: "glass-frost", name: "磨砂玻璃", kind: "surface" },
  { key: "fabric", name: "布料", kind: "surface" },
  { key: "paint", name: "純色烤漆", kind: "any" },
];
export const matName = (k?: string) => MATERIALS.find((m) => m.key === k)?.name ?? "預設";

const base = (o: Partial<StyleSettings> & { key: string }): StyleSettings => ({
  floorMat: "wood-light",
  floorColor: "#d8c3a0",
  wallMat: "paint",
  wallColor: "#f4efe6",
  woodColor: "#c5a47e",
  furnColor: "#c5a47e",
  counterMat: "wood-light",
  metal: "steel",
  glassOpacity: 0.28,
  brightness: 1,
  temp: 4000,
  ceiling: false,
  ...o,
});

export const STYLES: { key: string; name: string; desc: string; s: StyleSettings }[] = [
  { key: "nordic", name: "北歐簡約風", desc: "白牆、淺木、灰綠點綴", s: base({ key: "nordic", floorMat: "wood-light", floorColor: "#e2d3b8", wallColor: "#f6f5f1", woodColor: "#d9c2a0", furnColor: "#e8dccb", temp: 4300 }) },
  { key: "muji", name: "日系無印風", desc: "米白、原木、低彩度", s: base({ key: "muji", floorMat: "wood-light", floorColor: "#cdb38d", wallColor: "#efe9dd", woodColor: "#caa97c", furnColor: "#d2b892", temp: 3800 }) },
  { key: "cream", name: "奶油暖色風", desc: "奶油白、圓潤、暖光", s: base({ key: "cream", floorMat: "tile-white", floorColor: "#efe4d2", wallColor: "#f8efe0", woodColor: "#e2c9a3", furnColor: "#f1e2c8", counterMat: "paint", temp: 3300 }) },
  { key: "industrial", name: "工業風", desc: "水泥、黑鐵、深木", s: base({ key: "industrial", floorMat: "concrete", floorColor: "#9a9a96", wallColor: "#bdbab4", wallMat: "concrete", woodColor: "#6e4f36", furnColor: "#5b4433", counterMat: "wood-dark", metal: "metal-matte", temp: 3200 }) },
  { key: "forest", name: "森林自然風", desc: "木質、森林綠、植栽", s: base({ key: "forest", floorMat: "wood-light", floorColor: "#c9a57a", wallColor: "#f3eee2", woodColor: "#b98d5f", furnColor: "#c5a47e", counterMat: "wood-light", temp: 3600 }) },
  { key: "korean", name: "韓系咖啡廳風", desc: "白色、奶茶色、大理石", s: base({ key: "korean", floorMat: "tile-white", floorColor: "#ece8e2", wallColor: "#faf8f4", woodColor: "#d8c4ab", furnColor: "#e9ddcf", counterMat: "marble", temp: 4000 }) },
  { key: "retro", name: "台式復古風", desc: "復古磁磚、木頭、綠色", s: base({ key: "retro", floorMat: "tile-retro", floorColor: "#d9cdb7", wallColor: "#eee5d3", woodColor: "#8f5f3a", furnColor: "#a8754a", counterMat: "tile-retro", temp: 3000 }) },
  { key: "mono", name: "現代黑白風", desc: "黑白對比、霧面金屬", s: base({ key: "mono", floorMat: "tile-white", floorColor: "#e9e9e7", wallColor: "#fafafa", woodColor: "#2c2c2c", furnColor: "#303030", counterMat: "paint", metal: "metal-matte", temp: 4800 }) },
  { key: "artsy", name: "木質文青風", desc: "深淺木、暖光、書架感", s: base({ key: "artsy", floorMat: "wood-dark", floorColor: "#8b6748", wallColor: "#f1eadf", woodColor: "#a07a55", furnColor: "#9b7450", counterMat: "wood-dark", temp: 3100 }) },
  { key: "brand", name: "自訂品牌風格", desc: "依品牌主色、輔助色", s: base({ key: "brand" }) },
];

export const styleByKey = (k: string) => STYLES.find((s) => s.key === k) ?? STYLES[4];
