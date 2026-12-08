import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { actions, useMeeting, type ItemInput } from '../store'
import type { Item } from '../types'
import { itemPayers, itemPayment, settleSchedule } from '../lib/settle'
import { fmtDate, fmtTime, num, won } from '../lib/format'
import { useGoBack } from '../lib/nav'
import Icon from '../components/Icon'
import ScheduleFormModal from '../components/ScheduleFormModal'
import ItemFormModal from '../components/ItemFormModal'
import AttendanceModal from '../components/AttendanceModal'
import PerMemberModal from '../components/PerMemberModal'
import ReceiptScanModal from '../components/ReceiptScanModal'
import PaymentModal from '../components/PaymentModal'
import { toast } from '../components/Toast'

export default function ScheduleDetail() {
  const { mid = '', sid = '' } = useParams()
  const meeting = useMeeting(mid)
  const schedule = meeting?.schedules.find((s) => s.id === sid)
  const goBack = useGoBack()
  const result = useMemo(() => (meeting && schedule ? settleSchedule(meeting, schedule) : null), [meeting, schedule])
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)
  const deleting = useRef(false)
  const [scanFile, setScanFile] = useState<File | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [itemForm, setItemForm] = useState<{ item?: Item } | null>(null)
  const [attOpen, setAttOpen] = useState(false)
  const [perOpen, setPerOpen] = useState(false)
  const [payOpen, setPayOpen] = useState(false)

  if (!meeting) return <Navigate to="/" replace />
  if (!schedule || !result) return deleting.current ? null : <Navigate to={`/m/${mid}`} replace />

  const treasurer = meeting.members.find((m) => m.id === meeting.treasurerId)
  const otherPayers = new Set(
    (schedule.payments ?? [])
      .filter((p) => p.amount && p.memberId !== treasurer?.id && meeting.members.some((m) => m.id === p.memberId))
      .map((p) => p.memberId),
  ).size

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) setScanFile(f)
  }
  const onScanned = (items: ItemInput[]) => {
    actions.addItems(mid, sid, items)
    setScanFile(null)
    toast(`${items.length}개 품목을 추가했습니다`)
  }

  return (
    <div className="page">
      <header className="topbar">
        <button className="icon-btn" onClick={() => goBack(`/m/${mid}`)} aria-label="뒤로">
          <Icon name="back" />
        </button>
        <h1 className="topbar-title">{schedule.title}</h1>
        <button className="icon-btn" onClick={() => setEditOpen(true)} aria-label="일정 수정">
          <Icon name="edit" />
        </button>
      </header>

      <section className="hero">
        <div className="hero-date">
          <Icon name="calendar" size={14} />
          {fmtDate(schedule.datetime.slice(0, 10))} {fmtTime(schedule.datetime)}
          {schedule.place && (
            <>
              <Icon name="pin" size={14} />
              {schedule.place}
            </>
          )}
        </div>
        {schedule.memo && <p className="hero-desc">{schedule.memo}</p>}
        <div className="hero-total">
          <span>전체</span>
          <strong>{won(result.total)}</strong>
          {treasurer && (
            <button className="btn sm hero-pay" onClick={() => setPayOpen(true)} aria-label="결제">
              <Icon name="bill" size={16} />
              <span>{otherPayers ? `${otherPayers + 1}명` : treasurer.name}</span>
            </button>
          )}
        </div>
        <div className="hero-split two">
          <div>
            <span>주류</span>
            <b className="alc-text">{won(result.alcoholTotal)}</b>
          </div>
          <div>
            <span>그 외</span>
            <b>{won(result.foodTotal)}</b>
          </div>
        </div>
        <div className="hero-actions">
          <button className="btn sm" onClick={() => setAttOpen(true)}>
            <Icon name="users" size={16} />
            참여 {result.participants.length}명 · 음주 {result.drinkers}명
          </button>
          <button className="btn sm" onClick={() => setPerOpen(true)}>
            <Icon name="receipt" size={16} />
            인당 금액
          </button>
        </div>
      </section>

      <main className="content">
        {result.unassigned !== 0 && (
          <div className="alert warn">
            <Icon name="alert" size={18} />
            미배분 {won(result.unassigned)} · {result.unassignedItems.map((i) => i.name).join(', ')}
          </div>
        )}

        <div className="action-grid">
          <button className="btn primary" onClick={() => camRef.current?.click()}>
            <Icon name="camera" size={18} />
            영수증 촬영
          </button>
          <button className="btn" onClick={() => galRef.current?.click()}>
            <Icon name="image" size={18} />
            앨범
          </button>
          <button className="btn" onClick={() => setItemForm({})}>
            <Icon name="plus" size={18} />
            직접 입력
          </button>
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
        <input ref={galRef} type="file" accept="image/*" hidden onChange={onFile} />

        <ul className="item-list">
          {schedule.items.map((it) => {
            const payers = itemPayers(meeting, schedule, it)
            const excluded = result.participants.length - payers.length
            const payerId = itemPayment(schedule, it.id)?.memberId
            const payer = meeting.members.find((m) => m.id === payerId) ?? treasurer
            return (
              <li key={it.id} className="card item-row" onClick={() => setItemForm({ item: it })}>
                <button className="ir-main">
                  <span className="ir-name">{it.name}</span>
                  <span className={`ir-amt${it.amount < 0 ? ' neg' : ''}`}>{won(it.amount)}</span>
                </button>
                <div className="ir-tags">
                  <button
                    className={`chip ${it.isAlcohol ? 'alc on' : ''}`}
                    aria-pressed={it.isAlcohol}
                    onClick={(e) => {
                      e.stopPropagation()
                      actions.updateItem(mid, sid, it.id, { isAlcohol: !it.isAlcohol })
                    }}
                  >
                    {it.isAlcohol ? '주류' : '일반'}
                  </button>
                  <span className={`chip ${excluded ? 'exc on' : ''}`}>
                    <Icon name="users" size={14} />
                    {payers.length}명
                  </span>
                  {treasurer && payer && (
                    <span className="chip payer">
                      <Icon name="bill" size={14} />
                      <span>{payer.name}</span>
                    </span>
                  )}
                  <span className={`ir-each${payers.length ? '' : ' warn-text'}`}>
                    {payers.length ? `1인 ${num(it.amount / payers.length)}` : '부담 인원 없음'}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      </main>

      {editOpen && (
        <ScheduleFormModal
          meeting={meeting}
          schedule={schedule}
          onClose={() => setEditOpen(false)}
          onDeleted={() => {
            deleting.current = true
            goBack(`/m/${mid}`)
          }}
        />
      )}
      {itemForm && (
        <ItemFormModal meeting={meeting} schedule={schedule} item={itemForm.item} onClose={() => setItemForm(null)} />
      )}
      {attOpen && <AttendanceModal meeting={meeting} schedule={schedule} onClose={() => setAttOpen(false)} />}
      {payOpen && (
        <PaymentModal meeting={meeting} schedule={schedule} total={result.total} onClose={() => setPayOpen(false)} />
      )}
      {perOpen && <PerMemberModal meeting={meeting} schedule={schedule} onClose={() => setPerOpen(false)} />}
      {scanFile && <ReceiptScanModal file={scanFile} onClose={() => setScanFile(null)} onConfirm={onScanned} />}
    </div>
  )
}
