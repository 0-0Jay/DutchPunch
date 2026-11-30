import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Meeting } from '../../types'
import type { MeetingResult } from '../../lib/settle'
import { fmtDate, fmtTime, num, won } from '../../lib/format'
import Icon from '../../components/Icon'
import ScheduleFormModal from '../../components/ScheduleFormModal'

interface Props {
  meeting: Meeting
  result: MeetingResult
}

export default function ScheduleTab({ meeting, result }: Props) {
  const nav = useNavigate()
  const [adding, setAdding] = useState(false)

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
            {g.rows.map(({ schedule: s, result: r }) => (
              <li key={s.id}>
                <Link to={`/m/${meeting.id}/s/${s.id}`} className="tl-item">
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
          <button className="fab" onClick={() => setAdding(true)}>
            <Icon name="plus" />
            일정 추가
          </button>
        </>
      ) : (
        <div className="empty sm">
          <button className="btn primary" onClick={() => setAdding(true)}>
            <Icon name="plus" />
            일정 추가
          </button>
        </div>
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
