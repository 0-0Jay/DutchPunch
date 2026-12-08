import { describe, expect, it } from 'vitest'
import type { Meeting } from '../types'
import { fitsKakaoShare, KAKAO_SHARE_LIMIT, kakaoShareSize } from './kakao'
import { settleMeeting } from './settle'
import { buildKakaoText } from './share'

const PUB = 'https://0-0jay.github.io/DutchPunch/'
const linkOf = (len: number) => {
  const head = PUB + '#/v/z'
  return head + 'a'.repeat(Math.max(0, len - head.length))
}

// 7명 · 일정 12개 — 카톡 문구가 200자에 가깝게 차는 모임 (가짜 이름)
const meeting: Meeting = {
  id: 'm',
  name: '3일 여행 바닷가 모임',
  description: '',
  startDate: '2026-11-20',
  endDate: '2026-11-22',
  members: ['가나다', '라마바', '사아자', '차카타', '파하가', '나다라', '마바사'].map((n, i) => ({
    id: `p${i}`,
    name: n,
    nonDrinker: false,
    excludedScheduleIds: [],
  })),
  schedules: Array.from({ length: 12 }, (_, s) => ({
    id: `s${s}`,
    title: `${s + 1}차`,
    datetime: `2026-11-2${s % 3}T1${s % 10}:00`,
    place: '',
    memo: '',
    soberMemberIds: [],
    items: [{ id: `i${s}`, name: '식사', amount: 123456 + s * 1111, isAlcohol: false, excludedMemberIds: [] }],
  })),
  roundUnit: 100,
  roundMode: 'round',
  createdAt: 0,
  updatedAt: 0,
}
const result = settleMeeting(meeting)

describe('카톡 공유 크기 (SDK 모바일 검사 실측 기준)', () => {
  it('링크 9번 + 문구 JSON 3번 + 고정 2,000 으로 잰다', () => {
    const text = '가\n나'
    expect(kakaoShareSize(text, 'x'.repeat(100))).toBe(900 + JSON.stringify(text).length * 3 + 2000)
  })

  it('실패한 모임과 같은 모양(링크 1,163자 · 문구 144자)은 막힌다', () => {
    const text = '가'.repeat(144)
    // 실측 12,657자(고정 1,722) → 고정 2,000 으로 12,935
    expect(kakaoShareSize(text, linkOf(1163))).toBe(1163 * 9 + 146 * 3 + 2000)
    expect(kakaoShareSize(text, linkOf(1163))).toBeGreaterThan(KAKAO_SHARE_LIMIT)
    expect(fitsKakaoShare(meeting, result, linkOf(1163))).toBe(false)
  })

  it('링크 길이 경계: 바로 아래는 공유되고 1자만 길어도 막힌다', () => {
    const text = buildKakaoText(meeting, result)
    expect(text.length).toBeGreaterThan(150)
    let len = 100
    while (kakaoShareSize(text, linkOf(len + 1)) <= KAKAO_SHARE_LIMIT) len++
    expect(fitsKakaoShare(meeting, result, linkOf(len))).toBe(true)
    expect(fitsKakaoShare(meeting, result, linkOf(len + 1))).toBe(false)
    // 200자 가까운 문구면 링크 820자 남짓까지
    expect(len).toBeGreaterThan(780)
    expect(len).toBeLessThan(860)
  })

  it('짧은 모임 링크는 공유되고, 긴 링크는 막힌다', () => {
    expect(fitsKakaoShare(meeting, result, linkOf(300))).toBe(true)
    expect(fitsKakaoShare(meeting, result, linkOf(600))).toBe(true)
    expect(fitsKakaoShare(meeting, result, linkOf(900))).toBe(false)
    expect(fitsKakaoShare(meeting, result, linkOf(2000))).toBe(false)
  })

  it('로컬 주소 링크는 배포 주소로 바꿔서 잰다', () => {
    const tail = '#/v/z' + 'a'.repeat(780)
    expect(fitsKakaoShare(meeting, result, 'http://192.168.0.238:5173/' + tail)).toBe(
      fitsKakaoShare(meeting, result, PUB + tail),
    )
  })
})
