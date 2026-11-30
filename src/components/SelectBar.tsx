import { createPortal } from 'react-dom'
import Icon from './Icon'

interface Props {
  count: number
  onCopy: () => void
  onDelete: () => void
  onClose: () => void
}

/** 선택 모드 상단 막대 — 화면 상단 막대 위에 덮어 띄운다 */
export default function SelectBar({ count, onCopy, onDelete, onClose }: Props) {
  return createPortal(
    <div className="select-bar" role="toolbar">
      <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">
        <Icon name="close" />
      </button>
      <strong className="select-count">{count}개 선택</strong>
      <button type="button" className="btn ghost sm" disabled={!count} onClick={onCopy}>
        <Icon name="copy" size={18} />
        복사
      </button>
      <button type="button" className="btn danger-ghost sm" disabled={!count} onClick={onDelete}>
        <Icon name="trash" size={18} />
        삭제
      </button>
    </div>,
    document.body,
  )
}
