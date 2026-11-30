import { useMemo, useState } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import { actions } from '../store'
import type { Meeting } from '../types'
import { fmtDate, fmtShort } from '../lib/format'
import { sortSchedules } from '../lib/settle'

interface Props {
  meeting: Meeting
  memberId: string
  onClose: () => void
}

/** 멤버별 참여 일정 체크리스트 (검색 가능) */
export default function ParticipationModal({ meeting, memberId, onClose }: Props) {
  const member = meeting.members.find((m) => m.id === memberId)
  const list = useMemo(() => sortSchedules(meeting.schedules), [meeting.schedules])
  const [sel, setSel] = useState(
    () => new Set(list.filter((s) => !member?.excludedScheduleIds.includes(s.id)).map((s) => s.id)),
  )
  const [q, setQ] = useState('')

  if (!member) return null

  const key = q.trim().toLowerCase()
  const shown = key
    ? list.filter((s) =>
        [s.title, s.place, s.memo, fmtDate(s.datetime.slice(0, 10)), fmtShort(s.datetime)]
          .join(' ')
          .toLowerCase()
          .includes(key),
      )
    : list

  const toggle = (id: string) => {
    const next = new Set(sel)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSel(next)
  }
  const setShown = (on: boolean) => {
    const next = new Set(sel)
    for (const s of shown) {
      if (on) next.add(s.id)
      else next.delete(s.id)
    }
    setSel(next)
  }
  const save = () => {
    actions.setMemberSchedules(meeting.id, member.id, [...sel])
    onClose()
  }

  return (
    <Sheet
      title={`${member.name} 참여 일정`}
      onClose={onClose}
      tall
      footer={
        <button type="button" className="btn primary grow" onClick={save}>
          저장 · {sel.size}/{list.length}
        </button>
      }
    >
      <div className="search">
        <Icon name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="일정 검색" type="search" />
      </div>
      <div className="bulk">
        <span className="count">
          {sel.size}/{list.length}
        </span>
        <button type="button" className="btn ghost xs" onClick={() => setShown(true)}>
          전체 선택
        </button>
        <button type="button" className="btn ghost xs" onClick={() => setShown(false)}>
          전체 해제
        </button>
      </div>
      <ul className="check-list">
        {shown.map((s) => (
          <li key={s.id}>
            <label className="check-row">
              <input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} />
              <span className="idx">{list.indexOf(s) + 1}</span>
              <span className="grow">
                <b>{s.title}</b>
                <small>
                  {fmtShort(s.datetime)}
                  {s.place && ` · ${s.place}`}
                </small>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
