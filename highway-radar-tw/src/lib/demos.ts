import type { NamedPlace } from './store'

/** 示範行程：只預填起終點座標，路況一律重新分析 */
export const PLACES = {
  jiuru: { name: '屏東九如', lat: 22.7397, lon: 120.4877 },
  taipeiCityHall: { name: '台北市政府', lat: 25.0375, lon: 121.5637 },
  kaohsiung: { name: '高雄車站', lat: 22.6394, lon: 120.3025 },
  zuoying: { name: '高雄左營', lat: 22.6871, lon: 120.3075 },
  taichung: { name: '台中車站', lat: 24.1372, lon: 120.6864 },
  xitun: { name: '台中西屯', lat: 24.1647, lon: 120.6429 },
  taipeiStation: { name: '台北車站', lat: 25.0478, lon: 121.517 },
} satisfies Record<string, NamedPlace>

export const DEMOS: { title: string; origin: NamedPlace; dest: NamedPlace }[] = [
  { title: '屏東九如 → 台北市政府', origin: PLACES.jiuru, dest: PLACES.taipeiCityHall },
  { title: '高雄 → 台中', origin: PLACES.kaohsiung, dest: PLACES.taichung },
  { title: '台北 → 高雄', origin: PLACES.taipeiStation, dest: PLACES.kaohsiung },
]
