import { useEffect, useMemo, useState } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import type { Meeting } from '../types'
import type { MeetingResult } from '../lib/settle'
import { renderSettlementPng } from '../lib/image'
import { canShareFile, downloadBlob, isNative, shareFile } from '../lib/share'

interface Props {
  meeting: Meeting
  result: MeetingResult
  onClose: () => void
}

export default function ShareImageModal({ meeting, result, onClose }: Props) {
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    let u = ''
    renderSettlementPng(meeting, result)
      .then((b) => {
        if (!alive) return
        u = URL.createObjectURL(b)
        setBlob(b)
        setUrl(u)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
      if (u) URL.revokeObjectURL(u)
    }
  }, [meeting, result])

  const fileName = `더치펀치_${meeting.name}_정산표.png`.replace(/[\\/:*?"<>|\s]+/g, '_')
  const file = useMemo(() => (blob ? new File([blob], fileName, { type: 'image/png' }) : null), [blob, fileName])
  const sharable = file ? canShareFile(file) : false

  return (
    <Sheet
      title="정산표 이미지"
      onClose={onClose}
      tall
      footer={
        <>
          {!isNative && (
            <button type="button" className="btn grow" disabled={!blob} onClick={() => blob && downloadBlob(blob, fileName)}>
              <Icon name="download" size={18} />
              저장
            </button>
          )}
          {sharable && (
            <button
              type="button"
              className="btn primary grow"
              onClick={() => file && shareFile(file, `${meeting.name} 정산표`)}
            >
              <Icon name="share" size={18} />
              공유
            </button>
          )}
        </>
      }
    >
      {failed && <div className="alert warn">이미지 생성 실패</div>}
      {!url && !failed && (
        <div className="ocr-progress">
          <div className="spinner" />
        </div>
      )}
      {url && <img src={url} alt={`${meeting.name} 정산표`} className="share-img" />}
    </Sheet>
  )
}
