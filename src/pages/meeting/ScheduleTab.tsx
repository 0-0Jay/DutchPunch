import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Meeting } from '../../types'
import { actions } from '../../store'
import type { MeetingResult } from '../../lib/settle'
import { fmtDate, fmtTime, num, won } from '../../lib/format'
import Icon from '../../components/Icon'
import ScheduleFormModal from '../../components/ScheduleFormModal'
import SelectBar from '../../components/SelectBar'
import { toast } from '../../components/Toast'
import { useLongPress } from '../../lib/useLongPress'
import { useSelectMode, type SelectMode } from '../../lib/useSelectMode'

interface Props {
  meeting: Meeting
  result: MeetingResult
}

export default function ScheduleTab({ meeting, result }: Props) {
  const nav = useNavigate()
  const [adding, setAdding] = useState(false)
  const sel = useSelectMode(result.rows.map((r) => r.schedule.id))

  const copySelected = () => {
    const n = actions.duplicateSchedules(meeting.id, sel.selected).length
    sel.exit()
    toast(`${n}개 복사했습니다`)
  }
  const deleteSelected = () => {
    const ids = sel.selected
    const one = ids.length === 1 ? meeting.schedules.find((s) => s.id === ids[0]) : undefined
    if (!window.confirm(one ? `'${one.title}' 일정을 삭제할까요?` : `일정 ${ids.length}개를 삭제할까요?`)) return
    actions.deleteSchedules(meeting.id, ids)
    sel.exit()
    toast(`${ids.length}개 삭제했습니다`)
  }

  const groups: { date: string; rows: MeetingResult['rows'] }[] = []
  for (const row of result.rows) {
    const date = row.schedule.datetime.slice(0, 10)
    const last = groups.at(-1)
    if (last && last.date === date) last.rows.push(row)
    else groups.push({ date, rows: [row] })
  }

  return (
    <>
      {groups.map((g) => (
        <section key={g.date} className="day">
          <h3 className="day-title">{fmtDate(g.date)}</h3>
          <ul className="timeline">
            {g.rows.map((row) => (
              <ScheduleRow key={row.schedule.id} meetingId={meeting.id} row={row} sel={sel} />
            ))}
          </ul>
        </section>
      ))}

      {result.rows.length > 0 ? (
        <>
          <div className="sum-bar">
            <span>합계</span>
            <strong>{won(result.total)}</strong>
          </div>
          {!sel.selecting && (
            <button className="fab" onClick={() => setAdding(true)}>
              <Icon name="plus" />
              일정 추가
            </button>
          )}
        </>
      ) : (
        <div className="empty sm">
          <button className="btn primary" onClick={() => setAdding(true)}>
            <Icon name="plus" />
            일정 추가
          </button>
        </div>
      )}

      {sel.selecting && (
        <SelectBar
          count={sel.selected.length}
          allSelected={sel.allSelected}
          onToggleAll={sel.toggleAll}
          onCopy={copySelected}
          onDelete={deleteSelected}
          onClose={sel.exit}
        />
      )}

      {adding && (
        <ScheduleFormModal
          meeting={meeting}
          onClose={() => setAdding(false)}
          onCreated={(sid) => nav(`/m/${meeting.id}/s/${sid}`)}
        />
      )}
    </>
  )
}

function ScheduleRow({ meetingId, row, sel }: { meetingId: string; row: MeetingResult['rows'][number]; sel: SelectMode }) {
  const { schedule: s, result: r } = row
  const press = useLongPress(() => sel.start(s.id))
  return (
    <li>
      <Link
        to={`/m/${meetingId}/s/${s.id}`}
        className={`tl-item pressable${sel.isSelected(s.id) ? ' selected' : ''}`}
        {...press}
        onClick={(e) => {
          if (!sel.selecting) return
          e.preventDefault()
          sel.toggle(s.id)
        }}
      >
        {sel.selecting && (
          <span className="sel-check">
            <Icon name="check" size={16} />
          </span>
        )}
        <span className="tl-time">{fmtTime(s.datetime)}</span>
        <span className="tl-body">
          <span className="tl-title">{s.title}</span>
          <span className="tl-sub">
            {[s.place, `${r.participants.length}명`, s.items.length ? `품목 ${s.items.length}` : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
        <span className="tl-amt">
          <strong>{won(r.total)}</strong>
          {r.alcoholTotal !== 0 && <small className="alc-text">주류 {num(r.alcoholTotal)}</small>}
          {r.unassigned !== 0 && <small className="warn-text">미배분 {num(r.unassigned)}</small>}
        </span>
      </Link>
    </li>
  )
}
