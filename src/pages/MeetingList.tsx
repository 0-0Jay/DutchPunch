import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { actions, useStore } from '../store'
import type { Meeting } from '../types'
import { settleMeeting } from '../lib/settle'
import { fmtDateRange, won } from '../lib/format'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import MeetingFormModal from '../components/MeetingFormModal'
import SelectBar from '../components/SelectBar'
import { toast } from '../components/Toast'
import { useLongPress } from '../lib/useLongPress'
import { useSelectMode, type SelectMode } from '../lib/useSelectMode'

export default function MeetingList() {
  const meetings = useStore((s) => s.meetings)
  const nav = useNavigate()
  const [form, setForm] = useState<{ meeting?: Meeting } | null>(null)
  const sorted = useMemo(
    () => [...meetings].sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt - a.createdAt),
    [meetings],
  )
  const sel = useSelectMode(sorted.map((m) => m.id))

  const copySelected = () => {
    const n = actions.duplicateMeetings(sel.selected).length
    sel.exit()
    toast(`${n}개 복사했습니다`)
  }
  const deleteSelected = () => {
    const ids = sel.selected
    const one = ids.length === 1 ? meetings.find((m) => m.id === ids[0]) : undefined
    if (!window.confirm(one ? `'${one.name}' 모임을 삭제할까요?` : `모임 ${ids.length}개를 삭제할까요?`)) return
    actions.deleteMeetings(ids)
    sel.exit()
    toast(`${ids.length}개 삭제했습니다`)
  }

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
              <MeetingCard key={m.id} meeting={m} sel={sel} onEdit={() => setForm({ meeting: m })} />
            ))}
          </ul>
        )}
      </main>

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

      {sorted.length > 0 && !sel.selecting && (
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

function MeetingCard({ meeting, sel, onEdit }: { meeting: Meeting; sel: SelectMode; onEdit: () => void }) {
  const total = useMemo(() => settleMeeting(meeting).total, [meeting])
  const press = useLongPress(() => sel.start(meeting.id))
  return (
    <li
      className={`card meeting-card pressable${meeting.color ? ` tint-${meeting.color}` : ''}${sel.isSelected(meeting.id) ? ' selected' : ''}`}
    >
      <Link
        to={`/m/${meeting.id}`}
        className="card-link"
        {...press}
        onClick={(e) => {
          if (!sel.selecting) return
          e.preventDefault()
          sel.toggle(meeting.id)
        }}
      >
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
      {sel.selecting ? (
        <span className="sel-check mc-check">
          <Icon name="check" size={16} />
        </span>
      ) : (
        <button className="icon-btn mc-edit" onClick={onEdit} aria-label={`${meeting.name} 수정`}>
          <Icon name="edit" size={18} />
        </button>
      )}
    </li>
  )
}
