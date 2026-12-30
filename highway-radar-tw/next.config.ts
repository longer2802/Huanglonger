import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  turbopack: { rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } } },
  // 路網檔由伺服器在執行時讀取，需要一起打包進 Vercel Function
  outputFileTracingIncludes: { '/api/**': ['./data/graph.json'] },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=()' },
        ],
      },
    ]
  },
}

export default nextConfig
