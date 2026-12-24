import { describe, expect, it } from 'vitest'
import { parseSharedText, readIncoming, readShortcutStatus } from '@/lib/incoming'
import { isIOS, shortcutRunUrl } from '@/lib/shortcut'

describe('外部帶入歌曲', () => {
  it('iPhone 捷徑：title + artist', () => {
    expect(readIncoming('?title=Yesterday&artist=The%20Beatles&from=shortcut')).toEqual({ title: 'Yesterday', artist: 'The Beatles', from: 'shortcut' })
  })
  it('沒有參數回傳 null', () => {
    expect(readIncoming('')).toBeNull()
    expect(readIncoming('?foo=1')).toBeNull()
  })
  it('英文 Shazam 分享文字（X by Y + 網址）', () => {
    expect(parseSharedText('I used Shazam to discover Yesterday by The Beatles. https://www.shazam.com/track/123')).toEqual({ title: 'Yesterday', artist: 'The Beatles' })
  })
  it('中文分享文字：歌手的《歌名》', () => {
    expect(parseSharedText('我用 Shazam 找到了 周杰倫 的《晴天》 https://www.shazam.com/track/1')).toEqual({ title: '晴天', artist: '周杰倫' })
  })
  it('Google 搜尋網址取出 q', () => {
    expect(parseSharedText('https://www.google.com/search?q=Yesterday+-+The+Beatles')).toEqual({ title: 'Yesterday', artist: 'The Beatles' })
  })
  it('歌名 - 歌手', () => {
    expect(parseSharedText('Shape of You - Ed Sheeran')).toEqual({ title: 'Shape of You', artist: 'Ed Sheeran' })
  })
  it('拆不出歌手時用整串搜尋', () => {
    expect(parseSharedText('Bohemian Rhapsody')).toEqual({ free: 'Bohemian Rhapsody' })
    expect(readIncoming('?text=Bohemian%20Rhapsody')).toEqual({ title: 'Bohemian Rhapsody', free: 'Bohemian Rhapsody', from: 'share' })
  })
  it('捷徑回傳 result（歌名 by 歌手）', () => {
    expect(readIncoming('?from=shortcut&result=' + encodeURIComponent('晴天 by 周杰倫'))).toEqual({ title: '晴天', artist: '周杰倫', from: 'shortcut' })
    expect(readIncoming('?from=shortcut&result=')).toBeNull()
  })
  it('捷徑取消或失敗', () => {
    expect(readShortcutStatus('?from=shortcut-cancel')).toBe('cancel')
    expect(readShortcutStatus('?from=shortcut-error')).toBe('error')
    expect(readShortcutStatus('?from=shortcut')).toBeNull()
  })
  it('只有網址（非 Google）不當成歌名', () => {
    expect(parseSharedText('https://www.shazam.com/track/123')).toBeNull()
  })
})

describe('捷徑網址', () => {
  it('x-callback-url 帶回本站', () => {
    const u = shortcutRunUrl('https://example.app')
    expect(u.startsWith('shortcuts://x-callback-url/run-shortcut?name=%E8%81%BD%E6%AD%8C%E6%87%82%E6%AD%8C')).toBe(true)
    const p = new URLSearchParams(u.split('?')[1])
    expect(p.get('x-success')).toBe('https://example.app/?from=shortcut')
    expect(p.get('x-cancel')).toBe('https://example.app/?from=shortcut-cancel')
  })
  it('判斷 iPhone／iPad', () => {
    expect(isIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true)
    expect(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(isIOS('Mozilla/5.0 (Linux; Android 14)', 5)).toBe(false)
  })
})

describe('捷徑把「標題／藝人／歌詞片段」打成文字（實機回報）', () => {
  const T = 'secret base ～君がくれたもの～ (10 years after Ver.)'
  it('仍能取出歌名，歌手與歌名相同時只用歌名，片段只是歌名時丟掉，並標記設定有誤', () => {
    const raw = `${T}標題 by${T}藝人\n${T}歌詞片段`
    const r = readIncoming('?from=shortcut&result=' + encodeURIComponent(raw))
    expect(r?.title).toBe(T)
    expect(r?.artist).toBeUndefined()
    expect(r?.snippet).toBeUndefined()
    expect(r?.badShortcut).toBe(true)
  })
  it('新版 iOS 的屬性叫「名稱」：被打成文字時也能辨認', () => {
    const r = readIncoming('?from=shortcut&result=' + encodeURIComponent(`${T}名稱 by${T}藝人\n${T}歌詞片段`))
    expect(r?.title).toBe(T)
    expect(r?.badShortcut).toBe(true)
  })
  it('設定正確時不受影響', () => {
    const r = readIncoming('?from=shortcut&result=' + encodeURIComponent('Hey Jude by The Beatles\nTake a sad song and make it better'))
    expect(r).toMatchObject({ title: 'Hey Jude', artist: 'The Beatles', snippet: 'Take a sad song and make it better' })
    expect(r?.badShortcut).toBeUndefined()
  })
  it('歌名本身含 by 時，用最後一個 by 拆歌手', () => {
    const r = readIncoming('?from=shortcut&result=' + encodeURIComponent('Stand by Me by Ben E. King'))
    expect(r).toMatchObject({ title: 'Stand by Me', artist: 'Ben E. King' })
  })
  it('多行歌詞片段保留換行（不可被合併成一行）', () => {
    const r = readIncoming('?from=shortcut&result=' + encodeURIComponent('Song by Singer\nline one here\nline two here'))
    expect(r?.snippet).toBe('line one here\nline two here')
    const r2 = readIncoming('?from=shortcut&result=' + encodeURIComponent('Song標題 by Singer藝人\nline one here\nline two here'))
    expect(r2?.snippet).toBe('line one here\nline two here')
  })
})

