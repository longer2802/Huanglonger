import { describe, expect, it } from 'vitest'
import { parseSharedText, readIncoming } from '@/lib/incoming'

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
  it('只有網址（非 Google）不當成歌名', () => {
    expect(parseSharedText('https://www.shazam.com/track/123')).toBeNull()
  })
})
