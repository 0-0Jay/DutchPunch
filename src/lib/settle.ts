import type { Item, Meeting, Member, RoundMode, RoundUnit, Schedule } from '../types'

/** drink = 참여+음주(○), sober = 참여·비음주(□), absent = 불참(△) */
export type Attendance = 'drink' | 'sober' | 'absent'

export const sortSchedules = (list: Schedule[]) =>
  [...list].sort((a, b) => a.datetime.localeCompare(b.datetime))

export const attends = (m: Member, s: Schedule) => !m.excludedScheduleIds.includes(s.id)

export function attendanceOf(m: Member, s: Schedule): Attendance {
  if (!attends(m, s)) return 'absent'
  if (m.nonDrinker || (s.soberMemberIds ?? []).includes(m.id)) return 'sober'
  return 'drink'
}

export const participantsOf = (meeting: Meeting, s: Schedule) =>
  meeting.members.filter((m) => attends(m, s))

/** 품목을 나눠 낼 사람: 일정 참여자 − 품목 예외 인원 − (주류면) 비음주자 */
export function itemPayers(meeting: Meeting, s: Schedule, item: Item): Member[] {
  return participantsOf(meeting, s).filter(
    (m) =>
      !item.excludedMemberIds.includes(m.id) && !(item.isAlcohol && attendanceOf(m, s) === 'sober'),
  )
}

/** 스프레드시트 ROUND(x, -2) 와 같은 방식(0.5 는 0 에서 먼 쪽으로) */
export function roundTo(v: number, unit: RoundUnit, mode: RoundMode): number {
  const q = v / unit
  const EPS = 1e-7
  let r: number
  if (mode === 'ceil') r = Math.ceil(q - EPS)
  else if (mode === 'floor') r = Math.floor(q + EPS)
  else r = Math.sign(q) * Math.round(Math.abs(q) + EPS)
  return r * unit + 0
}

export interface MemberShare {
  /** 일반(비주류) 품목 부담액 — 반올림 전 */
  food: number
  /** 주류 품목 부담액 — 반올림 전 */
  alcohol: number
  exact: number
  /** 정산 단위로 맞춘 최종 금액 */
  amount: number
}

export interface ScheduleResult {
  total: number
  alcoholTotal: number
  foodTotal: number
  participants: Member[]
  drinkers: number
  /** 참여자 id → 부담액 */
  shares: Record<string, MemberShare>
  /** 부담할 사람이 없는 품목 금액 합 */
  unassigned: number
  unassignedItems: Item[]
  /** 참여자 최종 금액 합 */
  collected: number
}

export function settleSchedule(meeting: Meeting, s: Schedule): ScheduleResult {
  const participants = participantsOf(meeting, s)
  const shares: Record<string, MemberShare> = {}
  for (const m of participants) shares[m.id] = { food: 0, alcohol: 0, exact: 0, amount: 0 }

  let total = 0
  let alcoholTotal = 0
  let unassigned = 0
  const unassignedItems: Item[] = []

  for (const it of s.items) {
    total += it.amount
    if (it.isAlcohol) alcoholTotal += it.amount
    const payers = itemPayers(meeting, s, it)
    if (payers.length === 0) {
      if (it.amount !== 0) {
        unassigned += it.amount
        unassignedItems.push(it)
      }
      continue
    }
    const each = it.amount / payers.length
    for (const p of payers) shares[p.id][it.isAlcohol ? 'alcohol' : 'food'] += each
  }

  let collected = 0
  for (const sh of Object.values(shares)) {
    sh.exact = sh.food + sh.alcohol
    sh.amount = roundTo(sh.exact, meeting.roundUnit, meeting.roundMode)
    collected += sh.amount
  }
  const drinkers = participants.filter((m) => attendanceOf(m, s) === 'drink').length

  return {
    total,
    alcoholTotal,
    foodTotal: total - alcoholTotal,
    participants,
    drinkers,
    shares,
    unassigned,
    unassignedItems,
    collected,
  }
}

export interface MeetingResult {
  rows: { schedule: Schedule; result: ScheduleResult }[]
  /** 멤버 id → 최종 금액 (일정별 정산 금액의 합) */
  memberTotals: Record<string, number>
  total: number
  alcoholTotal: number
  collected: number
  unassigned: number
}

export function settleMeeting(meeting: Meeting): MeetingResult {
  const rows = sortSchedules(meeting.schedules).map((schedule) => ({
    schedule,
    result: settleSchedule(meeting, schedule),
  }))
  const memberTotals: Record<string, number> = {}
  for (const m of meeting.members) memberTotals[m.id] = 0
  let total = 0
  let alcoholTotal = 0
  let collected = 0
  let unassigned = 0
  for (const { result } of rows) {
    total += result.total
    alcoholTotal += result.alcoholTotal
    collected += result.collected
    unassigned += result.unassigned
    for (const [id, sh] of Object.entries(result.shares))
      memberTotals[id] = (memberTotals[id] ?? 0) + sh.amount
  }
  return { rows, memberTotals, total, alcoholTotal, collected, unassigned }
}
