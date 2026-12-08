import { describe, expect, it } from 'vitest'
import { roundTo, settleMeeting, settlePayoff, settleSchedule } from './settle'
import type { Item, Meeting, Member, Schedule } from '../types'

const member = (id: string, extra: Partial<Member> = {}): Member => ({
  id,
  name: id,
  nonDrinker: false,
  excludedScheduleIds: [],
  ...extra,
})
const item = (id: string, amount: number, isAlcohol = false, extra: Partial<Item> = {}): Item => ({
  id,
  name: id,
  amount,
  isAlcohol,
  excludedMemberIds: [],
  ...extra,
})
const schedule = (id: string, items: Item[], extra: Partial<Schedule> = {}): Schedule => ({
  id,
  title: id,
  datetime: '2026-11-28T18:00',
  place: '',
  memo: '',
  items,
  soberMemberIds: [],
  ...extra,
})
const meeting = (members: Member[], schedules: Schedule[], extra: Partial<Meeting> = {}): Meeting => ({
  id: 'm',
  name: '테스트',
  description: '',
  startDate: '2026-11-28',
  endDate: '',
  members,
  schedules,
  roundUnit: 100,
  roundMode: 'round',
  createdAt: 0,
  updatedAt: 0,
  ...extra,
})

describe('정산표(스프레드시트) 예시와 같은 결과', () => {
  // 고깃집 총 250,000 / 술 50,000 / 10명 참여 / 8명 음주 (H·J열 □)
  const ids = ['김대원', '이유림', '이훈희', '최재우', '이유준', '천우현', '조영진', '박현구', '박현민', '전설민']
  const members = ids.map((id) => member(id))
  const s = schedule('고깃집', [item('식사', 200000), item('술', 50000, true)], {
    soberMemberIds: ['이유준', '조영진'],
  })
  const m = meeting(members, [s])

  it('음주 26,300 / 비음주 20,000 / 총합 250,400', () => {
    const r = settleSchedule(m, s)
    expect(r.shares['김대원'].amount).toBe(26300)
    expect(r.shares['이유준'].amount).toBe(20000)
    expect(r.collected).toBe(250400)
    expect(r.total).toBe(250000)
    expect(r.alcoholTotal).toBe(50000)
    expect(r.drinkers).toBe(8)
  })

  it('멤버 비음주 체크도 일정 금액은 같고, 모임 끝전 400원은 앞 음주자 4명에게서 100원씩 덜 걷는다', () => {
    const m2 = meeting(
      ids.map((id) => member(id, { nonDrinker: id === '이유준' || id === '조영진' })),
      [schedule('고깃집', [item('식사', 200000), item('술', 50000, true)])],
    )
    const res = settleMeeting(m2)
    expect(res.rows[0].result.shares['김대원'].amount).toBe(26300)
    expect(res.rows[0].result.collected).toBe(250400)
    expect(res.memberTotals['김대원']).toBe(26200)
    expect(res.memberTotals['최재우']).toBe(26200)
    expect(res.memberTotals['천우현']).toBe(26300)
    expect(res.memberTotals['조영진']).toBe(20000)
    expect(res.adjust['김대원']).toBe(-100)
    expect(res.collected).toBe(250000)
  })
})

describe('참여 범위·품목 예외', () => {
  const a = member('a')
  const b = member('b', { nonDrinker: true })
  const c = member('c', { excludedScheduleIds: ['s1'] })

  it('불참 일정에는 부담하지 않는다', () => {
    const s1 = schedule('s1', [item('밥', 30000)])
    const s2 = schedule('s2', [item('밥', 30000)], { datetime: '2026-11-28T20:00' })
    const res = settleMeeting(meeting([a, b, c], [s1, s2]))
    expect(res.memberTotals.a).toBe(25000)
    expect(res.memberTotals.c).toBe(10000)
  })

  it('품목 예외 인원은 그 품목만 빠진다', () => {
    const s = schedule('s', [item('땅콩', 9000, false, { excludedMemberIds: ['a'] }), item('밥', 3000)])
    const r = settleSchedule(meeting([a, b], [s]), s)
    expect(r.shares.a.amount).toBe(1500)
    expect(r.shares.b.amount).toBe(10500)
  })

  it('음주자여도 품목 예외에 체크되면 그 주류는 빠진다', () => {
    const d = member('d')
    const s = schedule('s', [item('소주', 10000, true, { excludedMemberIds: ['d'] })])
    const r = settleSchedule(meeting([a, d], [s]), s)
    expect(r.shares.a.amount).toBe(10000)
    expect(r.shares.d.amount).toBe(0)
  })

  it('부담할 사람이 없으면 미배분으로 남긴다', () => {
    const s = schedule('s', [item('와인', 50000, true)])
    const r = settleSchedule(meeting([b], [s]), s)
    expect(r.unassigned).toBe(50000)
    expect(r.collected).toBe(0)
  })
})

