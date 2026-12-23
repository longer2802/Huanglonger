import type { NextConfig } from 'next'

// 安全標頭：只允許必要的外部來源（歌詞、歌曲資訊、封面、翻譯模型下載）
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://coverartarchive.org https://archive.org https://*.archive.org",
  "connect-src 'self' https://lrclib.net https://musicbrainz.org https://huggingface.co https://*.huggingface.co https://*.hf.co",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ')

const config: NextConfig = {
  reactStrictMode: true,
  // 伺服器端翻譯用 onnxruntime-node；排除用不到的 GPU／其他平台檔案，維持在 Vercel 免費方案函式大小限制內
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node', 'sharp'],
  outputFileTracingExcludes: {
    '/api/translate': [
      'node_modules/onnxruntime-node/bin/napi-v3/linux/x64/libonnxruntime_providers_cuda.so',
      'node_modules/onnxruntime-node/bin/napi-v3/linux/x64/libonnxruntime_providers_tensorrt.so',
      'node_modules/onnxruntime-node/bin/napi-v3/linux/arm64/**',
      'node_modules/onnxruntime-node/bin/napi-v3/darwin/**',
      'node_modules/onnxruntime-node/bin/napi-v3/win32/**',
      'node_modules/onnxruntime-web/**',
      'node_modules/@img/sharp-libvips-linuxmusl*/**',
      'node_modules/@img/sharp-linuxmusl*/**',
      'public/ort/**',
      '.cache/**',
    ],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=()' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ]
  },
}
export default config
