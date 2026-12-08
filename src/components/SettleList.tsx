import type { Meeting } from '../types'
import type { MeetingResult, Payoff } from '../lib/settle'
import { won } from '../lib/format'

/** 1인 정산 목록 (정산 탭·공유 상세 내역) — 총무가 있으면 총무와 주고받을 돈, 없으면 부담액 */
export default function SettleList({
  meeting,
  result,
  payoff,
}: {
  meeting: Meeting
  result: MeetingResult
  payoff: Payoff | null
}) {
  return (
    <ul className="card settle-list">
      {meeting.members.map((m) => {
        const send = payoff?.rows[m.id].send ?? 0
        return (
          <li key={m.id}>
            <span className="sl-name">
              {m.name}
              {payoff?.treasurerId === m.id && <em className="tag treasurer">총무</em>}
              {m.nonDrinker && <em className="tag sober">비음주</em>}
            </span>
            {payoff ? (
              <span className="sl-pay">
                <small>{send < 0 ? '받을 돈' : '보낼 돈'}</small>
                <strong className={send < 0 ? 'brand-text' : ''}>{won(Math.abs(send))}</strong>
              </span>
            ) : (
              <strong>{won(result.memberTotals[m.id] ?? 0)}</strong>
            )}
          </li>
        )
      })}
    </ul>
  )
}
