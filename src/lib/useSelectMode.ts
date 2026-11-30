import { useEffect, useState } from 'react'
import { sheetHistory } from '../components/sheetHistory'

/**
 * 목록 선택 모드. ids 는 지금 목록에 있는 항목 id (화면 순서).
 * 선택 모드인 동안은 팝업처럼 기록에 연결해 기기 뒤로가기·Esc 로 끝나게 한다.
 */
export function useSelectMode(ids: string[]) {
  const [picked, setPicked] = useState<string[] | null>(null)
  const selecting = picked !== null

  useEffect(() => {
    if (!selecting) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicked(null)
    }
    window.addEventListener('keydown', onKey)
    const release = sheetHistory.open(() => setPicked(null))
    return () => {
      release()
      window.removeEventListener('keydown', onKey)
    }
  }, [selecting])

  // 지워진 항목은 빼고, 목록 순서대로
  const selected = picked ? ids.filter((id) => picked.includes(id)) : []
  const allSelected = isAllSelected(ids, selected)

  return {
    selecting,
    selected,
    allSelected,
    /** 일부·0개면 전부 선택, 전부면 전부 해제 (선택 모드는 유지) */
    toggleAll: () => setPicked(toggleAllIds(ids, selected)),
    isSelected: (id: string) => selected.includes(id),
    /** 꾹 누름 — 선택 모드로 들어가며 그 항목을 켠다 */
    start: (id: string) => setPicked((p) => (p ? (p.includes(id) ? p : [...p, id]) : [id])),
    toggle: (id: string) => setPicked((p) => p && (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])),
    exit: () => setPicked(null),
  }
}

export type SelectMode = ReturnType<typeof useSelectMode>

export const isAllSelected = (ids: string[], selected: string[]) =>
  ids.length > 0 && ids.every((id) => selected.includes(id))

export const toggleAllIds = (ids: string[], selected: string[]) => (isAllSelected(ids, selected) ? [] : [...ids])
