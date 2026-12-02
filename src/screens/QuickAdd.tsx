import { useState } from 'react'
import { CATEGORIES } from '../lib/categories.ts'
import { idr } from '../lib/money.ts'
import { todayKey } from '../lib/month.ts'
import { actions } from '../lib/store.ts'
import { Sheet } from '../ui.tsx'

export default function QuickAdd({ onClose }: { onClose: () => void }) {
  const [raw, setRaw] = useState('')
  const [direction, setDirection] = useState<'out' | 'in'>('out')
  const [category, setCategory] = useState('makan')
  const [merchant, setMerchant] = useState('')

  const amount = Number(raw.replace(/\D/g, ''))
  const canSave = amount > 0

  function save() {
    if (!canSave) return
    actions.add([
      {
        date: todayKey(),
        amount,
        direction,
        merchant: merchant.trim() || (direction === 'in' ? 'Uang masuk' : 'Tunai'),
        category,
        internal: false,
        source: 'manual',
      },
    ])
    onClose()
  }

  return (
    <Sheet title="Catat cepat" onClose={onClose}>
      <p className="label">Nominal</p>
      <input
        className="amount-input"
        inputMode="numeric"
        value={raw}
        onChange={(event) => setRaw(event.target.value)}
        placeholder="0"
        aria-label="Nominal"
      />
      <p className="display small">{amount > 0 ? idr(amount) : 'Rp0'}</p>

      <div className="chips">
        <button type="button" className={'chip' + (direction === 'out' ? ' active' : '')} onClick={() => setDirection('out')}>
          Keluar
        </button>
        <button type="button" className={'chip' + (direction === 'in' ? ' active' : '')} onClick={() => setDirection('in')}>
          Masuk
        </button>
      </div>

      <p className="label">Kategori</p>
      <div className="chips">
        {CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={'chip' + (category === item.id ? ' active' : '')}
            onClick={() => setCategory(item.id)}
          >
            {item.emoji} {item.label}
          </button>
        ))}
      </div>

      <p className="label">Catatan (opsional)</p>
      <input
        className="text-input"
        value={merchant}
        onChange={(event) => setMerchant(event.target.value)}
        placeholder="misal: parkir, jajan pasar"
        aria-label="Catatan"
      />

      <button type="button" className="btn primary wide" onClick={save} disabled={!canSave}>
        Simpan
      </button>
    </Sheet>
  )
}
