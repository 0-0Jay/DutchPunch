import type { ScheduleResult } from '../lib/settle'
import { num, signedWon, won } from '../lib/format'

/** 일정 하나의 멤버별 부담액 표 (인당 금액 팝업·공유 상세 내역) */
export default function PerMemberTable({ result: r }: { result: ScheduleResult }) {
  const sumFood = r.participants.reduce((a, m) => a + r.shares[m.id].food, 0)
  const sumAlc = r.participants.reduce((a, m) => a + r.shares[m.id].alcohol, 0)
  const roundDiff = r.collected - (r.total - r.unassigned)

  return (
    <>
      <table className="mini-table">
        <thead>
          <tr>
            <th>이름</th>
            <th>일반</th>
            <th>주류</th>
            <th>부담액</th>
          </tr>
        </thead>
        <tbody>
          {r.participants.map((m) => {
            const sh = r.shares[m.id]
            return (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{num(sh.food)}</td>
                <td className={sh.alcohol ? 'alc-text' : 'faint'}>{num(sh.alcohol)}</td>
                <td className="amt">{num(sh.amount)}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>합계</td>
            <td>{num(sumFood)}</td>
            <td>{num(sumAlc)}</td>
            <td className="amt">{num(r.collected)}</td>
          </tr>
          {roundDiff !== 0 && (
            <tr>
              <td>끝전 차액</td>
              <td />
              <td />
              <td>{signedWon(roundDiff)}</td>
            </tr>
          )}
        </tfoot>
      </table>
      {r.unassigned !== 0 && <div className="alert warn top-gap">미배분 {won(r.unassigned)}</div>}
    </>
  )
}
