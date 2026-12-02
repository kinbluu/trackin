import { useMemo, useState } from 'react'
import { CATEGORIES, categoryOf } from '../lib/categories.ts'
import { dayLabel } from '../lib/month.ts'
import { idr } from '../lib/money.ts'
import { actions, useStore } from '../lib/store.ts'
import { CategoryMark, Empty, Sheet } from '../ui.tsx'

type Filter = 'all' | 'out' | 'in' | 'internal'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'out', label: 'Keluar' },
  { id: 'in', label: 'Masuk' },
  { id: 'internal', label: 'Transfer' },
]

export default function Ledger({ focusId }: { focusId: string | null }) {
  const { tx } = useStore()
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<string | null>(focusId)

  const groups = useMemo(() => {
    const filtered = tx.filter((item) => {
      if (filter === 'all') return true
      if (filter === 'internal') return item.internal
      if (item.internal) return false
      return item.direction === filter
    })

    const sorted = [...filtered].sort((a, b) =>
      a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date),
    )

    const map = new Map<string, typeof sorted>()
    for (const item of sorted) {
      const list = map.get(item.date) ?? []
      list.push(item)
      map.set(item.date, list)
    }
    return [...map.entries()]
  }, [tx, filter])

  const active = selected ? tx.find((item) => item.id === selected) ?? null : null

  return (
    <div className="screen">
      <h1 className="screen-title">Transaksi</h1>
      <div className="chips" role="group" aria-label="Filter transaksi">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={'chip' + (filter === item.id ? ' active' : '')}
            onClick={() => setFilter(item.id)}
            aria-pressed={filter === item.id}
          >
            {item.label}
          </button>
        ))}
      </div>

      {groups.length === 0 && (
        <Empty title="Belum ada transaksi" hint="Impor notifikasi dulu, atau catat tunai lewat tombol +." />
      )}

      {groups.map(([date, items]) => {
        const dayOut = items.reduce((sum, item) => (item.direction === 'out' && !item.internal ? sum + item.amount : sum), 0)
        return (
          <section className="day-group" key={date}>
            <div className="day-head">
              <span>{dayLabel(date)}</span>
              <span>{dayOut > 0 ? '−' + idr(dayOut) : ''}</span>
            </div>
            <ul className="tx-list">
              {items.map((item) => {
                const category = categoryOf(item.category)
                return (
                  <li key={item.id}>
                    <button type="button" className="tx-row" onClick={() => setSelected(item.id)}>
                      <CategoryMark label={category.label} />
                      <span className="tx-main">
                        <span className="tx-merchant">{item.merchant}</span>
                        <span className="tx-meta">
                          {category.label} · {item.source}
                          {item.internal ? ' · transfer' : ''}
                        </span>
                      </span>
                      <span className={'tx-amount ' + (item.direction === 'in' ? 'in' : 'out')}>
                        {item.direction === 'in' ? '+' : '−'}
                        {idr(item.amount)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}

      {active && (
        <Sheet title="Ubah transaksi" onClose={() => setSelected(null)}>
          <p className="display small">{idr(active.amount)}</p>
          <p className="footnote">
            {active.merchant} · {active.date} · {active.source}
          </p>

          <p className="label" id="edit-direction">
            Arah
          </p>
          <div className="chips" role="group" aria-labelledby="edit-direction">
            <button
              type="button"
              className={'chip' + (active.direction === 'out' ? ' active' : '')}
              onClick={() => actions.update(active.id, { direction: 'out' })}
              aria-pressed={active.direction === 'out'}
            >
              Keluar
            </button>
            <button
              type="button"
              className={'chip' + (active.direction === 'in' ? ' active' : '')}
              onClick={() => actions.update(active.id, { direction: 'in' })}
              aria-pressed={active.direction === 'in'}
            >
              Masuk
            </button>
          </div>

          <p className="label" id="edit-category">
            Kategori
          </p>
          <div className="chips" role="group" aria-labelledby="edit-category">
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                className={'chip' + (active.category === category.id ? ' active' : '')}
                onClick={() => actions.update(active.id, { category: category.id })}
                aria-pressed={active.category === category.id}
              >
                {category.label}
              </button>
            ))}
          </div>

          <label className="switch-row">
            <input
              type="checkbox"
              checked={active.internal}
              onChange={(event) => actions.update(active.id, { internal: event.target.checked })}
            />
            <span>Transfer antar-akun sendiri (tidak dihitung pengeluaran)</span>
          </label>

          {active.raw && <p className="raw">{active.raw}</p>}

          <button
            type="button"
            className="btn danger"
            onClick={() => {
              actions.remove(active.id)
              setSelected(null)
            }}
          >
            Hapus transaksi
          </button>
        </Sheet>
      )}
    </div>
  )
}
