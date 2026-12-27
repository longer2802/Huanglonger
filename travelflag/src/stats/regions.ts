/** 台灣 22 縣市、日本 47 都道府縣、各國所屬洲（用於旅行護照統計；名稱比對，含常見別名） */
export const TW_COUNTIES = [
  '臺北市', '新北市', '桃園市', '臺中市', '臺南市', '高雄市', '基隆市', '新竹市', '嘉義市',
  '新竹縣', '苗栗縣', '彰化縣', '南投縣', '雲林縣', '嘉義縣', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣',
]
export const JP_PREFS = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県',
  '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県',
  '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
]
/** 日本都道府縣的中文顯示名 */
export const jpZh = (p: string) => p.replace(/県$/, '縣').replace('広島', '廣島').replace('鹿児島', '鹿兒島').replace('栃木', '櫪木').replace('神奈川', '神奈川')

const norm = (s: string) => s.replace(/台/g, '臺').replace(/\s/g, '')

/** 從行政區名稱串（中／日／英）判斷台灣縣市 */
export function matchTW(chain: string[]): string | undefined {
  for (const raw of chain) {
    const n = norm(raw)
    const hit = TW_COUNTIES.find((c) => n === c || n.startsWith(c) || n === c.replace(/[市縣]$/, ''))
    if (hit) return hit
  }
  return undefined
}

const EN_PREF: Record<string, string> = { Hokkaido: '北海道', Tokyo: '東京都', Kyoto: '京都府', Osaka: '大阪府' }
export function matchJP(chain: string[]): string | undefined {
  for (const raw of chain) {
    const n = raw.replace(/\s/g, '').replace(/縣$/, '県').replace('廣島', '広島').replace('鹿兒島', '鹿児島')
    const hit = JP_PREFS.find((p) => n === p || n === p.replace(/[都府県]$/, '') || n.startsWith(p))
    if (hit) return hit
    const en = raw.replace(/ Prefecture$/i, '').replace(/ Metropolis$/i, '').trim()
    if (EN_PREF[en]) return EN_PREF[en]
    const enHit = JP_PREFS.find((p) => ROMAJI[p] && ROMAJI[p].toLowerCase() === en.toLowerCase())
    if (enHit) return enHit
  }
  return undefined
}
const ROMAJI: Record<string, string> = {
  青森県: 'Aomori', 岩手県: 'Iwate', 宮城県: 'Miyagi', 秋田県: 'Akita', 山形県: 'Yamagata', 福島県: 'Fukushima', 茨城県: 'Ibaraki', 栃木県: 'Tochigi',
  群馬県: 'Gunma', 埼玉県: 'Saitama', 千葉県: 'Chiba', 神奈川県: 'Kanagawa', 新潟県: 'Niigata', 富山県: 'Toyama', 石川県: 'Ishikawa', 福井県: 'Fukui',
  山梨県: 'Yamanashi', 長野県: 'Nagano', 岐阜県: 'Gifu', 静岡県: 'Shizuoka', 愛知県: 'Aichi', 三重県: 'Mie', 滋賀県: 'Shiga', 兵庫県: 'Hyōgo',
  奈良県: 'Nara', 和歌山県: 'Wakayama', 鳥取県: 'Tottori', 島根県: 'Shimane', 岡山県: 'Okayama', 広島県: 'Hiroshima', 山口県: 'Yamaguchi',
  徳島県: 'Tokushima', 香川県: 'Kagawa', 愛媛県: 'Ehime', 高知県: 'Kōchi', 福岡県: 'Fukuoka', 佐賀県: 'Saga', 長崎県: 'Nagasaki', 熊本県: 'Kumamoto',
  大分県: 'Ōita', 宮崎県: 'Miyazaki', 鹿児島県: 'Kagoshima', 沖縄県: 'Okinawa',
}

/** ISO 3166-1 alpha-2 → 洲（AS 亞洲、EU 歐洲、AF 非洲、NA 北美、SA 南美、OC 大洋洲、AN 南極） */
const CONT: Record<string, string> = {}
const add = (c: string, list: string) => list.split(' ').forEach((k) => (CONT[k] = c))
add('AS', 'AF AM AZ BH BD BT BN KH CN CY GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE')
add('EU', 'AL AD AT BY BE BA BG HR CZ DK EE FO FI FR DE GI GR GG HU IS IE IM IT JE XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA AX SJ')
add('AF', 'DZ AO BJ BW BF BI CV CM CF TD KM CD CG CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU YT MA MZ NA NE NG RE RW SH ST SN SC SL SO ZA SS SD TZ TG TN UG EH ZM ZW')
add('NA', 'AI AG AW BS BB BZ BM BQ VG CA KY CR CU CW DM DO SV GL GD GP GT HT HN JM MQ MX MS NI PA PR BL KN LC MF PM VC SX TT TC US VI')
add('SA', 'AR BO BR CL CO EC FK GF GY PY PE SR UY VE')
add('OC', 'AS AU CK FJ PF GU KI MH FM NR NC NZ NU NF MP PW PG PN WS SB TK TO TV UM VU WF')
add('AN', 'AQ')
export const continentOf = (cc?: string) => (cc ? CONT[cc.toUpperCase()] : undefined)
export const CONTINENTS: { code: string; label: string }[] = [
  { code: 'AS', label: '亞洲' },
  { code: 'EU', label: '歐洲' },
  { code: 'AF', label: '非洲' },
  { code: 'NA', label: '北美洲' },
  { code: 'SA', label: '南美洲' },
  { code: 'OC', label: '大洋洲' },
]
