import Sheet from './Sheet'
import { actions } from '../store'
import type { Meeting, Schedule } from '../types'
import { attendanceOf, itemPayers, participantsOf } from '../lib/settle'
import { won } from '../lib/format'

interface Props {
  meeting: Meeting
  schedule: Schedule
  itemId: string
  onClose: () => void
}

/** 품목별 예외 인원 (비음주·알레르기·안 먹음 등) */
export default function ItemExceptionModal({ meeting, schedule, itemId, onClose }: Props) {
  const item = schedule.items.find((i) => i.id === itemId)
  if (!item) return null
  const participants = participantsOf(meeting, schedule)
  const payers = itemPayers(meeting, schedule, item)

  return (
    <Sheet
      title={item.name}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn ghost"
            onClick={() => actions.clearItemExcluded(meeting.id, schedule.id, item.id)}
          >
            전체 포함
          </button>
          <button type="button" className="btn primary grow" onClick={onClose}>
            확인
          </button>
        </>
      }
    >
      <div className="exc-head">
        <span className={`chip ${item.isAlcohol ? 'alc on' : ''}`}>{item.isAlcohol ? '주류' : '일반'}</span>
        <strong>{won(item.amount)}</strong>
        <span className="muted">
          {payers.length ? `${payers.length}명 · 1인 ${won(item.amount / payers.length)}` : '부담 인원 없음'}
        </span>
      </div>
      <ul className="check-list">
        {participants.map((m) => {
          const sober = item.isAlcohol && attendanceOf(m, schedule) === 'sober'
          const checked = !sober && !item.excludedMemberIds.includes(m.id)
          return (
            <li key={m.id}>
              <label className={`check-row${sober ? ' disabled' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={sober}
                  onChange={() =>
                    actions.setItemExcluded(meeting.id, schedule.id, item.id, m.id, checked)
                  }
                />
                <span className="grow">
                  <b>{m.name}</b>
                </span>
                {sober && <em className="tag sober">비음주</em>}
              </label>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
