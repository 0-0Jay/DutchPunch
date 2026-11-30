// 앱 아이콘 PNG 생성 (외부 라이브러리 없이) — public/favicon.svg 와 같은 모양
// 사용: npm run icons
import { deflateSync } from 'node:zlib'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'

const BG = [0xf0, 0x7a, 0x2a]
const CREAM = [0xff, 0xf3, 0xe3]
const SLICE = [0xff, 0xd9, 0xa8]

// x, y 는 0~64 좌표계
function colorAt(x, y, { rounded, circle, transparent, scale }) {
  if (rounded) {
    const r = 16
    const cx = Math.min(Math.max(x, r), 64 - r)
    const cy = Math.min(Math.max(y, r), 64 - r)
    if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return null
  }
  if (circle && (x - 32) ** 2 + (y - 32) ** 2 > 32 * 32) return null
  const u = 32 + (x - 32) / scale
  const v = 32 + (y - 32) / scale
  const dx = u - 30
  const dy = v - 35
  const sx = dx - 4.5
  const sy = dy + 4.5
  if (sx >= 0 && sy <= 0 && sx * sx + sy * sy <= 19 * 19) return SLICE
  const topRight = dx >= 0 && dy <= 0
  if (!topRight && dx * dx + dy * dy <= 19 * 19 && Math.abs(dx) > 1.5 && Math.abs(dy) > 1.5) return CREAM
  return transparent ? null : BG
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