describe('끝전 처리', () => {
  it('반올림·올림·내림', () => {
    expect(roundTo(26250, 100, 'round')).toBe(26300)
    expect(roundTo(26249.9, 100, 'round')).toBe(26200)
    expect(roundTo(26201, 100, 'ceil')).toBe(26300)
    expect(roundTo(26300.0000001, 100, 'ceil')).toBe(26300)
    expect(roundTo(26299, 100, 'floor')).toBe(26200)
    expect(roundTo(3333.33, 10, 'round')).toBe(3330)
    expect(roundTo(-1250, 100, 'round')).toBe(-1300)
  })
})

describe('총무 정산 — 모두 총무하고만 한 번 주고받는다', () => {
  const ids = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
  const members = ids.map((id) => member(id))
  const meat = schedule('고깃집', [item('식사', 70000)])
  const market = (payments: Schedule['payments']) =>
    schedule('시장', [item('먹거리', 63000)], { datetime: '2026-11-29T12:00', payments })
  const payoffOf = (m: Meeting) => settlePayoff(m, settleMeeting(m))!

  it('B 가 시장 일부를 결제: B 는 부담액 − 낸 돈만 보내고, 총무는 나머지 합을 받는다', () => {
    const m = meeting(members, [meat, market([{ id: 'p', memberId: 'B', amount: 15000 }])], { treasurerId: 'A' })
    const res = settleMeeting(m)
    expect(res.total).toBe(133000)
    expect(res.memberTotals.B).toBe(19000)
    const p = payoffOf(m)
    expect(p.rows.B).toEqual({ paid: 15000, send: 4000 })
    expect(p.rows.C).toEqual({ paid: 0, send: 19000 })
    expect(p.rows.A).toEqual({ paid: 118000, send: -99000 })
    expect(Object.values(p.rows).reduce((a, r) => a + r.send, 0)).toBe(0)
  })

  it('B 가 낸 돈이 부담액보다 크면 총무에게서 받는다', () => {
    const m = meeting(members, [meat, market([{ id: 'p', memberId: 'B', amount: 30000 }])], { treasurerId: 'A' })
    const p = payoffOf(m)
    expect(p.rows.B).toEqual({ paid: 30000, send: -11000 })
    expect(p.rows.A.send).toBe(-(19000 * 5 - 11000))
  })

  it('한 일정에 결제가 여러 건이면 모두 더한다', () => {
    const pays = [
      { id: 'p1', memberId: 'B', amount: 20000 },
      { id: 'p2', memberId: 'C', amount: 10000 },
      { id: 'p3', memberId: 'B', amount: 5000 },
    ]
    const p = payoffOf(meeting(members, [meat, market(pays)], { treasurerId: 'A' }))
    expect(p.rows.B.paid).toBe(25000)
    expect(p.rows.C.paid).toBe(10000)
    expect(p.rows.A.paid).toBe(133000 - 35000)
  })

  it('총무가 없으면 송금 정보가 없고 부담액은 결제 기록과 상관없이 같다', () => {
    const plain = meeting(members, [meat, market(undefined)])
    const paid = meeting(members, [meat, market([{ id: 'p', memberId: 'B', amount: 15000 }])])
    expect(settlePayoff(paid, settleMeeting(paid))).toBeNull()
    expect(settlePayoff(plain, settleMeeting(plain))).toBeNull()
    expect(settleMeeting(paid).memberTotals).toEqual(settleMeeting(plain).memberTotals)
    // 멤버에 없는 총무 id 도 총무 없음으로 본다
    const ghost = meeting(members, [meat], { treasurerId: 'Z' })
    expect(settlePayoff(ghost, settleMeeting(ghost))).toBeNull()
  })

  it('총무만 있고 결제 기록이 없으면 보낼 돈 = 지금 부담액', () => {
    const m = meeting(members, [meat, market(undefined)], { treasurerId: 'A' })
    const res = settleMeeting(m)
    const p = payoffOf(m)
    for (const id of ids.slice(1)) expect(p.rows[id]).toEqual({ paid: 0, send: res.memberTotals[id] })
    expect(p.rows.A).toEqual({ paid: 133000, send: -res.memberTotals.B * 6 })
  })

  it('반올림 단위와 함께: 보낼 돈은 반올림한 부담액 − 낸 돈, 끝전은 총무가 떠안는다', () => {
    const s = schedule('s', [item('밥', 10000)], { payments: [{ id: 'p', memberId: 'B', amount: 5000 }] })
    const m = meeting([member('A'), member('B'), member('C')], [s], { treasurerId: 'A', roundUnit: 100 })
    const res = settleMeeting(m)
    expect(res.memberTotals.B).toBe(3300)
    const p = payoffOf(m)
    expect(p.rows.B).toEqual({ paid: 5000, send: -1700 })
    expect(p.rows.C).toEqual({ paid: 0, send: 3300 })
    expect(p.rows.A).toEqual({ paid: 5000, send: -1600 })
  })

  it('총무 본인·없는 멤버의 결제 기록은 총무 몫으로 본다', () => {
    const s = schedule('s', [item('밥', 9000)], {
      payments: [
        { id: 'p1', memberId: 'A', amount: 4000 },
        { id: 'p2', memberId: 'X', amount: 2000 },
      ],
    })
    const m = meeting([member('A'), member('B'), member('C')], [s], { treasurerId: 'A' })
    const p = payoffOf(m)
    expect(p.rows.A).toEqual({ paid: 9000, send: -6000 })
    expect(p.rows.B).toEqual({ paid: 0, send: 3000 })
  })
})

