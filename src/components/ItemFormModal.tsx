import { useState, type FormEvent } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import AmountInput from './AmountInput'
import { actions } from '../store'
import type { Item, Meeting, Schedule } from '../types'
import { isAlcoholName } from '../lib/alcohol'
import { attendanceOf, itemPayment, participantsOf } from '../lib/settle'

interface Props {
  meeting: Meeting
  schedule: Schedule
  item?: Item
  onClose: () => void
}

/** 품목 추가·수정 — 참여 인원(품목 예외)과 결제자(총무가 있을 때)도 여기서 함께 정한다 */
export default function ItemFormModal({ meeting, schedule, item, onClose }: Props) {
  const mid = meeting.id
  const sid = schedule.id
  const treasurer = meeting.members.find((m) => m.id === meeting.treasurerId)
  const participants = participantsOf(meeting, schedule)
  const [name, setName] = useState(item?.name ?? '')
  const [amount, setAmount] = useState(item?.amount ?? 0)
  const [isAlcohol, setIsAlcohol] = useState(item?.isAlcohol ?? false)
  const [touched, setTouched] = useState(!!item)
  const [excluded, setExcluded] = useState<string[]>(item?.excludedMemberIds ?? [])
  const [payerId, setPayerId] = useState(() => {
    const linked = item && itemPayment(schedule, item.id)?.memberId
    return linked && meeting.members.some((m) => m.id === linked) ? linked : (treasurer?.id ?? '')
  })

  const isSober = (memberId: string) => {
    const m = participants.find((x) => x.id === memberId)
    return !!m && isAlcohol && attendanceOf(m, schedule) === 'sober'
  }
  const payerCount = participants.filter((m) => !excluded.includes(m.id) && !isSober(m.id)).length

  const onName = (v: string) => {
    setName(v)
    if (!touched) setIsAlcohol(isAlcoholName(v))
  }
  const pickKind = (alc: boolean) => {
    setIsAlcohol(alc)
    setTouched(true)
  }
  const toggle = (memberId: string) =>
    setExcluded((ex) => (ex.includes(memberId) ? ex.filter((id) => id !== memberId) : [...ex, memberId]))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n || !amount) return
    const data = { name: n, amount, isAlcohol, excludedMemberIds: [...excluded] }
    let id = item?.id
    if (item) actions.updateItem(mid, sid, item.id, data)
    else id = actions.addItems(mid, sid, [data])[0]
    if (treasurer && id) actions.setItemPayer(mid, sid, id, payerId)
    onClose()
  }

  const remove = () => {
    if (!item || !window.confirm(`'${item.name}' 품목을 삭제할까요?`)) return
    actions.deleteItem(mid, sid, item.id)
    onClose()
  }

  return (
    <Sheet
      title={item ? '품목 수정' : '품목 추가'}
      onClose={onClose}
      footer={
        <>
          {item && (
            <button type="button" className="btn danger-ghost" onClick={remove}>
              <Icon name="trash" size={18} />
              삭제
            </button>
          )}
          <button type="submit" form="item-form" className="btn primary grow" disabled={!name.trim() || !amount}>
            {item ? '저장' : '추가'}
          </button>
        </>
      }
    >
      <form id="item-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="label">품목명</span>
          <input value={name} onChange={(e) => onName(e.target.value)} maxLength={40} autoFocus={!item} />
        </label>
        <label className="field">
          <span className="label">금액</span>
          <AmountInput value={amount} onChange={setAmount} allowNegative className="num-input" />
        </label>
        <div className="field">
          <span className="label">구분</span>
          <div className="seg wide" role="radiogroup" aria-label="구분">
            <button
              type="button"
              role="radio"
              aria-checked={!isAlcohol}
              className={!isAlcohol ? 'on plain' : ''}
              onClick={() => pickKind(false)}
            >
              일반
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isAlcohol}
              className={isAlcohol ? 'on alc' : ''}
              onClick={() => pickKind(true)}
            >
              주류
            </button>
          </div>
        </div>
        {treasurer && (
          <label className="field">
            <span className="label">결제자</span>
            <select value={payerId} onChange={(e) => setPayerId(e.target.value)}>
              {[treasurer, ...meeting.members.filter((m) => m.id !== treasurer.id)].map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === treasurer.id ? `${m.name} (총무)` : m.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="field">
          <span className="label">
            참여 인원 <b className={payerCount ? 'if-count' : 'if-count warn-text'}>{payerCount}명</b>
          </span>
          <ul className="check-list if-members">
            {participants.map((m) => {
              const sober = isSober(m.id)
              const checked = !sober && !excluded.includes(m.id)
              return (
                <li key={m.id}>
                  <label className={`check-row${sober ? ' disabled' : ''}`}>
                    <input type="checkbox" checked={checked} disabled={sober} onChange={() => toggle(m.id)} />
                    <span className="grow">
                      <b>{m.name}</b>
                    </span>
                    {sober && <em className="tag sober">비음주</em>}
                  </label>
                </li>
              )
            })}
          </ul>
        </div>
      </form>
    </Sheet>
  )
}
