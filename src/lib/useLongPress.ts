import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

const MOVE_TOLERANCE = 10

/**
 * 꾹 누르기 — 항목에 돌려준 핸들러를 그대로 펼쳐 넣는다 ({...press}).
 * - 손가락·마우스가 움직이거나 스크롤되면(pointercancel 포함) 취소한다.
 * - 길게 누르기 메뉴·끌기를 막는다. 글자 선택·iOS 메뉴는 CSS(.pressable)로 막는다.
 * - 꾹 누른 뒤 손을 뗄 때 들어오는 클릭은 삼킨다(항목이 열리지 않게).
 */
export function useLongPress(onLongPress: () => void, ms = 500) {
  const cb = useRef(onLongPress)
  cb.current = onLongPress
  const st = useRef({ timer: 0, x: 0, y: 0, fired: false })

  // 스크롤 리스너를 떼려면 같은 함수여야 하므로 한 번만 만든다
  const cancel = useCallback(function cancel() {
    window.clearTimeout(st.current.timer)
    st.current.timer = 0
    window.removeEventListener('scroll', cancel, true)
  }, [])
  useEffect(() => cancel, [cancel])

  return {
    onPointerDown(e: PointerEvent) {
      const s = st.current
      s.fired = false
      if (e.button !== 0) return
      cancel()
      s.x = e.clientX
      s.y = e.clientY
      window.addEventListener('scroll', cancel, { capture: true, passive: true })
      s.timer = window.setTimeout(() => {
        cancel()
        s.fired = true
        cb.current()
      }, ms)
    },
    onPointerMove(e: PointerEvent) {
      const s = st.current
      if (s.timer && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(e: MouseEvent) {
      e.preventDefault()
    },
    onDragStart(e: MouseEvent) {
      e.preventDefault()
    },
    onClickCapture(e: MouseEvent) {
      if (!st.current.fired) return
      st.current.fired = false
      e.preventDefault()
      e.stopPropagation()
    },
  }
}
