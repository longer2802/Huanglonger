/**
 * 開發者 GPS 模擬：只在 VITE_DEV_SIM=1（或開發模式）時可用。
 * 座標取自各景點的維基百科條目座標（小數點後 4～6 位），模擬後仍然向真實 API 查詢景點。
 */
export const SIM_ENABLED = import.meta.env.DEV || import.meta.env.VITE_DEV_SIM === '1'

export interface SimSpot {
  name: string
  region: '台灣' | '日本' | '其他國家'
  lat: number
  lon: number
}

export const SIM_SPOTS: SimSpot[] = [
  { name: '台北101', region: '台灣', lat: 25.033611, lon: 121.565 },
  { name: '台南赤崁樓', region: '台灣', lat: 22.997528, lon: 120.202472 },
  { name: '高雄龍虎塔', region: '台灣', lat: 22.68075, lon: 120.295333 },
  { name: '屏東鵝鑾鼻燈塔', region: '台灣', lat: 21.902222, lon: 120.852778 },
  { name: '屏東勝利星村', region: '台灣', lat: 22.673889, lon: 120.493056 },
  { name: '東京鐵塔', region: '日本', lat: 35.658581, lon: 139.745433 },
  { name: '淺草寺', region: '日本', lat: 35.714722, lon: 139.796667 },
  { name: '京都清水寺', region: '日本', lat: 34.994856, lon: 135.785046 },
  { name: '大阪城', region: '日本', lat: 34.687315, lon: 135.526201 },
  { name: '富士山', region: '日本', lat: 35.360556, lon: 138.727778 },
  { name: '巴黎艾菲爾鐵塔', region: '其他國家', lat: 48.858222, lon: 2.2945 },
  { name: '紐約自由女神像', region: '其他國家', lat: 40.689167, lon: -74.044444 },
  { name: '羅馬競技場', region: '其他國家', lat: 41.890278, lon: 12.492222 },
  { name: '韓國景福宮', region: '其他國家', lat: 37.579617, lon: 126.977041 },
  { name: '泰國大皇宮', region: '其他國家', lat: 13.75, lon: 100.491111 },
]
