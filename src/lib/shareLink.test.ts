import { describe, expect, it } from 'vitest'
import type { Meeting } from '../types'
import { decodeMeeting, encodeMeeting } from './shareLink'
import { settleMeeting, settlePayoff } from './settle'

const meeting: Meeting = {
  id: 'mx',
  name: '제주 여행',
  description: '개인 메모',
  startDate: '2026-11-28',
  endDate: '2026-11-30',
  members: [
    { id: 'a', name: '철수', nonDrinker: false, excludedScheduleIds: [] },
    { id: 'b', name: '영희', nonDrinker: true, excludedScheduleIds: [] },
    { id: 'c', name: '민수', nonDrinker: false, excludedScheduleIds: ['s2'] },
    { id: 'd', name: '지영', nonDrinker: false, excludedScheduleIds: [] },
  ],
  schedules: [
    {
      id: 's2',
      title: '2차 노래방',
      datetime: '2026-11-28T22:00',
      place: '',
      memo: '메모',
      soberMemberIds: ['d'],
      items: [
        { id: 'i5', name: '노래방', amount: 30000, isAlcohol: false, excludedMemberIds: [] },
        { id: 'i6', name: '맥주(2개)', amount: 9000, isAlcohol: true, excludedMemberIds: [] },
      ],
    },
    {
      id: 's1',
      title: '1차 고깃집',
      datetime: '2026-11-28T19:00',
      place: '흑돼지집',
      memo: '',
      soberMemberIds: [],
      items: [
        { id: 'i1', name: '삼겹살(3개)', amount: 45000, isAlcohol: false, excludedMemberIds: [] },
        { id: 'i2', name: '참이슬(4개)', amount: 20000, isAlcohol: true, excludedMemberIds: ['c'] },
        { id: 'i3', name: '공기밥', amount: 3000, isAlcohol: false, excludedMemberIds: ['a', 'd'] },
        { id: 'i4', name: '쿠폰할인', amount: -3000, isAlcohol: false, excludedMemberIds: [] },
      ],
    },
  ],
  roundUnit: 100,
  roundMode: 'round',
  createdAt: 1,
  updatedAt: 2,
}

const totalsByName = (m: Meeting) => {
  const r = settleMeeting(m)
  return m.members.map((x) => [x.name, r.memberTotals[x.id]])
}
const rowsOf = (m: Meeting) =>
  settleMeeting(m).rows.map(({ schedule: s, result: r }) => [
    s.title,
    s.datetime,
    s.place,
    r.total,
    r.collected,
    r.unassigned,
    s.items.map((i) => [i.name, i.amount, i.isAlcohol, i.excludedMemberIds.length]),
    r.participants.map((p) => [p.name, r.shares[p.id].amount]),
  ])

