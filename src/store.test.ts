import { beforeEach, describe, expect, it } from 'vitest'
import { actions, useStore } from './store'
import { cloneMeeting, cloneSchedule } from './lib/duplicate'
import type { Meeting } from './types'

const sample = (): Meeting => ({
  id: 'm1',
  name: '제주 여행',
  description: '설명',
  startDate: '2026-11-01',
  endDate: '2026-11-03',
  roundUnit: 10,
  roundMode: 'round',
  color: 'sky',
  members: [
    { id: 'a', name: '가', nonDrinker: false, excludedScheduleIds: ['s2'] },
    { id: 'b', name: '나', nonDrinker: true, excludedScheduleIds: [] },
  ],
  schedules: [
    {
      id: 's1',
      title: '고깃집',
      datetime: '2026-11-01T18:00',
      place: '제주',
      memo: '',
      soberMemberIds: ['a'],
      items: [{ id: 'i1', name: '삼겹살', amount: 30000, isAlcohol: false, excludedMemberIds: ['b'] }],
    },
    { id: 's2', title: '노래방', datetime: '2026-11-01T21:00', place: '', memo: '', soberMemberIds: [], items: [] },
  ],
  createdAt: 1,
  updatedAt: 1,
})

describe('cloneMeeting', () => {
  it('멤버·일정·품목 id 를 새로 만들고 서로 가리키는 id 를 다시 잇는다', () => {
    const src = sample()
    const before = JSON.stringify(src)
    const c = cloneMeeting(src, 100)

    expect(JSON.stringify(src)).toBe(before) // 원본 그대로
    expect(c.id).not.toBe(src.id)
    expect(c.name).toBe('제주 여행 (사본)')
    expect(c).toMatchObject({ description: '설명', startDate: '2026-11-01', color: 'sky', createdAt: 100, updatedAt: 100 })

    const [a, b] = c.members
    const [s1, s2] = c.schedules
    const oldIds = ['m1', 'a', 'b', 's1', 's2', 'i1']
    for (const id of [a.id, b.id, s1.id, s2.id, s1.items[0].id]) expect(oldIds).not.toContain(id)

    expect(a).toMatchObject({ name: '가', excludedScheduleIds: [s2.id] })
    expect(b).toMatchObject({ name: '나', nonDrinker: true })
    expect(s1.soberMemberIds).toEqual([a.id])
    expect(s1.items[0]).toMatchObject({ name: '삼겹살', amount: 30000, excludedMemberIds: [b.id] })
    expect(s1.title).toBe('고깃집') // 모임 안 일정 제목은 그대로

    // 배열을 공유하지 않는다
    c.members[0].excludedScheduleIds.push('x')
    c.schedules[0].items[0].excludedMemberIds.push('x')
    expect(JSON.stringify(src)).toBe(before)
  })
})

describe('cloneSchedule', () => {
  it('일정·품목 id 만 새로, 멤버 id 는 그대로', () => {
    const src = sample().schedules[0]
    const before = JSON.stringify(src)
    const c = cloneSchedule(src, 'new')
    expect(c.id).toBe('new')
    expect(c.title).toBe('고깃집 (사본)')
    expect(c.items[0].id).not.toBe('i1')
    expect(c.items[0].excludedMemberIds).toEqual(['b'])
    expect(c.soberMemberIds).toEqual(['a'])
    c.items[0].excludedMemberIds.push('x')
    expect(JSON.stringify(src)).toBe(before)
  })
})

describe('store 일괄 복제·삭제', () => {
  beforeEach(() => {
    const m2 = { ...sample(), id: 'm2', name: '둘', members: [], schedules: [] }
    useStore.setState({ meetings: [sample(), m2], presets: [] })
  })

  it('duplicateMeetings — 각 원본 바로 뒤에 사본', () => {
    const ids = actions.duplicateMeetings(['m2', 'm1', 'none'])
    const list = useStore.getState().meetings
    expect(ids).toHaveLength(2)
    expect(list.map((m) => m.id)).toEqual(['m1', ids[1], 'm2', ids[0]])
    expect(list[1].name).toBe('제주 여행 (사본)')
    expect(list[0]).toEqual(sample())
  })

  it('deleteMeetings / deleteMeeting', () => {
    actions.deleteMeetings(['m1', 'm2'])
    expect(useStore.getState().meetings).toEqual([])
    useStore.setState({ meetings: [sample()] })
    actions.deleteMeeting('m1')
    expect(useStore.getState().meetings).toEqual([])
  })

  it('duplicateSchedules — 같은 모임 안 원본 바로 뒤, 불참 멤버도 이어 준다', () => {
    const [sid] = actions.duplicateSchedules('m1', ['s2'])
    const m = useStore.getState().meetings[0]
    expect(m.schedules.map((s) => s.id)).toEqual(['s1', 's2', sid])
    expect(m.schedules[2].title).toBe('노래방 (사본)')
    expect(m.members[0].excludedScheduleIds).toEqual(['s2', sid])
    expect(m.members[1].excludedScheduleIds).toEqual([])
  })

  it('deleteSchedules — 일정과 멤버 불참 기록을 함께 지운다', () => {
    actions.deleteSchedules('m1', ['s1', 's2'])
    const m = useStore.getState().meetings[0]
    expect(m.schedules).toEqual([])
    expect(m.members[0].excludedScheduleIds).toEqual([])
    expect(useStore.getState().meetings[1].id).toBe('m2')
  })
})
