import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { actions, useStore } from '../../store'
import type { Meeting } from '../../types'
import type { MeetingResult } from '../../lib/settle'
import { splitNames, won } from '../../lib/format'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'
import ParticipationModal from '../../components/ParticipationModal'
import PresetFormModal from '../../components/PresetFormModal'
import { toast } from '../../components/Toast'

interface Props {
  meeting: Meeting
  result: MeetingResult
}

export default function MemberTab({ meeting, result }: Props) {
  const [names, setNames] = useState('')
  const [partFor, setPartFor] = useState<string | null>(null)
  const [editFor, setEditFor] = useState<string | null>(null)
  const [loadOpen, setLoadOpen] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const total = meeting.schedules.length

  const add = (e: FormEvent) => {
    e.preventDefault()
    const list = splitNames(names)
    if (!list.length) return
    const n = actions.addMembers(
      meeting.id,
      list.map((name) => ({ name, nonDrinker: false })),
    )
    if (n < list.length) toast(`${list.length - n}명은 이미 있는 이름입니다`)
    setNames('')
  }

  const remove = (id: string, name: string) => {
    if (window.confirm(`'${name}' 멤버를 삭제할까요?`)) actions.deleteMember(meeting.id, id)
  }

  return (
    <>
      <form className="add-row" onSubmit={add}>
        <input
          value={names}
          onChange={(e) => setNames(e.target.value)}
          placeholder="이름"
          enterKeyHint="done"
          aria-label="멤버 이름"
        />
        <button className="btn primary" disabled={!names.trim()}>
          <Icon name="plus" size={18} />
          추가
        </button>
      </form>
      <div className="btn-row">
        <button className="btn ghost sm" onClick={() => setLoadOpen(true)}>
          <Icon name="download" size={16} />
          프리셋 불러오기
        </button>
        <button className="btn ghost sm" disabled={!meeting.members.length} onClick={() => setSaveOpen(true)}>
          <Icon name="save" size={16} />
          프리셋으로 저장
        </button>
      </div>

      {meeting.members.length > 0 && (
        <label className="card treasurer-pick">
          <span className="label">총무</span>
          <select
            value={meeting.treasurerId ?? ''}
            onChange={(e) => actions.setTreasurer(meeting.id, e.target.value || undefined)}
          >
            <option value="">없음</option>
            {meeting.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <ul className="member-list">
        {meeting.members.map((m) => {
          const inc = total - m.excludedScheduleIds.filter((id) => meeting.schedules.some((s) => s.id === id)).length
          return (
            <li key={m.id} className="card member-row">
              <div className="mr-top">
                <button className="mr-name" onClick={() => setEditFor(m.id)}>
                  {m.name}
                  {meeting.treasurerId === m.id && <em className="tag treasurer">총무</em>}
                </button>
                <span className="mr-amt">{won(result.memberTotals[m.id] ?? 0)}</span>
              </div>
              <div className="mr-bottom">
                <button
                  className={`chip ${m.nonDrinker ? 'sober' : ''}`}
                  aria-pressed={m.nonDrinker}
                  onClick={() => actions.updateMember(meeting.id, m.id, { nonDrinker: !m.nonDrinker })}
                >
                  {m.nonDrinker ? '비음주' : '음주'}
                </button>
                <button className={`chip ${inc < total ? 'part' : ''}`} onClick={() => setPartFor(m.id)}>
                  <Icon name="calendar" size={14} />
                  {inc === total ? '전체 참여' : `${inc}/${total} 참여`}
                </button>
                <button className="icon-btn sm push" onClick={() => remove(m.id, m.name)} aria-label={`${m.name} 삭제`}>
                  <Icon name="trash" size={17} />
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {partFor && <ParticipationModal meeting={meeting} memberId={partFor} onClose={() => setPartFor(null)} />}
      {editFor && <MemberEditModal meeting={meeting} memberId={editFor} onClose={() => setEditFor(null)} />}
      {loadOpen && <PresetLoadModal meetingId={meeting.id} onClose={() => setLoadOpen(false)} />}
      {saveOpen && (
        <PresetFormModal
          initialName={meeting.name}
          initialMembers={meeting.members.map((m) => ({ name: m.name, nonDrinker: m.nonDrinker }))}
          onClose={() => setSaveOpen(false)}
          onSaved={() => toast('프리셋을 저장했습니다')}
        />
      )}
    </>
  )
}

function MemberEditModal({ meeting, memberId, onClose }: { meeting: Meeting; memberId: string; onClose: () => void }) {
  const member = meeting.members.find((m) => m.id === memberId)
  const [name, setName] = useState(member?.name ?? '')
  if (!member) return null

  const save = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    if (n !== member.name && meeting.members.some((m) => m.name === n)) {
      toast('이미 있는 이름입니다')
      return
    }
    actions.updateMember(meeting.id, member.id, { name: n })
    onClose()
  }

  return (
    <Sheet
      title="멤버 수정"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn danger-ghost"
            onClick={() => {
              if (!window.confirm(`'${member.name}' 멤버를 삭제할까요?`)) return
              actions.deleteMember(meeting.id, member.id)
              onClose()
            }}
          >
            <Icon name="trash" size={18} />
            삭제
          </button>
          <button type="submit" form="member-form" className="btn primary grow" disabled={!name.trim()}>
            저장
          </button>
        </>
      }
    >
      <form id="member-form" className="form" onSubmit={save}>
        <label className="field">
          <span className="label">이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoFocus />
        </label>
      </form>
    </Sheet>
  )
}

function PresetLoadModal({ meetingId, onClose }: { meetingId: string; onClose: () => void }) {
  const presets = useStore((s) => s.presets)
  return (
    <Sheet title="프리셋 불러오기" onClose={onClose}>
      {presets.length === 0 ? (
        <div className="empty sm">
          <Link to="/presets" className="btn primary">
            <Icon name="plus" />
            프리셋 만들기
          </Link>
        </div>
      ) : (
        <ul className="pick-list">
          {presets.map((p) => (
            <li key={p.id}>
              <button
                className="pick-row"
                onClick={() => {
                  const n = actions.addMembers(meetingId, p.members)
                  toast(n ? `${n}명을 추가했습니다` : '추가할 새 멤버가 없습니다')
                  onClose()
                }}
              >
                <span className="grow">
                  <b>{p.name}</b>
                  <small>{p.members.map((m) => m.name).join(', ')}</small>
                </span>
                <span className="muted">{p.members.length}명</span>
                <Icon name="chevron" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
