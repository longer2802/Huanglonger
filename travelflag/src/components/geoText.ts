import type { GeoError } from '../store/app'

export function geoErrorText(e: GeoError): string {
  switch (e) {
    case 'denied':
      return '定位權限被拒絕。請到瀏覽器或系統設定允許「位置」，或改用手動搜尋景點。'
    case 'timeout':
      return '定位逾時，請移到較空曠的地方再試一次。'
    case 'unsupported':
      return '這個瀏覽器不支援定位，請改用手動搜尋景點。'
    case 'unavailable':
      return '目前無法取得位置，請確認已開啟定位服務。'
    default:
      return '無法取得位置'
  }
}
