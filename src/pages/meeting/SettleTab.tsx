import { useState } from 'react'
import type { Meeting } from '../../types'
import type { MeetingResult } from '../../lib/settle'
import { fmtShort, num, signedWon, won } from '../../lib/format'
import { buildDetailText, buildSummaryText, canShareText, copyText, shareText } from '../../lib/share'
import Icon from '../../components/Icon'
import ShareImageModal from '../../components/ShareImageModal'
import { toast } from '../../components/Toast'

interface Props {
  meeting: Meeting
  result: MeetingResult
}

export default function SettleTab({ meeting, result }: Props) {
  const [imgOpen, setImgOpen] = useState(false)
  const roundDiff = result.collected - (result.total - result.unassigned)

  const copy = async (text: string) => {
    toast((await copyText(text)) ? '복사했습니다' : '복사하지 못했습니다')
  }
  const share = async () => {
    const ok = await shareText(`${meeting.name} 정산`, buildSummaryText(meeting, result))
    if (!ok) copy(buildSummaryText(meeting, result))
  }

  return (
    <>
      <ul className="card settle-list">
        {meeting.members.map((m) => (
          <li key={m.id}>
            <span className="sl-name">
              {m.name}
              {m.nonDrinker && <em className="tag sober">비음주</em>}
            </span>
            <strong>{won(result.memberTotals[m.id] ?? 0)}</strong>
          </li>
        ))}
      </ul>

      <dl className="card settle-sum">
        <div>
          <dt>결제 총액</dt>
          <dd>{won(result.total)}</dd>
        </div>
        <div>
          <dt>걷을 금액</dt>
          <dd className="brand-text">{won(result.collected)}</dd>
        </div>
        {roundDiff !== 0 && (
          <div>
            <dt>끝전 차액</dt>
            <dd>{signedWon(roundDiff)}</dd>
          </div>
        )}
        {result.unassigned !== 0 && (
          <div className="warn-text">
            <dt>미배분</dt>
            <dd>{won(result.unassigned)}</dd>
          </div>
        )}
      </dl>

      <div className="share-grid">
        <button className="btn" onClick={() => copy(buildSummaryText(meeting, result))}>
          <Icon name="copy" size={18} />
          금액 복사
        </button>
        <button className="btn" onClick={() => copy(buildDetailText(meeting, result))}>
          <Icon name="copy" size={18} />
          상세 복사
        </button>
        {canShareText() && (
          <button className="btn" onClick={share}>
            <Icon name="share" size={18} />
            공유
          </button>
        )}
        <button
          className={`btn primary${canShareText() ? '' : ' wide'}`}
          onClick={() => setImgOpen(true)}
          disabled={!meeting.members.length}
        >
          <Icon name="image" size={18} />
          정산표 이미지
        </button>
      </div>

      {result.rows.length > 0 && meeting.members.length > 0 && (
        <>
          <h3 className="section-title">정산표</h3>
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
        </>
      )}

      {imgOpen && <ShareImageModal meeting={meeting} result={result} onClose={() => setImgOpen(false)} />}
    </>
  )
}
