export type ElderGender = 'male' | 'female' | 'unknown'

/** 從稱謂判斷大頭貼用阿公或阿嬤圖示（不另外存資料；判斷不出來就用中性圖示） */
export function elderGender(title = '', name = ''): ElderGender {
  const t = `${title}${name}`
  if (/嬤|奶|婆|媽|母|姑|姨|嬸|妗|娘|女士|太太/.test(t)) return 'female'
  if (/公|爺|爸|父|伯|叔|舅|翁|先生/.test(t)) return 'male'
  return 'unknown'
}
