import { useState } from 'react'
import { Button, Input, SegmentedControl, Sheet } from 'glisse'
import { CATEGORY_ITEMS } from '../lib/categories.ts'
import { idr } from '../lib/money.ts'
import { todayKey } from '../lib/month.ts'
import { actions } from '../lib/store.ts'
import { Select } from '../ui.tsx'

const DIRECTIONS = [
  { value: 'out', label: 'Keluar' },
  { value: 'in', label: 'Masuk' },
]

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
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Catat cepat"
      closeButton
    >
      <div className="sheet-body">
        <label className="label" htmlFor="quick-amount">
          Nominal
        </label>
        <Input
          id="quick-amount"
          inputMode="numeric"
          value={raw}
          onValueChange={setRaw}
          placeholder="0"
          size="lg"
          autoFocus
        />
        <p className="display small">{amount > 0 ? idr(amount) : 'Rp0'}</p>

        <p className="label" id="quick-direction">
          Arah
        </p>
        <SegmentedControl
          aria-labelledby="quick-direction"
          items={DIRECTIONS}
          value={direction}
          onValueChange={(value) => setDirection(value as 'out' | 'in')}
          size="lg"
        />

        <p className="label" id="quick-category">
          Kategori
        </p>
        <Select
          aria-labelledby="quick-category"
          items={CATEGORY_ITEMS}
          value={category}
          onValueChange={setCategory}
          size="lg"
        />

        <label className="label" htmlFor="quick-note">
          Catatan (opsional)
        </label>
        <Input
          id="quick-note"
          value={merchant}
          onValueChange={setMerchant}
          placeholder="misal: parkir, jajan pasar"
        />

        <Button variant="filled" onClick={save} disabled={!canSave}>
          Simpan
        </Button>
      </div>
    </Sheet>
  )
}
