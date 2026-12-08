import type { Item, Meeting, Member, Payment, RoundMode, RoundUnit, Schedule } from '../types'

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
  /** 멤버 id → 최종 금액 (일정별 정산 금액의 합 + 끝전 정리) */
  memberTotals: Record<string, number>
  /** 멤버 id → 끝전 정리 금액 (모임 끝에 한 번 더 나눈 +단위/−단위의 합, 없으면 0) */
  adjust: Record<string, number>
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
  const exact: Record<string, number> = {}
  for (const { result } of rows) {
    total += result.total
    alcoholTotal += result.alcoholTotal
    collected += result.collected
    unassigned += result.unassigned
    for (const [id, sh] of Object.entries(result.shares)) {
      memberTotals[id] = (memberTotals[id] ?? 0) + sh.amount
      exact[id] = (exact[id] ?? 0) + sh.exact
    }
  }
  const adjust = settleRemainder(meeting, exact, memberTotals, roundTo(total - unassigned, meeting.roundUnit, meeting.roundMode) - collected)
  for (const [id, v] of Object.entries(adjust)) {
    memberTotals[id] = (memberTotals[id] ?? 0) + v
    collected += v
  }
  return { rows, memberTotals, adjust, total, alcoholTotal, collected, unassigned }
}

/**
 * 끝전 정리 — 일정마다 정산 단위로 맞추며 쌓인 끝전을 모임 끝에 한 번 더 나눈다.
 * 목표 = 모임 총액(미배분 제외)을 같은 단위·방식으로 맞춘 금액. 목표와 지금 합계의 차이 k 단위를
 * 일정에 참여한 n명에게 고르게 나눈다: 모두 ⌊k/n⌋ 단위씩, 나머지 k mod n 단위만 1단위씩 더 —
 * 모자라면 정확한 금액(반올림 전)보다 가장 덜 낸 사람부터, 넘치면 가장 더 낸 사람부터 (같으면 멤버 순서).
 * 멤버 사이 차이는 최대 1단위. 남는 끝전은 단위 미만뿐이고, 그 몫(과 미배분)은 총무 정산에서 총무가 떠안는다.
 */
function settleRemainder(
  meeting: Meeting,
  exact: Record<string, number>,
  totals: Record<string, number>,
  diff: number,
): Record<string, number> {
  const unit = meeting.roundUnit
  const adjust: Record<string, number> = {}
  for (const m of meeting.members) adjust[m.id] = 0
  const cands = meeting.members.filter((m) => exact[m.id] !== undefined)
  const steps = Math.round(diff / unit)
  if (!steps || !cands.length) return adjust
  const dir = Math.sign(steps)
  const k = Math.abs(steps)
  const base = Math.floor(k / cands.length)
  for (const c of cands) adjust[c.id] = dir * base * unit + 0
  const EPS = 1e-7
  const rest = (id: string) => exact[id] - (totals[id] ?? 0) - adjust[id]
  const order = cands
    .map((c, i) => ({ id: c.id, i, r: rest(c.id) }))
    .sort((a, b) => {
      const d = dir > 0 ? b.r - a.r : a.r - b.r
      return Math.abs(d) > EPS ? d : a.i - b.i
    })
  for (const o of order.slice(0, k % cands.length)) adjust[o.id] += dir * unit
  return adjust
}

/** 결제 금액 — 품목과 연결된 결제는 그 품목의 현재 금액, 아니면 직접 입력한 금액 */
export function paymentAmount(s: Schedule, p: Payment): number {
  if (!p.itemId) return p.amount
  return s.items.find((it) => it.id === p.itemId)?.amount ?? p.amount
}

/** 품목과 연결된 결제 (없으면 총무가 낸 품목) */
export const itemPayment = (s: Schedule, itemId: string) => s.payments?.find((p) => p.itemId === itemId)

/** 일정에서 멤버별 낸 돈 — 총무가 아닌 멤버의 결제 기록 합, 총무는 일정 합계에서 그 합을 뺀 나머지 */
export function schedulePaid(meeting: Meeting, s: Schedule, total: number, treasurerId: string): Record<string, number> {
  const paid: Record<string, number> = {}
  let others = 0
  for (const p of s.payments ?? []) {
    if (p.memberId === treasurerId || !meeting.members.some((m) => m.id === p.memberId)) continue
    const amount = paymentAmount(s, p)
    paid[p.memberId] = (paid[p.memberId] ?? 0) + amount
    others += amount
  }
  paid[treasurerId] = total - others
  return paid
}

export interface PayoffRow {
  /** 낸 돈 */
  paid: number
  /** 총무와 주고받을 돈 — 양수: 총무에게 보냄, 음수: 총무에게서 받음 */
  send: number
}

export interface Payoff {
  treasurerId: string
  rows: Record<string, PayoffRow>
}

/**
 * 총무 정산 — 모든 멤버가 총무하고만 한 번씩 주고받으면 끝나게 한다.
 * 총무가 아닌 멤버: 보낼 돈 = 부담액(memberTotals) − 낸 돈.
 * 총무: 다른 멤버 보낼 돈 합의 반대(끝전 차액·미배분은 총무가 떠안는다).
 * 총무가 없거나 멤버에 없으면 null — 화면은 지금처럼 부담액만 보인다.
 */
export function settlePayoff(meeting: Meeting, result: MeetingResult): Payoff | null {
  const tid = meeting.treasurerId
  if (!tid || !meeting.members.some((m) => m.id === tid)) return null
  const rows: Record<string, PayoffRow> = {}
  for (const m of meeting.members) rows[m.id] = { paid: 0, send: 0 }
  for (const { schedule, result: r } of result.rows)
    for (const [id, v] of Object.entries(schedulePaid(meeting, schedule, r.total, tid))) rows[id].paid += v
  let others = 0
  for (const m of meeting.members) {
    if (m.id === tid) continue
    rows[m.id].send = (result.memberTotals[m.id] ?? 0) - rows[m.id].paid
    others += rows[m.id].send
  }
  rows[tid].send = -others + 0
  return { treasurerId: tid, rows }
}
