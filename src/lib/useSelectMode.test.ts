import { describe, expect, it } from 'vitest'
import { isAllSelected, toggleAllIds } from './useSelectMode'

describe('전체 선택 토글', () => {
  const ids = ['a', 'b', 'c']
  it('0개 → 전부 선택', () => {
    expect(isAllSelected(ids, [])).toBe(false)
    expect(toggleAllIds(ids, [])).toEqual(ids)
  })
  it('일부 → 전부 선택', () => {
    expect(isAllSelected(ids, ['b'])).toBe(false)
    expect(toggleAllIds(ids, ['b'])).toEqual(ids)
  })
  it('전부 → 전부 해제(빈 배열, 선택 모드 유지)', () => {
    expect(isAllSelected(ids, ['c', 'a', 'b'])).toBe(true)
    expect(toggleAllIds(ids, ['a', 'b', 'c'])).toEqual([])
  })
  it('목록에서 사라진 id 는 따지지 않는다', () => {
    expect(isAllSelected(['a'], ['a', 'gone'])).toBe(true)
  })
  it('빈 목록은 전부 선택으로 보지 않는다', () => {
    expect(isAllSelected([], [])).toBe(false)
  })
  it('원본 배열을 공유하지 않는다', () => {
    expect(toggleAllIds(ids, [])).not.toBe(ids)
  })
})
