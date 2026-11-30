import { useMemo, useRef, useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useMeeting } from '../store'
import { settleMeeting } from '../lib/settle'
import { fmtDateRange, won } from '../lib/format'
import { useGoBack } from '../lib/nav'
import Icon from '../components/Icon'
import MeetingFormModal from '../components/MeetingFormModal'
import ScheduleTab from './meeting/ScheduleTab'
import MemberTab from './meeting/MemberTab'
import SettleTab from './meeting/SettleTab'

const TABS = [
  { id: 'schedules', label: '일정' },
  { id: 'members', label: '멤버' },
  { id: 'settle', label: '정산' },
] as const
type Tab = (typeof TABS)[number]['id']

export default function MeetingDetail() {
  const { mid = '' } = useParams()
  const meeting = useMeeting(mid)
  const [sp, setSp] = useSearchParams()
  const goBack = useGoBack()
  const [editOpen, setEditOpen] = useState(false)
  const deleting = useRef(false)
  const result = useMemo(() => (meeting ? settleMeeting(meeting) : null), [meeting])

  if (!meeting || !result) return deleting.current ? null : <Navigate to="/" replace />
  const tab: Tab = TABS.some((t) => t.id === sp.get('tab')) ? (sp.get('tab') as Tab) : 'schedules'

  return (
    <div className="page">
      <header className="topbar">
        <button className="icon-btn" onClick={() => goBack('/')} aria-label="뒤로">
          <Icon name="back" />
        </button>
        <h1 className="topbar-title">{meeting.name}</h1>
        <button className="icon-btn" onClick={() => setEditOpen(true)} aria-label="모임 수정">
          <Icon name="edit" />
        </button>
      </header>

      <section className="hero">
        <div className="hero-date">
          <Icon name="calendar" size={14} />
          {fmtDateRange(meeting.startDate, meeting.endDate)}
        </div>
        {meeting.description && <p className="hero-desc">{meeting.description}</p>}
        <div className="hero-total">
          <span>총액</span>
          <strong>{won(result.total)}</strong>
        </div>
        <div className="hero-split">
          <div>
            <span>멤버</span>
            <b>{meeting.members.length}명</b>
          </div>
          <div>
            <span>일정</span>
            <b>{meeting.schedules.length}개</b>
          </div>
          <div>
            <span>주류</span>
            <b className="alc-text">{won(result.alcoholTotal)}</b>
          </div>
        </div>
      </section>

      <div className="tabs-wrap">
        <nav className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? 'on' : ''}
              onClick={() => setSp({ tab: t.id }, { replace: true })}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      <main className="content">
        {tab === 'schedules' && <ScheduleTab meeting={meeting} result={result} />}
        {tab === 'members' && <MemberTab meeting={meeting} result={result} />}
        {tab === 'settle' && <SettleTab meeting={meeting} result={result} />}
      </main>

      {editOpen && (
        <MeetingFormModal
          meeting={meeting}
          onClose={() => setEditOpen(false)}
          onDeleted={() => {
            deleting.current = true
            goBack('/')
          }}
        />
      )}
    </div>
  )
}