describe('끝전 정리 — 모임 끝에 한 번 더 나눈다', () => {
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, v) => a + v, 0)
  const three = ['a', 'b', 'c'].map((id) => member(id))

  it('일정 8개에서 끝전이 800원 쌓이면 마지막 분배로 단위 미만만 남는다', () => {
    // 3명 · 10,000 → 1인 3,333.3 → 3,300 (일정마다 −100)
    const ss = Array.from({ length: 8 }, (_, i) => schedule(`s${i}`, [item('밥', 10000)], { datetime: `2026-11-2${i}T18:00` }))
    const res = settleMeeting(meeting(three, ss))
    expect(sum(Object.fromEntries(res.rows.map((r) => [r.schedule.id, r.result.collected])))).toBe(79200)
    expect(res.collected).toBe(80000)
    expect(res.adjust).toEqual({ a: 300, b: 300, c: 200 })
    expect(res.memberTotals).toEqual({ a: 26700, b: 26700, c: 26600 })
    expect(Math.abs(res.collected - res.total)).toBeLessThan(100)
  })

  it('끝전이 넘치면(음수 차액) 가장 많이 더 낸 사람부터 덜 걷는다', () => {
    // 3명 · 1인 3,366.7 → 3,400 (일정마다 +100), 일정 3개 → +300
    const ss = Array.from({ length: 3 }, (_, i) => schedule(`s${i}`, [item('밥', 10100)], { datetime: `2026-11-2${i}T18:00` }))
    const res = settleMeeting(meeting(three, ss))
    expect(res.total).toBe(30300)
    expect(res.adjust).toEqual({ a: -100, b: -100, c: -100 })
    expect(res.collected).toBe(30300)
  })

  it('올림: 목표도 모임 총액을 올림한 금액, 내림: 내림한 금액', () => {
    const ss = Array.from({ length: 4 }, (_, i) => schedule(`s${i}`, [item('밥', 10050)], { datetime: `2026-11-2${i}T18:00` }))
    const ceil = settleMeeting(meeting(three, ss, { roundMode: 'ceil' }))
    // 1인 3,350 → 올림 3,400 → 일정마다 +150, 총 40,800 → 목표 올림(40,200) = 40,200
    expect(ceil.rows[0].result.collected).toBe(10200)
    expect(ceil.collected).toBe(40200)
    expect(sum(ceil.adjust)).toBe(-600)
    const floor = settleMeeting(meeting(three, ss, { roundMode: 'floor' }))
    // 내림 3,300 → 총 39,600 → 목표 내림(40,200) = 40,200
    expect(floor.collected).toBe(40200)
    expect(sum(floor.adjust)).toBe(600)
  })

  it('단위 1원이고 나눠떨어지면 바뀌지 않는다', () => {
    const ss = [schedule('s', [item('밥', 9000)]), schedule('t', [item('술', 6000, true)], { datetime: '2026-11-29T18:00' })]
    const res = settleMeeting(meeting(three, ss, { roundUnit: 1 }))
    expect(res.adjust).toEqual({ a: 0, b: 0, c: 0 })
    expect(res.memberTotals).toEqual({ a: 5000, b: 5000, c: 5000 })
  })

  it('참여한 일정이 없는 멤버는 끝전을 받지 않는다', () => {
    const d = member('d', { excludedScheduleIds: ['s'] })
    const res = settleMeeting(meeting([...three, d], [schedule('s', [item('밥', 10000)])]))
    expect(res.adjust.d).toBe(0)
    expect(res.collected).toBe(10000)
  })

  it('총무·결제와 함께: 보낼 돈은 정리된 부담액 기준, 총무 끝전은 단위 미만만', () => {
    const ss = Array.from({ length: 8 }, (_, i) =>
      schedule(`s${i}`, [item('밥', 10000)], {
        datetime: `2026-11-2${i}T18:00`,
        payments: i === 0 ? [{ id: 'p', memberId: 'b', amount: 10000 }] : undefined,
      }),
    )
    const m = meeting(three, ss, { treasurerId: 'a' })
    const res = settleMeeting(m)
    const p = settlePayoff(m, res)!
    expect(p.rows.b).toEqual({ paid: 10000, send: 26700 - 10000 })
    expect(p.rows.c).toEqual({ paid: 0, send: 26600 })
    expect(p.rows.a).toEqual({ paid: 70000, send: -(16700 + 26600) })
    // 총무: 낸 돈 − 부담액 = 70,000 − 26,700 = 43,300 = 받을 돈 (끝전 0)
    expect(p.rows.a.paid - res.memberTotals.a).toBe(-p.rows.a.send)
  })
})

