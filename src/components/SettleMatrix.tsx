import type { Meeting } from '../types'
import type { MeetingResult } from '../lib/settle'
import { fmtShort, num, signedWon } from '../lib/format'

/** 멤버 × 일정 정산표 (정산 탭·공유 상세 내역) */
export default function SettleMatrix({ meeting, result }: { meeting: Meeting; result: MeetingResult }) {
  const roundDiff = result.collected - (result.total - result.unassigned)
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
            <th>합계</th>
          </tr>
        </thead>
        <tbody>
          {meeting.members.map((m) => (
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
              <td className="total">{num(result.memberTotals[m.id] ?? 0)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th>합계</th>
            {result.rows.map(({ schedule: s, result: r }) => (
              <td key={s.id}>{num(r.collected)}</td>
            ))}
            <td className="total">{num(result.collected)}</td>
          </tr>
          {roundDiff !== 0 && (
            <tr className="diff">
              <th>끝전 차액</th>
              {result.rows.map(({ schedule: s, result: r }) => (
                <td key={s.id}>{signedWon(r.collected - (r.total - r.unassigned)).replace('원', '')}</td>
              ))}
              <td>{signedWon(roundDiff).replace('원', '')}</td>
            </tr>
          )}
        </tfoot>
      </table>
    </div>
  )
}
