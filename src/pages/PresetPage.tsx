import { useState } from 'react'
import { useStore } from '../store'
import type { Preset } from '../types'
import { useGoBack } from '../lib/nav'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import PresetFormModal from '../components/PresetFormModal'

export default function PresetPage() {
  const presets = useStore((s) => s.presets)
  const goBack = useGoBack()
  const [form, setForm] = useState<{ preset?: Preset } | null>(null)

  return (
    <div className="page">
      <header className="topbar">
        <button className="icon-btn" onClick={() => goBack('/')} aria-label="뒤로">
          <Icon name="back" />
        </button>
        <h1 className="topbar-title">멤버 프리셋</h1>
      </header>

      <main className="content">
        {presets.length === 0 ? (
          <div className="empty">
            <Logo size={76} />
            <button className="btn primary" onClick={() => setForm({})}>
              <Icon name="plus" />
              프리셋 추가
            </button>
          </div>
        ) : (
          <ul className="card-list">
            {presets.map((p) => (
              <li key={p.id}>
                <button className="card preset-card" onClick={() => setForm({ preset: p })}>
                  <span className="preset-top">
                    <span className="preset-name">{p.name}</span>
                    <span className="muted">{p.members.length}명</span>
                  </span>
                  <span className="chips">
                    {p.members.map((m) => (
                      <span key={m.name} className={`name-chip${m.nonDrinker ? ' sober' : ''}`}>
                        {m.name}
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      {presets.length > 0 && (
        <button className="fab" onClick={() => setForm({})}>
          <Icon name="plus" />
          프리셋 추가
        </button>
      )}
      {form && <PresetFormModal preset={form.preset} onClose={() => setForm(null)} />}
    </div>
  )
}