describe('끝전 정리는 고르게 돌아간다 (멤버 사이 차이 최대 1단위)', () => {
  const seven = ['박현구', '조영진', '김대원', '이유림', '이훈희', '최재우', '천우현'].map((id) => member(id))
  const sched = (i: number, amount: number) =>
    schedule(`s${i}`, [item('국수', amount)], { datetime: `2026-11-2${i}T12:00` })
  const spread = (o: Record<string, number>) => Math.max(...Object.values(o)) - Math.min(...Object.values(o))

  it('사용자 사례: 7단위를 7명에게 → 모두 −100', () => {
    // 1인 10,050 → 10,100 (일정마다 +350), 일정 2개 → +700
    const res = settleMeeting(meeting(seven, [sched(0, 70350), sched(1, 70350)]))
    expect(Object.values(res.adjust)).toEqual(Array(7).fill(-100))
    expect(res.collected).toBe(140700)
  })

  it('k < n (음수): 3단위만 반올림 차이가 큰 순서(같으면 멤버 순서)로 −100', () => {
    const res = settleMeeting(meeting(seven, [sched(0, 70350)]))
    expect(res.adjust).toEqual({ 박현구: -100, 조영진: -100, 김대원: -100, 이유림: 0, 이훈희: 0, 최재우: 0, 천우현: 0 })
  })

  it('k < n (양수): 내림 방식 3단위 → 앞 3명 +100', () => {
    const res = settleMeeting(meeting(seven, [sched(0, 70350)], { roundMode: 'floor' }))
    expect(Object.values(res.adjust).filter((v) => v === 100)).toHaveLength(3)
    expect(Object.values(res.adjust).filter((v) => v === 0)).toHaveLength(4)
    expect(res.collected).toBe(70300)
  })

  it('k > n (양수): 20단위/7명 → 모두 +200, 6명만 +300', () => {
    // 1인 10,099 → 내림 10,000, 일정 3개 → 목표 212,000 − 210,000 = +2,000
    const res = settleMeeting(meeting(seven, [sched(0, 70693), sched(1, 70693), sched(2, 70693)], { roundMode: 'floor' }))
    expect(Object.values(res.adjust).reduce((a, v) => a + v, 0)).toBe(2000)
    expect(Object.values(res.adjust).filter((v) => v === 300)).toHaveLength(6)
    expect(spread(res.adjust)).toBe(100)
  })

  it('k > n (음수): 올림 12단위/7명 → 모두 −100, 5명만 −200', () => {
    // 1인 10,010 → 올림 10,100, 일정 2개 → 141,400 − 목표 140,200 = −1,200
    const res = settleMeeting(meeting(seven, [sched(0, 70070), sched(1, 70070)], { roundMode: 'ceil' }))
    expect(Object.values(res.adjust).reduce((a, v) => a + v, 0)).toBe(-1200)
    expect(Object.values(res.adjust).filter((v) => v === -200)).toHaveLength(5)
    expect(spread(res.adjust)).toBe(100)
  })

  it('반올림 차이가 다른 멤버가 섞여도 한 사람만 두 번 깎이지 않는다', () => {
    const sober = seven.map((m, i) => (i === 1 ? { ...m, nonDrinker: true } : m))
    const ss = [
      schedule('a', [item('국수', 70350), item('소주', 6000, true)]),
      schedule('b', [item('국수', 70350)], { datetime: '2026-11-29T12:00' }),
    ]
    const res = settleMeeting(meeting(sober, ss))
    expect(spread(res.adjust)).toBeLessThanOrEqual(100)
  })
})
