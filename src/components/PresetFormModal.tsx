import { useState, type FormEvent } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import { actions } from '../store'
import type { Preset, PresetMember } from '../types'
import { splitNames } from '../lib/format'

interface Props {
  preset?: Preset
  initialName?: string
  initialMembers?: PresetMember[]
  onClose: () => void
  onSaved?: () => void
}

export default function PresetFormModal({ preset, initialName, initialMembers, onClose, onSaved }: Props) {
  const [name, setName] = useState(preset?.name ?? initialName ?? '')
  const [members, setMembers] = useState<PresetMember[]>(preset?.members ?? initialMembers ?? [])
  const [input, setInput] = useState('')

  const addNames = (e: FormEvent) => {
    e.preventDefault()
    const names = splitNames(input).filter((n) => !members.some((m) => m.name === n))
    if (names.length) setMembers([...members, ...names.map((n) => ({ name: n, nonDrinker: false }))])
    setInput('')
  }

  const upd = (i: number, patch: Partial<PresetMember>) =>
    setMembers(members.map((m, j) => (j === i ? { ...m, ...patch } : m)))

  const save = () => {
    const n = name.trim()
    const list = members.map((m) => ({ ...m, name: m.name.trim() })).filter((m) => m.name)
    if (!n || !list.length) return
    if (preset) actions.updatePreset(preset.id, n, list)
    else actions.addPreset(n, list)
    onClose()
    onSaved?.()
  }

  const remove = () => {
    if (!preset || !window.confirm(`'${preset.name}' 프리셋을 삭제할까요?`)) return
    actions.deletePreset(preset.id)
    onClose()
  }

  return (
    <Sheet
      title={preset ? '프리셋 수정' : '프리셋 추가'}
      onClose={onClose}
      tall
      footer={
        <>
          {preset && (
            <button type="button" className="btn danger-ghost" onClick={remove}>
              <Icon name="trash" size={18} />
              삭제
            </button>
          )}
          <button
            type="button"
            className="btn primary grow"
            disabled={!name.trim() || !members.length}
            onClick={save}
          >
            저장 · {members.length}명
          </button>
        </>
      }
    >
      <div className="form">
        <label className="field">
          <span className="label">프리셋 이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus={!preset} />
        </label>
        <div className="field">
          <span className="label">멤버</span>
          <form className="add-row" onSubmit={addNames}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="이름"
              enterKeyHint="done"
              aria-label="멤버 이름"
            />
            <button className="btn" disabled={!input.trim()}>
              추가
            </button>
          </form>
        </div>
        <ul className="pm-list">
          {members.map((m, i) => (
            <li key={i} className="pm-row">
              <input
                value={m.name}
                onChange={(e) => upd(i, { name: e.target.value })}
                aria-label="이름"
                maxLength={20}
              />
              <button
                type="button"
                className={`chip ${m.nonDrinker ? 'sober' : ''}`}
                aria-pressed={m.nonDrinker}
                onClick={() => upd(i, { nonDrinker: !m.nonDrinker })}
              >
                {m.nonDrinker ? '비음주' : '음주'}
              </button>
              <button
                type="button"
                className="icon-btn sm"
                aria-label={`${m.name} 빼기`}
                onClick={() => setMembers(members.filter((_, j) => j !== i))}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  )
}
