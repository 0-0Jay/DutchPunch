import type { Meeting } from '../types'
import { settlePayoff, type MeetingResult } from '../lib/settle'
import { fmtShort, num, signedWon } from '../lib/format'

/** 멤버 × 일정 정산표 (정산 탭·공유 상세 내역) */
export default function SettleMatrix({ meeting, result }: { meeting: Meeting; result: MeetingResult }) {
  const roundDiff = result.collected - (result.total - result.unassigned)
  // 총무가 있으면 합계 뒤에 낸 돈·보낼 돈·받을 돈(총무와 주고받을 돈)을 붙인다
  const payoff = settlePayoff(meeting, result)
  const sendSum = payoff ? Object.values(payoff.rows).reduce((a, r) => a + Math.max(r.send, 0), 0) : 0
  const recvSum = payoff ? Object.values(payoff.rows).reduce((a, r) => a + Math.max(-r.send, 0), 0) : 0
  const cell = (v: number) => (v ? num(v) : '-')
  // 끝전 정리(모임 끝에 한 번 더 나눈 금액)가 있으면 합계 앞에 열을 붙인다
  const adjSum = Object.values(result.adjust).reduce((a, v) => a + v, 0)
  const hasAdj = Object.values(result.adjust).some((v) => v !== 0)
  const signed = (v: number) => (v ? signedWon(v).replace('원', '') : '-')
  return (
    <div className="card matrix-wrap">
      <table className="matrix">
        <thead>
          <tr>
            <th>이름</th>
            {result.rows.map(({ schedule: s }) => (
              <th key={s.id}>
                {s.title}
                <small>{fmtShort(s.datetime)}</small>
              </th>
            ))}
            {hasAdj && <th>끝전 정리</th>}
            <th>합계</th>
            {payoff && (
              <>
                <th className="pay-col">낸 돈</th>
                <th>보낼 돈</th>
                <th>받을 돈</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {meeting.members.map((m) => {
            const p = payoff?.rows[m.id]
            return (
              <tr key={m.id}>
                <th>{m.name}</th>
                {result.rows.map(({ schedule: s, result: r }) => {
                  const sh = r.shares[m.id]
                  return (
                    <td key={s.id} className={sh ? '' : 'none'}>
                      {sh ? num(sh.amount) : '-'}
                    </td>
                  )
                })}
                {hasAdj && (
                  <td className={result.adjust[m.id] ? '' : 'none'}>{signed(result.adjust[m.id] ?? 0)}</td>
                )}
                <td className="total">{num(result.memberTotals[m.id] ?? 0)}</td>
                {p && (
                  <>
                    <td className={`pay-col${p.paid ? '' : ' none'}`}>{cell(p.paid)}</td>
                    <td className={p.send > 0 ? 'total' : 'none'}>{cell(Math.max(p.send, 0))}</td>
                    <td className={p.send < 0 ? 'total' : 'none'}>{cell(Math.max(-p.send, 0))}</td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <th>합계</th>
            {result.rows.map(({ schedule: s, result: r }) => (
              <td key={s.id}>{num(r.collected)}</td>
            ))}
            {hasAdj && <td>{signed(adjSum)}</td>}
            <td className="total">{num(result.collected)}</td>
            {payoff && (
              <>
                <td className="pay-col">{num(result.total)}</td>
                <td>{num(sendSum)}</td>
                <td>{num(recvSum)}</td>
              </>
            )}
          </tr>
          {roundDiff !== 0 && (
            <tr className="diff">
              <th>끝전 차액</th>
              {result.rows.map(({ schedule: s, result: r }) => (
                <td key={s.id}>{signedWon(r.collected - (r.total - r.unassigned)).replace('원', '')}</td>
              ))}
              {hasAdj && <td>{signed(adjSum)}</td>}
              <td>{signedWon(roundDiff).replace('원', '')}</td>
              {payoff && <td className="pay-col" colSpan={3} />}
            </tr>
          )}
        </tfoot>
      </table>
    </div>
  )
}
