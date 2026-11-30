import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// onnxruntime-web 기본 묶음은 wasm(15~29MB)을 빌드 결과물에 복사한다. 엔진은 CDN 에서 받으므로(ocrPaddle.ts wasmPaths)
// wasm 을 품지 않는 판으로 바꿔 쓴다
const ortDist = (f: string) => fileURLToPath(new URL(`./node_modules/onnxruntime-web/dist/${f}`, import.meta.url))

export default defineConfig({
  base: './',
  server: { watch: { ignored: ['**/android/**'] } },
  resolve: {
    alias: [
      { find: /^onnxruntime-web\/wasm$/, replacement: ortDist('ort.wasm.min.mjs') },
      { find: /^onnxruntime-web\/webgpu$/, replacement: ortDist('ort.webgpu.min.mjs') },
    ],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: '더치펀치',
        short_name: '더치펀치',
        lang: 'ko',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // 영수증 인식 모델(public/models, 약 15MB)은 앱 설치 때 미리 받지 않는다 — 처음 인식할 때 받는다
        globIgnores: ['**/models/**'],
        // 영수증 인식 엔진·한글 데이터(CDN)를 처음 한 번 받은 뒤에는 오프라인에서도 쓰도록 캐시
        runtimeCaching: [
          {
            // 같은 이름 그대로 두면 계속 캐시본을 쓰므로, 모델을 바꿀 때는 파일 이름을 바꾼다
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/models/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'ocr-models',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'unpkg.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'ocr-assets',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 180 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
