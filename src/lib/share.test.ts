import { describe, expect, it } from 'vitest'
import type { Meeting } from '../types'
import { buildKakaoText, toPublicLink } from './share'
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
