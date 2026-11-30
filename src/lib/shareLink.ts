// 정산 상세 공유 링크 — 모임 입력값(멤버·일정·품목·예외·반올림)만 짧은 배열 JSON 으로 묶어
// deflate-raw 로 압축하고 base64url 로 바꿔 URL '#' 뒤에 싣는다.
// '#' 뒤는 서버(GitHub Pages)로 전송되지 않는다. 받는 쪽은 앱과 같은 settleMeeting 으로 다시 계산한다.
// 일정 메모·모임 설명은 싣지 않는다(개인 메모일 수 있음).
import type { Meeting, RoundMode, RoundUnit } from '../types'

type PackedItem = [name: string, amount: number, alcohol: 0 | 1, excludedMembers: number[]]
type PackedSchedule = [title: string, datetime: string, place: string, soberMembers: number[], items: PackedItem[]]
type PackedMember = [name: string, nonDrinker: 0 | 1, excludedSchedules: number[]]
type Packed = [
  version: 1,
  name: string,
  startDate: string,
  endDate: string,
  roundUnit: RoundUnit,
  roundMode: RoundMode,
  members: PackedMember[],
  schedules: PackedSchedule[],
]

function pack(m: Meeting): Packed {
  const sIdx = new Map(m.schedules.map((s, i) => [s.id, i]))
  const mIdx = new Map(m.members.map((x, i) => [x.id, i]))
  const idx = (map: Map<string, number>, ids: string[]) =>
    ids.map((id) => map.get(id)).filter((i): i is number => i !== undefined)
  return [
    1,
    m.name,
    m.startDate,
    m.endDate,
    m.roundUnit,
    m.roundMode,
    m.members.map((x) => [x.name, x.nonDrinker ? 1 : 0, idx(sIdx, x.excludedScheduleIds)]),
    m.schedules.map((s) => [
      s.title,
      s.datetime,
      s.place,
      idx(mIdx, s.soberMemberIds ?? []),
      s.items.map((it) => [it.name, it.amount, it.isAlcohol ? 1 : 0, idx(mIdx, it.excludedMemberIds)]),
    ]),
  ]
}

function unpack(p: unknown): Meeting {
  if (!Array.isArray(p) || p[0] !== 1) throw new Error('bad link')
  const [, name, startDate, endDate, roundUnit, roundMode, mem, sch] = p as Packed
  return {
    id: 'shared',
    name: String(name),
    description: '',
    startDate: String(startDate),
    endDate: String(endDate ?? ''),
    roundUnit,
    roundMode,
    members: mem.map(([n, nd, ex], i) => ({
      id: `m${i}`,
      name: String(n),
      nonDrinker: !!nd,
      excludedScheduleIds: ex.map((k) => `s${k}`),
    })),
    schedules: sch.map(([title, datetime, place, sober, items], i) => ({
      id: `s${i}`,
      title: String(title),
      datetime: String(datetime),
      place: String(place ?? ''),
      memo: '',
      soberMemberIds: sober.map((k) => `m${k}`),
      items: items.map(([n, amount, alc, ex], j) => ({
        id: `s${i}i${j}`,
        name: String(n),
        amount: Number(amount) || 0,
        isAlcohol: !!alc,
        excludedMemberIds: ex.map((k) => `m${k}`),
      })),
    })),
    createdAt: 0,
    updatedAt: 0,
  }
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

function toB64url(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const canCompress = () => typeof CompressionStream === 'function'

/** 모임 → 링크용 글자 (첫 글자 z = 압축, j = 압축 없음) */
export async function encodeMeeting(m: Meeting): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(pack(m)))
  if (!canCompress()) return 'j' + toB64url(bytes)
  return 'z' + toB64url(await pipe(bytes, new CompressionStream('deflate-raw')))
}

/** 링크용 글자 → 모임 (읽기 전용 화면용 — id 는 새로 붙인다) */
export async function decodeMeeting(code: string): Promise<Meeting> {
  const kind = code[0]
  const body = code.slice(1)
  if (!body || (kind !== 'z' && kind !== 'j')) throw new Error('bad link')
  let bytes: Uint8Array = fromB64url(body)
  if (kind === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'))
  return unpack(JSON.parse(new TextDecoder().decode(bytes)))
}
