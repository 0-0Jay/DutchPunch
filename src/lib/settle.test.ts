import { describe, expect, it } from 'vitest'
import { roundTo, settleMeeting, settleSchedule } from './settle'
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
  qty: 1,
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

  it('멤버 비음주 체크도 같은 결과', () => {
    const m2 = meeting(
      ids.map((id) => member(id, { nonDrinker: id === '이유준' || id === '조영진' })),
      [schedule('고깃집', [item('식사', 200000), item('술', 50000, true)])],
    )
    const res = settleMeeting(m2)
    expect(res.memberTotals['김대원']).toBe(26300)
    expect(res.memberTotals['조영진']).toBe(20000)
    expect(res.collected).toBe(250400)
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
