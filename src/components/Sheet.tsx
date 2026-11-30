import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'
import { sheetHistory } from './sheetHistory'

interface Props {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** 화면 높이를 거의 다 쓰는 큰 시트 */
  tall?: boolean
}

let openCount = 0

/** 아래에서 올라오는 팝업. 부모가 열 때만 렌더링한다 ({open && <Sheet/>}) */
export default function Sheet({ title, onClose, children, footer, tall }: Props) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    openCount++
    document.body.classList.add('no-scroll')
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    // 기기 뒤로가기로 이 팝업만 닫히게 기록에 연결
    const release = sheetHistory.open(() => closeRef.current())
    return () => {
      release()
      window.removeEventListener('keydown', onKey)
      if (--openCount === 0) document.body.classList.remove('no-scroll')
    }
  }, [])

  return createPortal(
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={`sheet${tall ? ' tall' : ''}`} role="dialog" aria-modal="true">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">
            <Icon name="close" />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
