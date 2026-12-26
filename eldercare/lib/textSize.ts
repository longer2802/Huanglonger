// 標準字／大字：記在這支手機，打開 App 就套用（layout 會在畫面出現前先套用，避免閃爍）
export const TEXT_KEY = 'eldercare:text-size'
export type TextSize = 'normal' | 'large'

export function loadTextSize(): TextSize {
  try {
    return localStorage.getItem(TEXT_KEY) === 'large' ? 'large' : 'normal'
  } catch {
    return 'normal'
  }
}

export function applyTextSize(s: TextSize) {
  try {
    localStorage.setItem(TEXT_KEY, s)
  } catch {
    /* 略過 */
  }
  if (s === 'large') document.documentElement.dataset.text = 'large'
  else delete document.documentElement.dataset.text
}

/** 放進 <head> 的一小段程式：在畫面繪製前套用大字設定 */
export const TEXT_BOOT = `try{if(localStorage.getItem('${TEXT_KEY}')==='large')document.documentElement.dataset.text='large'}catch(e){}`
