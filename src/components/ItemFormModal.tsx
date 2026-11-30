import { useState, type FormEvent } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import AmountInput from './AmountInput'
import { actions } from '../store'
import type { Item } from '../types'
import { isAlcoholName } from '../lib/alcohol'

interface Props {
  mid: string
  sid: string
  item?: Item
  onClose: () => void
}

export default function ItemFormModal({ mid, sid, item, onClose }: Props) {
  const [name, setName] = useState(item?.name ?? '')
  const [qty, setQty] = useState(String(item?.qty ?? 1))
  const [amount, setAmount] = useState(item?.amount ?? 0)
  const [isAlcohol, setIsAlcohol] = useState(item?.isAlcohol ?? false)
  const [touched, setTouched] = useState(!!item)

  const onName = (v: string) => {
    setName(v)
    if (!touched) setIsAlcohol(isAlcoholName(v))
  }
  const pickKind = (alc: boolean) => {
    setIsAlcohol(alc)
    setTouched(true)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n || !amount) return
    const data = { name: n, qty: Math.max(1, parseInt(qty, 10) || 1), amount, isAlcohol }
    if (item) actions.updateItem(mid, sid, item.id, data)
    else actions.addItems(mid, sid, [data])
    onClose()
  }

  const remove = () => {
    if (!item || !window.confirm(`'${item.name}' 품목을 삭제할까요?`)) return
    actions.deleteItem(mid, sid, item.id)
    onClose()
  }

  return (
    <Sheet
      title={item ? '품목 수정' : '품목 추가'}
      onClose={onClose}
      footer={
        <>
          {item && (
            <button type="button" className="btn danger-ghost" onClick={remove}>
              <Icon name="trash" size={18} />
              삭제
            </button>
          )}
          <button type="submit" form="item-form" className="btn primary grow" disabled={!name.trim() || !amount}>
            {item ? '저장' : '추가'}
          </button>
        </>
      }
    >
      <form id="item-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="label">품목명</span>
          <input value={name} onChange={(e) => onName(e.target.value)} maxLength={40} autoFocus={!item} />
        </label>
        <div className="row2 qty-amt">
          <label className="field">
            <span className="label">수량</span>
            <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="field">
            <span className="label">금액</span>
            <AmountInput value={amount} onChange={setAmount} allowNegative className="num-input" />
          </label>
        </div>
        <div className="field">
          <span className="label">구분</span>
          <div className="seg wide" role="radiogroup" aria-label="구분">
            <button
              type="button"
              role="radio"
              aria-checked={!isAlcohol}
              className={!isAlcohol ? 'on plain' : ''}
              onClick={() => pickKind(false)}
            >
              일반
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isAlcohol}
              className={isAlcohol ? 'on alc' : ''}
              onClick={() => pickKind(true)}
            >
              주류
            </button>
          </div>
        </div>
      </form>
    </Sheet>
  )
}
