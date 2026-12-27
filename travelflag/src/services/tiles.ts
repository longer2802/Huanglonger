/**
 * TileProvider：地圖圖資來源集中在這裡，之後要換成自架 PMTiles 或其他免費來源只改這個檔案。
 * 預設 OpenFreeMap（免費、免金鑰、允許商業使用、需標示 OpenStreetMap 版權）。
 * 不使用 OpenStreetMap 官方 tile.openstreetmap.org 圖磚伺服器，也不預先下載圖磚。
 */
export interface TileProvider {
  id: string
  name: string
  style: string
  attribution: string
  terms: string
}

export const PROVIDERS: TileProvider[] = [
  {
    id: 'openfreemap-liberty',
    name: 'OpenFreeMap Liberty',
    style: 'https://tiles.openfreemap.org/styles/liberty',
    attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors',
    terms: 'https://openfreemap.org/',
  },
  {
    id: 'openfreemap-positron',
    name: 'OpenFreeMap Positron',
    style: 'https://tiles.openfreemap.org/styles/positron',
    attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors',
    terms: 'https://openfreemap.org/',
  },
]

export const provider = () => PROVIDERS[0]

/** 偵測 WebGL（MapLibre 需要 WebGL2 或 WebGL1） */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
