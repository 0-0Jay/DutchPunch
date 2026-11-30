import { useState, type FormEvent } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import { actions } from '../store'
import type { Meeting, Schedule } from '../types'
import { fmtTime, isBadDate, MAX_DATE, nowTime, today } from '../lib/format'
import { sortSchedules } from '../lib/settle'

interface Props {
  meeting: Meeting
  schedule?: Schedule
  onClose: () => void
  onCreated?: (sid: string) => void
  onDeleted?: () => void
}

function defaultDate(m: Meeting): string {
  const t = today()
  const end = m.endDate || m.startDate
  if (m.startDate && t >= m.startDate && t <= end) return t
  const last = sortSchedules(m.schedules).at(-1)
  return last ? last.datetime.slice(0, 10) : m.startDate || t
}

export default function ScheduleFormModal({ meeting, schedule, onClose, onCreated, onDeleted }: Props) {
  const [title, setTitle] = useState(schedule?.title ?? '')
  const [date, setDate] = useState(schedule ? schedule.datetime.slice(0, 10) : defaultDate(meeting))
  const [time, setTime] = useState(schedule ? fmtTime(schedule.datetime) : nowTime())
  const [place, setPlace] = useState(schedule?.place ?? '')
  const [memo, setMemo] = useState(schedule?.memo ?? '')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    const data = {
      title: t,
      datetime: `${date || today()}T${time || '00:00'}`,
      place: place.trim(),
      memo: memo.trim(),
    }
    if (schedule) {
      actions.updateSchedule(meeting.id, schedule.id, data)
      onClose()
    } else {
      const sid = actions.addSchedule(meeting.id, data)
      onClose()
      onCreated?.(sid)
    }
  }

  const remove = () => {
    if (!schedule || !window.confirm(`'${schedule.title}' 일정을 삭제할까요?`)) return
    actions.deleteSchedule(meeting.id, schedule.id)
    onClose()
    onDeleted?.()
  }

  return (
    <Sheet
      title={schedule ? '일정 수정' : '일정 추가'}
      onClose={onClose}
      footer={
        <>
          {schedule && (
            <button type="button" className="btn danger-ghost" onClick={remove}>
              <Icon name="trash" size={18} />
              삭제
            </button>
          )}
          <button type="submit" form="schedule-form" className="btn primary grow" disabled={!title.trim() || !date || !time || isBadDate(date)}>
            {schedule ? '저장' : '추가'}
          </button>
        </>
      }
    >
      <form id="schedule-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="label">일정명</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} autoFocus={!schedule} />
        </label>
        <div className="row2">
          <label className="field">
            <span className="label">날짜</span>
            <input type="date" value={date} max={MAX_DATE} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span className="label">시간</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span className="label">장소</span>
          <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={60} />
        </label>
        <label className="field">
          <span className="label">메모</span>
          <textarea value={memo} onChange={(e) => setMemo(e.target.value)} rows={2} maxLength={300} />
        </label>
      </form>
    </Sheet>
  )
}
