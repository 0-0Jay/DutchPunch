import { useState, type FormEvent } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import { actions, useStore } from '../store'
import type { Meeting, MeetingColor, RoundMode, RoundUnit } from '../types'
import { isBadDate, MAX_DATE, today } from '../lib/format'

const UNITS: RoundUnit[] = [1, 10, 100, 1000]
const MODES: { v: RoundMode; label: string }[] = [
  { v: 'round', label: '반올림' },
  { v: 'ceil', label: '올림' },
  { v: 'floor', label: '내림' },
]
const COLORS: { v: MeetingColor; label: string }[] = [
  { v: 'pink', label: '연분홍' },
  { v: 'orange', label: '연주황' },
  { v: 'yellow', label: '연노랑' },
  { v: 'green', label: '연두' },
  { v: 'sky', label: '하늘' },
  { v: 'purple', label: '연보라' },
  { v: 'gray', label: '연회색' },
]

interface Props {
  meeting?: Meeting
  onClose: () => void
  onCreated?: (id: string) => void
  onDeleted?: () => void
}

export default function MeetingFormModal({ meeting, onClose, onCreated, onDeleted }: Props) {
  const presets = useStore((s) => s.presets)
  const [name, setName] = useState(meeting?.name ?? '')
  const [description, setDescription] = useState(meeting?.description ?? '')
  const [startDate, setStartDate] = useState(meeting?.startDate ?? today())
  const [endDate, setEndDate] = useState(meeting?.endDate ?? '')
  const [presetId, setPresetId] = useState('')
  const [roundUnit, setRoundUnit] = useState<RoundUnit>(meeting?.roundUnit ?? 100)
  const [roundMode, setRoundMode] = useState<RoundMode>(meeting?.roundMode ?? 'round')
  const [color, setColor] = useState<MeetingColor | undefined>(meeting?.color)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    const start = startDate || today()
    const data = {
      name: n,
      description: description.trim(),
      startDate: start,
      endDate: endDate && endDate > start ? endDate : '',
      roundUnit,
      roundMode,
      color,
    }
    if (meeting) {
      actions.updateMeeting(meeting.id, data)
      onClose()
    } else {
      const id = actions.addMeeting(data, presetId || undefined)
      onClose()
      onCreated?.(id)
    }
  }

  const remove = () => {
    if (!meeting || !window.confirm(`'${meeting.name}' 모임을 삭제할까요?`)) return
    actions.deleteMeeting(meeting.id)
    onClose()
    onDeleted?.()
  }

  return (
    <Sheet
      title={meeting ? '모임 수정' : '새 모임'}
      onClose={onClose}
      footer={
        <>
          {meeting && (
            <button type="button" className="btn danger-ghost" onClick={remove}>
              <Icon name="trash" size={18} />
              삭제
            </button>
          )}
          <button type="submit" form="meeting-form" className="btn primary grow" disabled={!name.trim() || isBadDate(startDate) || isBadDate(endDate)}>
            {meeting ? '저장' : '만들기'}
          </button>
        </>
      }
    >
      <form id="meeting-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="label">모임명</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus={!meeting} />
        </label>
        <label className="field">
          <span className="label">설명</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={200} />
        </label>
        <div className="row2">
          <label className="field">
            <span className="label">시작일</span>
            <input type="date" value={startDate} max={MAX_DATE} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label className="field">
            <span className="label">종료일</span>
            <input
              type="date"
              value={endDate}
              min={startDate}
              max={MAX_DATE}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
        </div>
        {!meeting && presets.length > 0 && (
          <label className="field">
            <span className="label">멤버 프리셋</span>
            <select value={presetId} onChange={(e) => setPresetId(e.target.value)}>
              <option value="">선택 안 함</option>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.members.length}명
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="row2">
          <label className="field">
            <span className="label">정산 단위</span>
            <select value={roundUnit} onChange={(e) => setRoundUnit(Number(e.target.value) as RoundUnit)}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u.toLocaleString('ko-KR')}원
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="label">끝전 처리</span>
            <select value={roundMode} onChange={(e) => setRoundMode(e.target.value as RoundMode)}>
              {MODES.map((m) => (
                <option key={m.v} value={m.v}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="field">
          <span className="label">색상</span>
          {/* 고른 색을 한 번 더 누르면 기본(흰색)으로 */}
          <div className="color-pick" role="radiogroup" aria-label="색상">
            {COLORS.map((c) => (
              <button
                key={c.v}
                type="button"
                role="radio"
                aria-checked={color === c.v}
                aria-label={c.label}
                className={`tint-${c.v}`}
                onClick={() => setColor(color === c.v ? undefined : c.v)}
              >
                {color === c.v && <Icon name="check" size={22} />}
              </button>
            ))}
          </div>
        </div>
      </form>
    </Sheet>
  )
}
