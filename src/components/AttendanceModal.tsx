import Sheet from './Sheet'
import { actions } from '../store'
import type { Meeting, Schedule } from '../types'
import { attendanceOf, type Attendance } from '../lib/settle'

const OPTIONS: { v: Attendance; label: string }[] = [
  { v: 'drink', label: '음주' },
  { v: 'sober', label: '비음주' },
  { v: 'absent', label: '불참' },
]

interface Props {
  meeting: Meeting
  schedule: Schedule
  onClose: () => void
}

/** 일정별 참여 인원 — 정산표의 ○(음주) □(비음주) △(불참) */
export default function AttendanceModal({ meeting, schedule, onClose }: Props) {
  const states = meeting.members.map((m) => attendanceOf(m, schedule))
  const joined = states.filter((a) => a !== 'absent').length
  const drink = states.filter((a) => a === 'drink').length

  return (
    <Sheet
      title={`참여 ${joined}명 · 음주 ${drink}명`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={() => actions.setAllAttend(meeting.id, schedule.id)}>
            모두 참여
          </button>
          <button type="button" className="btn primary grow" onClick={onClose}>
            확인
          </button>
        </>
      }
    >
      <ul>
        {meeting.members.map((m, i) => (
          <li key={m.id} className="att-row">
            <span className="att-name">{m.name}</span>
            <div className="seg" role="radiogroup" aria-label={m.name}>
              {OPTIONS.map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={states[i] === o.v}
                  className={states[i] === o.v ? `on ${o.v}` : ''}
                  disabled={o.v === 'drink' && m.nonDrinker}
                  onClick={() => actions.setAttendance(meeting.id, schedule.id, m.id, o.v)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
