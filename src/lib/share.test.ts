import { describe, expect, it } from 'vitest'
import type { Meeting } from '../types'
import { buildKakaoText, buildSummaryText, toPublicLink } from './share'
import { settleMeeting } from './settle'

const meetingOf = (names: string[]): Meeting => ({
  id: 'm',
  name: '제주 여행',
  description: '',
  startDate: '2026-11-28',
  endDate: '2026-11-30',
  members: names.map((n, i) => ({ id: `p${i}`, name: n, nonDrinker: false, excludedScheduleIds: [] })),
  schedules: [
    {
      id: 's',
      title: '1차',
      datetime: '2026-11-28T19:00',
      place: '',
      memo: '',
      soberMemberIds: [],
      items: [{ id: 'i', name: '삼겹살', amount: 1234567, isAlcohol: false, excludedMemberIds: [] }],
    },
  ],
  roundUnit: 100,
  roundMode: 'round',
  createdAt: 1,
  updatedAt: 1,
})

describe('카톡 공유 메시지', () => {
  it('짧으면 멤버 금액을 모두 싣는다', () => {
    const m = meetingOf(['철수', '영희'])
    const text = buildKakaoText(m, settleMeeting(m))
    expect(text.split('\n')[0]).toBe('[더치펀치] 제주 여행')
    expect(text).toContain('철수 ')
    expect(text).toContain('영희 ')
    expect(text).not.toContain('외 ')
  })

  it('200자를 넘으면 뒤쪽 멤버를 외 N명으로 줄인다', () => {
    const names = Array.from({ length: 20 }, (_, i) => `멤버이름${i + 1}`)
    const m = meetingOf(names)
    const text = buildKakaoText(m, settleMeeting(m))
    expect(text.length).toBeLessThanOrEqual(200)
    const shown = text.split('\n').filter((l) => l.startsWith('멤버이름')).length
    expect(text.endsWith(`외 ${20 - shown}명`)).toBe(true)
    expect(shown).toBeGreaterThan(0)
  })
})

describe('총무가 있을 때 공유 문구', () => {
  const withTreasurer = (names: string[]): Meeting => {
    const m = meetingOf(names)
    m.treasurerId = 'p0'
    m.schedules[0].items[0].amount = 70000
    m.schedules[0].payments = [{ id: 'x', memberId: 'p1', amount: 50000 }]
    return m
  }

  it('총무에게 보낼 금액 기준으로 싣고, 더 낸 멤버는 받을 금액으로 싣는다', () => {
    const m = withTreasurer(['철수', '영희', '민수', '지영', '준호', '서연', '하늘'])
    const lines = buildSummaryText(m, settleMeeting(m)).split('\n')
    expect(lines).toContain('총무 철수에게 보낼 금액')
    expect(lines).toContain('영희 받을 40,000원')
    expect(lines).toContain('민수 10,000원')
    expect(lines.some((l) => l.startsWith('철수 '))).toBe(false)
  })

  it('카톡 문구도 200자 안쪽으로 줄인다', () => {
    const names = Array.from({ length: 20 }, (_, i) => `멤버이름${i + 1}`)
    const m = withTreasurer(names)
    const text = buildKakaoText(m, settleMeeting(m))
    expect(text.length).toBeLessThanOrEqual(200)
    expect(text).toContain('총무 멤버이름1에게 보낼 금액')
    const shown = text.split('\n').filter((l) => l.startsWith('멤버이름')).length
    expect(text.endsWith(`외 ${19 - shown}명`)).toBe(true)
  })
})

describe('카톡 공유 링크', () => {
  it('로컬 개발 주소 링크는 배포 주소로 바꾼다', () => {
    expect(toPublicLink('http://localhost:5173/#/v/abc')).toBe('https://0-0jay.github.io/DutchPunch/#/v/abc')
    expect(toPublicLink('http://192.168.0.238:5173/#/v/abc')).toBe('https://0-0jay.github.io/DutchPunch/#/v/abc')
  })

  it('배포 주소 링크는 그대로 둔다', () => {
    const link = 'https://0-0jay.github.io/DutchPunch/#/v/abc'
    expect(toPublicLink(link)).toBe(link)
  })
})
