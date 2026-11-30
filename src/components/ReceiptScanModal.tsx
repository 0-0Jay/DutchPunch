import { useEffect, useState } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import AmountInput from './AmountInput'
import type { ItemInput } from '../store'
import { recognizeReceipt, type OcrProgress } from '../lib/ocr'
import { parseReceipt } from '../lib/receipt'
import { signedWon, won } from '../lib/format'
import { uid } from '../lib/id'

interface Row extends ItemInput {
  key: string
}

interface Props {
  file: File
  onClose: () => void
  onConfirm: (items: ItemInput[]) => void
}

const emptyRow = (): Row => ({ key: uid(), name: '', qty: 1, amount: 0, isAlcohol: false })

export default function ReceiptScanModal({ file, onClose, onConfirm }: Props) {
  const [phase, setPhase] = useState<'ocr' | 'review' | 'error'>('ocr')
  const [prog, setProg] = useState<OcrProgress>({ status: '이미지 준비 중', progress: 0 })
  const [rows, setRows] = useState<Row[]>([])
  const [receiptTotal, setReceiptTotal] = useState(0)
  const [raw, setRaw] = useState('')
  const [preview, setPreview] = useState('')
  const [zoom, setZoom] = useState(false)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setPreview(url)
    let alive = true
    recognizeReceipt(file, (p) => alive && setProg(p))
      .then((text) => {
        if (!alive) return
        const parsed = parseReceipt(text)
        setRaw(text)
        setRows(parsed.items.length ? parsed.items.map((it) => ({ ...it, key: uid() })) : [emptyRow()])
        setReceiptTotal(parsed.receiptTotal ?? 0)
        setPhase('review')
      })
      .catch((err) => {
        console.error(err)
        if (alive) setPhase('error')
      })
    return () => {
      alive = false
      URL.revokeObjectURL(url)
    }
  }, [file])

  const upd = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const del = (key: string) => setRows((rs) => rs.filter((r) => r.key !== key))

  const valid = rows.filter((r) => r.name.trim() && r.amount !== 0)
  const all = valid.reduce((a, r) => a + r.amount, 0)
  const alc = valid.filter((r) => r.isAlcohol).reduce((a, r) => a + r.amount, 0)
  const diff = receiptTotal ? all - receiptTotal : 0

  return (
    <Sheet
      title="영수증 인식"
      onClose={onClose}
      tall
      footer={
        phase === 'review' ? (
          <>
            <button type="button" className="btn ghost" onClick={onClose}>
              취소
            </button>
            <button
              type="button"
              className="btn primary grow"
              disabled={!valid.length}
              onClick={() => onConfirm(valid.map(({ key: _k, ...r }) => ({ ...r, name: r.name.trim() })))}
            >
              {valid.length}개 품목 추가
            </button>
          </>
        ) : undefined
      }
    >
      {preview && (
        <img
          src={preview}
          alt="영수증"
          className={`receipt-img${zoom ? ' zoom' : ''}`}
          onClick={() => setZoom((z) => !z)}
        />
      )}

      {phase === 'ocr' && (
        <div className="ocr-progress" role="status">
          <div className="spinner" />
          <div className="ocr-status">{prog.status}</div>
          <div className="bar">
            <i style={{ width: `${Math.round(prog.progress * 100)}%` }} />
          </div>
        </div>
      )}

      {phase === 'error' && (
        <div className="ocr-error">
          <Icon name="alert" size={28} />
          <span>인식 실패</span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setRows([emptyRow()])
              setPhase('review')
            }}
          >
            직접 입력
          </button>
        </div>
      )}

      {phase === 'review' && (
        <>
          <div className="scan-sum">
            <div>
              <span>주류</span>
              <strong className="alc-text">{won(alc)}</strong>
            </div>
            <div>
              <span>그 외</span>
              <strong>{won(all - alc)}</strong>
            </div>
            <div>
              <span>전체</span>
              <strong>{won(all)}</strong>
            </div>
          </div>
          <label className="total-check">
            <span className="label">영수증 합계</span>
            <AmountInput value={receiptTotal} onChange={setReceiptTotal} className="num-input" />
            {receiptTotal > 0 && (
              <span className={`badge ${diff === 0 ? 'ok' : 'warn'}`}>
                {diff === 0 ? '일치' : `차이 ${signedWon(diff)}`}
              </span>
            )}
          </label>

          <ul className="scan-list">
            {rows.map((r) => (
              <li key={r.key} className="scan-row">
                <input
                  className="scan-name"
                  value={r.name}
                  placeholder="품목명"
                  onChange={(e) => upd(r.key, { name: e.target.value })}
                />
                <button type="button" className="icon-btn sm" onClick={() => del(r.key)} aria-label="빼기">
                  <Icon name="close" size={16} />
                </button>
                <div className="scan-line2">
                  <span className="x">×</span>
                  <input
                    className="scan-qty"
                    inputMode="numeric"
                    value={r.qty}
                    aria-label="수량"
                    onChange={(e) => upd(r.key, { qty: parseInt(e.target.value.replace(/\D/g, ''), 10) || 1 })}
                  />
                  <AmountInput
                    className="scan-amt num-input"
                    value={r.amount}
                    allowNegative
                    aria-label="금액"
                    onChange={(n) => upd(r.key, { amount: n })}
                  />
                  <button
                    type="button"
                    className={`chip ${r.isAlcohol ? 'alc on' : ''}`}
                    aria-pressed={r.isAlcohol}
                    onClick={() => upd(r.key, { isAlcohol: !r.isAlcohol })}
                  >
                    {r.isAlcohol ? '주류' : '일반'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="btn ghost full" onClick={() => setRows((rs) => [...rs, emptyRow()])}>
            <Icon name="plus" size={18} />
            품목 추가
          </button>
          {raw && (
            <details className="raw">
              <summary>인식 원문</summary>
              <pre>{raw}</pre>
            </details>
          )}
        </>
      )}
    </Sheet>
  )
}
