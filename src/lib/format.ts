const WD = ['일', '월', '화', '수', '목', '금', '토']
const pad = (n: number) => String(n).padStart(2, '0')

export const num = (n: number) => (Math.round(n) + 0).toLocaleString('ko-KR')
export const won = (n: number) => `${num(n)}원`
export const signedWon = (n: number) => `${n > 0 ? '+' : ''}${won(n)}`

function parts(d: string) {
  const [y, m, day] = d.split('-').map(Number)
  return { y, m, day, wd: WD[new Date(y, m - 1, day).getDay()] }
}

/** 2026-11-28 → 2026.11.28(토) */
export function fmtDate(d: string): string {
  if (!d) return ''
  const { y, m, day, wd } = parts(d)
  return `${y}.${pad(m)}.${pad(day)}(${wd})`
}

export function fmtDateRange(start: string, end?: string): string {
  if (!start) return ''
  if (!end || end === start) return fmtDate(start)
  const a = parts(start)
  const b = parts(end)
  const tail = a.y === b.y ? `${pad(b.m)}.${pad(b.day)}(${b.wd})` : fmtDate(end)
  return `${fmtDate(start)} ~ ${tail}`
}

export const fmtTime = (dt: string) => dt.slice(11, 16)

/** 2026-11-28T18:30 → 11.28 18:30 */
export function fmtShort(dt: string): string {
  const { m, day } = parts(dt.slice(0, 10))
  return `${pad(m)}.${pad(day)} ${fmtTime(dt)}`
}

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function nowTime(): string {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "김대원, 이유림 이훈희" → ['김대원','이유림','이훈희'] */
export const splitNames = (s: string) =>
  s
    .split(/[,\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)

/** 수량이 2개 이상이면 품목명 뒤에 '(n개)' 를 붙인다 — 영수증 인식·옛 데이터 변환 */
export const withQty = (name: string, qty: number) => (qty > 1 ? `${name}(${qty}개)` : name)

export const MAX_DATE = '9999-12-31'
/** 값이 있는데 YYYY-MM-DD 가 아니면 true */
export const isBadDate = (d: string) => !!d && !/^\d{4}-\d{2}-\d{2}$/.test(d)
