import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Meeting } from '../../types'
import { settlePayoff, type MeetingResult } from '../../lib/settle'
import { signedWon, won } from '../../lib/format'
import { buildSummaryText, canShareText, copyText, shareLinkBase, shareText } from '../../lib/share'
import { encodeMeeting } from '../../lib/shareLink'
import { fitsKakaoShare, loadKakao, shareKakao } from '../../lib/kakao'
import Icon from '../../components/Icon'
import ShareImageModal from '../../components/ShareImageModal'
import SettleMatrix from '../../components/SettleMatrix'
import SettleList from '../../components/SettleList'
import { toast } from '../../components/Toast'

interface Props {
  meeting: Meeting
  result: MeetingResult
}

export default function SettleTab({ meeting, result }: Props) {
  const [imgOpen, setImgOpen] = useState(false)
  const nav = useNavigate()
  const [code, setCode] = useState<string>()
  const link = code ? `${shareLinkBase()}#/v/${code}` : undefined
  const [kakao, setKakao] = useState(false)

  useEffect(() => {
    let alive = true
    loadKakao().then((ok) => alive && setKakao(ok))
    return () => {
      alive = false
    }
  }, [])

  // 정산 상세 페이지 주소(#/v/…) — 누르는 순간 바로 공유·이동되도록 미리 만들어 둔다
  useEffect(() => {
    let alive = true
    encodeMeeting(meeting)
      .then((c) => alive && setCode(c))
      .catch(() => alive && setCode(undefined))
    return () => {
      alive = false
    }
  }, [meeting])
  const roundDiff = result.collected - (result.total - result.unassigned)
  const kakaoTooBig = !!link && !fitsKakaoShare(meeting, result, link)
  const payoff = settlePayoff(meeting, result)
  const treasurer = payoff && meeting.members.find((m) => m.id === payoff.treasurerId)

  const copy = async (text: string) => {
    toast((await copyText(text)) ? '복사했습니다' : '복사하지 못했습니다')
  }
  const share = async () => {
    const text = buildSummaryText(meeting, result, link)
    const ok = await shareText(`${meeting.name} 정산`, text)
    if (!ok) copy(text)
  }
  const shareKa = () => {
    if (!link || !shareKakao(meeting, result, link)) toast('카카오톡 공유를 열 수 없습니다')
  }

  return (
    <>
      <SettleList meeting={meeting} result={result} payoff={payoff} />

      <dl className="card settle-sum">
        {treasurer && (
          <div>
            <dt>총무</dt>
            <dd>{treasurer.name}</dd>
          </div>
        )}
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
        {kakao && (
          <button className="btn kakao" onClick={shareKa} disabled={!link || !meeting.members.length || kakaoTooBig}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M12 3.5C6.75 3.5 2.5 6.86 2.5 11c0 2.66 1.76 5 4.4 6.33l-.9 3.3c-.08.3.26.54.52.37l3.94-2.6c.5.06 1.02.1 1.54.1 5.25 0 9.5-3.36 9.5-7.5S17.25 3.5 12 3.5z" />
            </svg>
            카카오톡 공유
          </button>
        )}
        {canShareText() && (
          <button className="btn" onClick={share}>
            <Icon name="share" size={18} />
            공유
          </button>
        )}
        <button className="btn" onClick={() => code && nav(`/v/${code}`)} disabled={!code}>
          <Icon name="receipt" size={18} />
          정산 상세보기
        </button>
        <button className="btn primary" onClick={() => setImgOpen(true)} disabled={!meeting.members.length}>
          <Icon name="image" size={18} />
          정산표 이미지
        </button>
      </div>
      {kakao && kakaoTooBig && (
        <p className="share-warn">정산 내역이 너무 길어 카카오톡 공유가 불가능합니다. '공유'로 보내 주세요.</p>
      )}

      {result.rows.length > 0 && meeting.members.length > 0 && (
        <>
          <h3 className="section-title">정산표</h3>
          <SettleMatrix meeting={meeting} result={result} />
        </>
      )}

      {imgOpen && <ShareImageModal meeting={meeting} result={result} onClose={() => setImgOpen(false)} />}
    </>
  )
}
