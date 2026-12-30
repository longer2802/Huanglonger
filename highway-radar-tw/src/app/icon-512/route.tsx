import { ImageResponse } from 'next/og'
import { BrandIcon } from '@/lib/brandIcon'

export function GET() {
  return new ImageResponse(<BrandIcon size={512} />, { width: 512, height: 512, headers: { 'cache-control': 'public, max-age=86400, immutable' } })
}