describe('정산 상세 공유 링크', () => {
  it('묶었다 풀면 정산 결과가 같다', async () => {
    const code = await encodeMeeting(meeting)
    expect(code).toMatch(/^z[A-Za-z0-9_-]+$/)
    const back = await decodeMeeting(code)
    expect(back.name).toBe('제주 여행')
    expect([back.startDate, back.endDate, back.roundUnit, back.roundMode]).toEqual(['2026-11-28', '2026-11-30', 100, 'round'])
    expect(back.description).toBe('')
    expect(back.schedules.every((s) => s.memo === '')).toBe(true)
    expect(totalsByName(back)).toEqual(totalsByName(meeting))
    expect(rowsOf(back)).toEqual(rowsOf(meeting))
  })

  it('잘못된 링크는 실패한다', async () => {
    await expect(decodeMeeting('')).rejects.toThrow()
    await expect(decodeMeeting('zzzz')).rejects.toThrow()
    await expect(decodeMeeting('xabc')).rejects.toThrow()
  })

  it('12명·일정 5개·품목 40개도 링크가 2,000자 안쪽', async () => {
    const names = ['김민준', '이서연', '박도윤', '최하은', '정시우', '강지아', '조예준', '윤수아', '장주원', '임하린', '한지호', '오채원']
    const foods = ['삼겹살', '목살', '항정살', '된장찌개', '공기밥', '냉면', '참이슬', '카스', '하이볼', '감자튀김', '치킨', '노래방', '음료수', '안주']
    const big: Meeting = {
      ...meeting,
      members: names.map((n, i) => ({ id: `p${i}`, name: n, nonDrinker: i % 5 === 0, excludedScheduleIds: i % 4 === 0 ? ['t4'] : [] })),
      schedules: Array.from({ length: 5 }, (_, s) => ({
        id: `t${s}`,
        title: `${s + 1}차 모임장소`,
        datetime: `2026-11-2${s}T19:00`,
        place: '서울 마포구',
        memo: '',
        soberMemberIds: [],
        items: Array.from({ length: 8 }, (_, k) => ({
          id: `t${s}k${k}`,
          name: `${foods[(s * 8 + k) % foods.length]}(${(k % 3) + 1}개)`,
          amount: 7000 + ((s * 13 + k * 7) % 20) * 1500,
          isAlcohol: foods[(s * 8 + k) % foods.length].match(/참이슬|카스|하이볼/) !== null,
          excludedMemberIds: k === 3 ? ['p1', 'p2'] : [],
        })),
      })),
    }
    const code = await encodeMeeting(big)
    console.log(`큰 모임 링크 데이터 길이: ${code.length}자`)
    expect(code.length).toBeLessThan(2000)
    expect(totalsByName(await decodeMeeting(code))).toEqual(totalsByName(big))
  })

  it('총무·결제 기록도 묶었다 풀면 송금 결과가 같다(v2)', async () => {
    const m: Meeting = {
      ...meeting,
      treasurerId: 'a',
      schedules: meeting.schedules.map((s) =>
        s.id === 's1'
          ? { ...s, payments: [{ id: 'q1', memberId: 'b', amount: 30000 }, { id: 'q2', memberId: 'd', amount: 5000 }] }
          : s,
      ),
    }
    const back = await decodeMeeting(await encodeMeeting(m))
    expect(back.treasurerId).toBe('m0')
    const sendsByName = (x: Meeting) => {
      const p = settlePayoff(x, settleMeeting(x))!
      return x.members.map((mm) => [mm.name, p.rows[mm.id].paid, p.rows[mm.id].send])
    }
    expect(sendsByName(back)).toEqual(sendsByName(m))
  })

  it('품목과 연결된 결제는 품목을 가리킨 채로 오가고, 품목 순번이 없는 예전 v2 링크도 열린다', async () => {
    const m: Meeting = {
      ...meeting,
      treasurerId: 'a',
      schedules: meeting.schedules.map((s) =>
        s.id === 's1'
          ? { ...s, payments: [{ id: 'q1', memberId: 'b', amount: 1, itemId: 'i2' }, { id: 'q2', memberId: 'd', amount: 5000 }] }
          : s,
      ),
    }
    const back = await decodeMeeting(await encodeMeeting(m))
    const s1 = back.schedules.find((s) => s.title === '1차 고깃집')!
    const [p1, p2] = s1.payments!
    expect(s1.items.find((it) => it.id === p1.itemId)?.name).toBe('참이슬(4개)')
    expect(p1.amount).toBe(20000)
    expect(p2.itemId).toBeUndefined()
    const paidByName = (x: Meeting) => {
      const p = settlePayoff(x, settleMeeting(x))!
      return x.members.map((mm) => [mm.name, p.rows[mm.id].paid, p.rows[mm.id].send])
    }
    expect(paidByName(back)).toEqual(paidByName(m))
    // 예전 v2 링크(결제 = [멤버, 금액])
    const v2 = [2, '옛 모임', '2026-11-01', '', 100, 'round', [['갑', 0, []], ['을', 0, []]], [['1차', '2026-11-01T19:00', '', [], [['밥', 20000, 0, []]], [[1, 20000]]]], 0]
    const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(v2))))
    const old = await decodeMeeting('j' + b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))
    expect(old.schedules[0].payments).toEqual([{ id: 's0p0', memberId: 'm1', amount: 20000 }])
    expect(settlePayoff(old, settleMeeting(old))!.rows.m1).toEqual({ paid: 20000, send: -10000 })
  })

  it('총무도 결제도 없으면 예전(v1) 형식으로 싣고, v1 링크는 계속 열린다', async () => {
    const back = await decodeMeeting(await encodeMeeting(meeting))
    expect(back.treasurerId).toBeUndefined()
    expect(back.schedules.every((s) => s.payments === undefined)).toBe(true)
    // 예전 앱이 만든 v1(압축 없음) 링크
    const v1 = [1, '옛 모임', '2026-11-01', '', 100, 'round', [['갑', 0, []], ['을', 1, []]], [['1차', '2026-11-01T19:00', '', [], [['밥', 20000, 0, []]]]]]
    const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(v1))))
    const old = await decodeMeeting('j' + b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))
    expect(old.name).toBe('옛 모임')
    expect(settleMeeting(old).memberTotals).toEqual({ m0: 10000, m1: 10000 })
    expect(settlePayoff(old, settleMeeting(old))).toBeNull()
  })
})
