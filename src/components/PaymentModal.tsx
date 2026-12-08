import Sheet from './Sheet'
import Icon from './Icon'
import AmountInput from './AmountInput'
import { actions } from '../store'
import type { Meeting, Schedule } from '../types'
import { paymentAmount, schedulePaid } from '../lib/settle'
import { won } from '../lib/format'

interface Props {
  meeting: Meeting
  schedule: Schedule
  /** 일정 합계 */
  total: number
  onClose: () => void
}

/** 금액 고르기의 '직접 입력' 값 */
const DIRECT = ''

/** 일정 결제 기록 — 총무 아닌 멤버가 낸 금액(품목 금액 불러오기 또는 직접 입력). 남는 금액은 총무가 낸 것으로 본다 */
export default function PaymentModal({ meeting, schedule, total, onClose }: Props) {
  const tid = meeting.treasurerId
  const treasurer = meeting.members.find((m) => m.id === tid)
  if (!tid || !treasurer) return null
  const payments = schedule.payments ?? []
  const others = meeting.members.filter((m) => m.id !== tid)
  const rest = schedulePaid(meeting, schedule, total, tid)[tid]

  const add = () => {
    const used = new Set(payments.map((p) => p.memberId))
    const who = others.find((m) => !used.has(m.id)) ?? others[0]
    if (who) actions.addPayment(meeting.id, schedule.id, who.id, 0)
  }
  // 금액을 넣지 않은 줄은 닫을 때 지운다
  const close = () => {
    for (const p of payments) if (!paymentAmount(schedule, p)) actions.deletePayment(meeting.id, schedule.id, p.id)
    onClose()
  }

  return (
    <Sheet
      title="결제"
      onClose={close}
      footer={
        <button type="button" className="btn primary grow" onClick={add} disabled={!others.length}>
          <Icon name="plus" size={18} />
          결제 추가
        </button>
      }
    >
      <ul className="pay-list">
        <li className="pay-row">
          <span className="pay-name">
            {treasurer.name}
            <em className="tag treasurer">총무</em>
          </span>
          <b className={rest < 0 ? 'warn-text' : ''}>{won(rest)}</b>
        </li>
        {payments.map((p) => {
          const linked = p.itemId ? schedule.items.find((it) => it.id === p.itemId) : undefined
          const taken = new Set(payments.filter((x) => x !== p && x.itemId).map((x) => x.itemId))
          return (
            <li key={p.id} className="pay-row edit pay-src">
              <select
                value={p.memberId}
                onChange={(e) => actions.updatePayment(meeting.id, schedule.id, p.id, { memberId: e.target.value })}
                aria-label="결제한 멤버"
              >
                {meeting.members
                  .filter((m) => m.id !== tid || m.id === p.memberId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
              <select
                value={linked ? linked.id : DIRECT}
                onChange={(e) =>
                  actions.updatePayment(meeting.id, schedule.id, p.id, { itemId: e.target.value || undefined })
                }
                aria-label="결제 금액"
              >
                <option value={DIRECT}>직접 입력</option>
                {schedule.items
                  .filter((it) => !taken.has(it.id))
                  .map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} {won(it.amount)}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="icon-btn sm"
                onClick={() => actions.deletePayment(meeting.id, schedule.id, p.id)}
                aria-label="결제 삭제"
              >
                <Icon name="trash" size={17} />
              </button>
              {linked ? (
                <b className="pay-amt">{won(linked.amount)}</b>
              ) : (
                <AmountInput
                  value={p.amount}
                  onChange={(n) => actions.updatePayment(meeting.id, schedule.id, p.id, { amount: n })}
                  className="num-input pay-amt"
                  aria-label="직접 입력 금액"
                  autoFocus={!p.amount}
                />
              )}
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
