import { describe, expect, it } from 'vitest'
import type { Meeting } from '../types'
import { fitsKakaoShare, KAKAO_SHARE_LIMIT, kakaoShareSize } from './kakao'
import { settleMeeting } from './settle'

const BASE = 'https://0-0jay.github.io/DutchPunch/#/v/z'
const text = '[더치펀치] 제주 여행\n2026.11.28(토)\n총 100,000원 · 2명\n\n철수 50,000원\n영희 50,000원'

describe('카톡 공유 크기', () => {
  it('템플릿 JSON 을 URL 인코딩한 길이로 잰다', () => {
    const link = BASE + 'abc'
    const json = JSON.stringify({
      object_type: 'text',
      text,
      link: { web_url: link, mobile_web_url: link },
      button_title: '상세 내역 보기',
    })
    expect(kakaoShareSize(text, link)).toBe(encodeURIComponent(json).length)
  })

  it('한도 바로 아래는 공유되고, 바로 위는 막힌다', () => {
    // 링크 글자 하나가 늘면 크기는 2 늘어난다(web_url·mobile_web_url)
    let n = 0
    while (kakaoShareSize(text, BASE + 'a'.repeat(n + 1)) <= KAKAO_SHARE_LIMIT) n++
    const under = BASE + 'a'.repeat(n)
    const over = BASE + 'a'.repeat(n + 1)
    expect(kakaoShareSize(text, under)).toBeLessThanOrEqual(KAKAO_SHARE_LIMIT)
    expect(kakaoShareSize(text, under)).toBeGreaterThanOrEqual(KAKAO_SHARE_LIMIT - 1)
    expect(kakaoShareSize(text, over)).toBeGreaterThan(KAKAO_SHARE_LIMIT)

    const m: Meeting = {
      id: 'm',
      name: '제주 여행',
      description: '',
      startDate: '2026-11-28',
      endDate: '',
      members: [{ id: 'a', name: '철수', nonDrinker: false, excludedScheduleIds: [] }],
      schedules: [],
      roundUnit: 100,
      roundMode: 'round',
      createdAt: 0,
      updatedAt: 0,
    }
    const r = settleMeeting(m)
    expect(fitsKakaoShare(m, r, BASE + 'a'.repeat(100))).toBe(true)
    expect(fitsKakaoShare(m, r, BASE + 'a'.repeat(KAKAO_SHARE_LIMIT))).toBe(false)
  })

  it('로컬 주소 링크도 배포 주소로 바꿔서 잰다', () => {
    const m: Meeting = {
      id: 'm', name: 'x', description: '', startDate: '2026-11-28', endDate: '',
      members: [], schedules: [], roundUnit: 100, roundMode: 'round', createdAt: 0, updatedAt: 0,
    }
    const r = settleMeeting(m)
    const tail = '#/v/z' + 'a'.repeat(2000)
    expect(fitsKakaoShare(m, r, 'http://192.168.0.238:5173/' + tail)).toBe(
      fitsKakaoShare(m, r, 'https://0-0jay.github.io/DutchPunch/' + tail),
    )
  })
})
