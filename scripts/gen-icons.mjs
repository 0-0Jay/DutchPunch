// 앱 아이콘 PNG 생성 (외부 라이브러리 없이) — public/favicon.svg 와 같은 모양
// 사용: npm run icons
import { deflateSync } from 'node:zlib'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'

const BG = [0xff, 0xff, 0xff]

// 더치펀치 로고: 막대그래프 = 주먹 앞모습 (손가락 4개 = 높이가 다른 세로 막대, 그 아래 가로로 누운 엄지)
// public/favicon.svg·src/components/Logo.tsx 와 같은 모양
function inRoundRect(u, v, x, y, w, h, r) {
  if (u < x || u > x + w || v < y || v > y + h) return false
  const cx = Math.min(Math.max(u, x + r), x + w - r)
  const cy = Math.min(Math.max(v, y + r), y + h - r)
  return (u - cx) ** 2 + (v - cy) ** 2 <= r * r
}
// 주먹 앞모습: 위에 손가락 막대 4개(높이가 다른 막대그래프), 아래에 가로 엄지. 모두 알약 모양 [x, y, w, h, 색]
const SHAPES = [
  [10.5, 13, 9, 31.5, [0xff, 0x5a, 0x5f]], // 검지 #FF5A5F
  [22, 10, 11, 34.5, [0xff, 0xb4, 0x00]], // 중지 #FFB400
  [35.5, 14, 8.5, 30.5, [0x2e, 0xc2, 0x7e]], // 약지 #2EC27E
  [46.5, 20.5, 7, 22, [0x3d, 0x8b, 0xfd]], // 새끼 #3D8BFD
  [14, 47, 29, 8, [0x9b, 0x5d, 0xe5]], // 엄지 #9B5DE5
]

// x, y 는 0~64 좌표계
function colorAt(x, y, { rounded, circle, transparent, scale }) {
  if (rounded) {
    const r = 16
    const cx = Math.min(Math.max(x, r), 64 - r)
    const cy = Math.min(Math.max(y, r), 64 - r)
    if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return null
  }
  if (circle && (x - 32) ** 2 + (y - 32) ** 2 > 32 * 32) return null
  const bg = transparent ? null : BG
  const u = 32 + (x - 32) / scale
  const v = 32 + (y - 32) / scale
  for (const [sx, sy, sw, sh, color] of SHAPES) if (inRoundRect(u, v, sx, sy, sw, sh, Math.min(sw, sh) / 2)) return color
  return bg
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

function png(size, opts) {
  const SS = 4
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, hit = 0
      for (let j = 0; j < SS; j++)
        for (let i = 0; i < SS; i++) {
          const c = colorAt(((x + (i + 0.5) / SS) * 64) / size, ((y + (j + 0.5) / SS) * 64) / size, opts)
          if (c) { r += c[0]; g += c[1]; b += c[2]; hit++ }
        }
      const o = y * stride + 1 + x * 4
      raw[o] = hit ? Math.round(r / hit) : 0
      raw[o + 1] = hit ? Math.round(g / hit) : 0
      raw[o + 2] = hit ? Math.round(b / hit) : 0
      raw[o + 3] = Math.round((hit / (SS * SS)) * 255)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const out = new URL('../public/icons/', import.meta.url)
mkdirSync(out, { recursive: true })
const files = {
  'icon-192.png': png(192, { rounded: true, scale: 1 }),
  'icon-512.png': png(512, { rounded: true, scale: 1 }),
  'icon-maskable-512.png': png(512, { rounded: false, scale: 0.78 }),
  'apple-touch-icon.png': png(180, { rounded: false, scale: 0.9 }),
}
for (const [name, buf] of Object.entries(files)) {
  writeFileSync(new URL(name, out), buf)
  console.log(name, buf.length, 'bytes')
}

// 안드로이드(Capacitor) 런처 아이콘 — android 폴더가 있을 때만
const res = new URL('../android/app/src/main/res/', import.meta.url)
if (existsSync(res)) {
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
  for (const [d, k] of Object.entries(dens)) {
    const dir = new URL(`mipmap-${d}/`, res)
    mkdirSync(dir, { recursive: true })
    writeFileSync(new URL('ic_launcher.png', dir), png(48 * k, { rounded: true, scale: 1 }))
    writeFileSync(new URL('ic_launcher_round.png', dir), png(48 * k, { circle: true, scale: 1 }))
    writeFileSync(new URL('ic_launcher_foreground.png', dir), png(108 * k, { transparent: true, scale: 0.66 }))
  }
  console.log('android mipmap icons written')
}
