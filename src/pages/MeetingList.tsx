import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import type { Meeting } from '../types'
import { settleMeeting } from '../lib/settle'
import { fmtDateRange, won } from '../lib/format'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import MeetingFormModal from '../components/MeetingFormModal'

export default function MeetingList() {
  const meetings = useStore((s) => s.meetings)
  const nav = useNavigate()
  const [form, setForm] = useState<{ meeting?: Meeting } | null>(null)
  const sorted = useMemo(
    () => [...meetings].sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt - a.createdAt),
    [meetings],
  )

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <Logo size={30} />
          더치펀치
        </div>
        <Link to="/presets" className="btn ghost sm">
          <Icon name="users" size={18} />
          프리셋
        </Link>
      </header>

      <main className="content">
        {sorted.length === 0 ? (
          <div className="empty">
            <Logo size={76} />
            <button className="btn primary" onClick={() => setForm({})}>
              <Icon name="plus" />
              모임 추가
            </button>
          </div>
        ) : (
          <ul className="card-list">
            {sorted.map((m) => (
              <MeetingCard key={m.id} meeting={m} onEdit={() => setForm({ meeting: m })} />
            ))}
          </ul>
        )}
      </main>

      {sorted.length > 0 && (
        <button className="fab" onClick={() => setForm({})}>
          <Icon name="plus" />
          모임 추가
        </button>
      )}

      {form && (
        <MeetingFormModal meeting={form.meeting} onClose={() => setForm(null)} onCreated={(id) => nav(`/m/${id}`)} />
      )}
    </div>
  )
}

function MeetingCard({ meeting, onEdit }: { meeting: Meeting; onEdit: () => void }) {
  const total = useMemo(() => settleMeeting(meeting).total, [meeting])
  return (
    <li className={`card meeting-card${meeting.color ? ` tint-${meeting.color}` : ''}`}>
      <Link to={`/m/${meeting.id}`} className="card-link">
        <span className="mc-date">{fmtDateRange(meeting.startDate, meeting.endDate)}</span>
        <span className="mc-name">{meeting.name}</span>
        {meeting.description && <span className="mc-desc">{meeting.description}</span>}
        <span className="mc-meta">
          <span>
            <Icon name="users" size={14} />
            {meeting.members.length}명
          </span>
          <span>
            <Icon name="calendar" size={14} />
            일정 {meeting.schedules.length}
          </span>
          <strong className="mc-total">{won(total)}</strong>
        </span>
      </Link>
      <button className="icon-btn mc-edit" onClick={onEdit} aria-label={`${meeting.name} 수정`}>
        <Icon name="edit" size={18} />
      </button>
    </li>
  )
}
