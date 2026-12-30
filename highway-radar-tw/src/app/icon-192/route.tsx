import { ImageResponse } from 'next/og'
import { BrandIcon } from '@/lib/brandIcon'

export function GET() {
  return new ImageResponse(<BrandIcon size={192} />, { width: 192, height: 192, headers: { 'cache-control': 'public, max-age=86400, immutable' } })
}
