import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { Meeting } from '../types'
import { decodeMeeting } from '../lib/shareLink'
import { attendanceOf, itemPayers, itemPayment, schedulePaid, settleMeeting, settlePayoff } from '../lib/settle'
import { fmtDateRange, fmtShort, num, signedWon, won } from '../lib/format'
import Logo from '../components/Logo'
import { useGoBack } from '../lib/nav'
import Icon from '../components/Icon'
import SettleMatrix from '../components/SettleMatrix'
import PerMemberTable from '../components/PerMemberTable'
import SettleList from '../components/SettleList'

/** 공유 링크로 여는 읽기 전용 정산 상세 내역 (#/v/<데이터>) — 이 기기의 저장 데이터는 건드리지 않는다 */
export default function SharedView() {
  const { data = '' } = useParams()
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [failed, setFailed] = useState(false)
  const goBack = useGoBack()
  // 앱 안에서 [정산 상세보기]로 들어왔을 때만 뒤로 버튼 (공유 링크로 처음 연 경우는 없음)
  const fromApp = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0

  useEffect(() => {
    let alive = true
    setMeeting(null)
    setFailed(false)
    decodeMeeting(data)
      .then((m) => alive && setMeeting(m))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [data])

  useEffect(() => {
    if (!meeting) return
    const prev = document.title
    document.title = `${meeting.name} 정산 내역`
    return () => {
      document.title = prev
    }
  }, [meeting])

  const result = useMemo(() => (meeting ? settleMeeting(meeting) : null), [meeting])
  const payoff = useMemo(() => (meeting && result ? settlePayoff(meeting, result) : null), [meeting, result])
  const roundDiff = result ? result.collected - (result.total - result.unassigned) : 0

  return (
    <div className="page">
      <header className="topbar">
        {fromApp && (
          <button className="icon-btn" onClick={() => goBack('/')} aria-label="뒤로">
            <Icon name="back" />
          </button>
        )}
        <div className="brand">
          <Logo size={30} />
          더치펀치
        </div>
      </header>

      {failed && (
        <main className="content">
          <div className="empty">정산 내역을 열 수 없습니다</div>
        </main>
      )}

      {meeting && result && (
        <>
          <section className="hero">
            <h2 className="sv-title">{meeting.name}</h2>
            <div className="hero-date">
              <Icon name="calendar" size={14} />
              {fmtDateRange(meeting.startDate, meeting.endDate)}
            </div>
            <div className="hero-total">
              <span>전체</span>
              <strong>{won(result.total)}</strong>
            </div>
            <div className="hero-split sv-split">
              <div>
                <span>인원</span>
                <b>{meeting.members.length}명</b>
              </div>
              <div>
                <span>주류</span>
                <b className="alc-text">{won(result.alcoholTotal)}</b>
              </div>
              <div>
                <span>걷을 금액</span>
                <b className="brand-text">{won(result.collected)}</b>
              </div>
            </div>
          </section>

          <main className="content">
            <h3 className="section-title">1인 정산</h3>
            <SettleList meeting={meeting} result={result} payoff={payoff} />
            {(roundDiff !== 0 || result.unassigned !== 0) && (
              <dl className="card settle-sum">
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
            )}

            {result.rows.length > 0 && meeting.members.length > 0 && (
              <>
                <h3 className="section-title">정산표</h3>
                <SettleMatrix meeting={meeting} result={result} />
              </>
            )}

            {result.rows.length > 0 && <h3 className="section-title">일정별 내역</h3>}
            {result.rows.map(({ schedule: s, result: r }) => {
              const absent = meeting.members.filter((m) => attendanceOf(m, s) === 'absent')
              const paid = payoff ? schedulePaid(meeting, s, r.total, payoff.treasurerId) : null
              const payers = paid ? meeting.members.filter((m) => paid[m.id] !== undefined) : []
              return (
                <section key={s.id} className="card sv-sched">
                  <div className="sv-head">
                    <h3>{s.title}</h3>
                    <strong>{won(r.total)}</strong>
                  </div>
                  <div className="sv-meta">
                    {fmtShort(s.datetime)}
                    {s.place && ` · ${s.place}`}
                  </div>

                  <div className="sv-people">
                    <span className="sv-label">참여 {r.participants.length}명</span>
                    {r.participants.map((m) => (
                      <span key={m.id} className="sv-p">
                        {m.name}
                        {attendanceOf(m, s) === 'sober' && <em className="tag sober">비음주</em>}
                      </span>
                    ))}
                  </div>
                  {absent.length > 0 && (
                    <div className="sv-people">
                      <span className="sv-label">불참</span>
                      {absent.map((m) => (
                        <span key={m.id} className="sv-p absent">
                          {m.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {paid && payers.length > 1 && (
                    <div className="sv-people">
                      <span className="sv-label">결제</span>
                      {payers.map((m) => (
                        <span key={m.id} className="sv-p">
                          {m.name} {won(paid[m.id])}
                        </span>
                      ))}
                    </div>
                  )}

                  {s.items.length > 0 && (
                    <ul className="sv-items">
                      {s.items.map((it) => {
                        const payers = itemPayers(meeting, s, it)
                        const excluded = r.participants.filter((m) => it.excludedMemberIds.includes(m.id))
                        const payerId = itemPayment(s, it.id)?.memberId
                        const payer = meeting.members.find((m) => m.id === (payerId ?? meeting.treasurerId))
                        return (
                          <li key={it.id}>
                            <div className="sv-item-main">
                              <span>{it.name}</span>
                              <b className={it.amount < 0 ? 'neg' : ''}>{won(it.amount)}</b>
                            </div>
                            <div className="ir-tags sv-item-tags">
                              <span className={`chip ${it.isAlcohol ? 'alc on' : ''}`}>{it.isAlcohol ? '주류' : '일반'}</span>
                              <span className={`chip ${excluded.length ? 'exc on' : ''}`}>
                                <Icon name="users" size={14} />
                                {payers.length}명
                              </span>
                              {meeting.treasurerId && payer && (
                                <span className="chip payer">
                                  <Icon name="bill" size={14} />
                                  <span>{payer.name}</span>
                                </span>
                              )}
                              <span className={`ir-each${payers.length ? '' : ' warn-text'}`}>
                                {payers.length ? `1인 ${num(it.amount / payers.length)}` : '부담 인원 없음'}
                              </span>
                            </div>
                            {excluded.length > 0 && (
                              <div className="sv-item-sub">제외 {excluded.map((m) => m.name).join(', ')}</div>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}

                  {r.participants.length > 0 && <PerMemberTable result={r} />}
                </section>
              )
            })}
          </main>
        </>
      )}
    </div>
  )
}
