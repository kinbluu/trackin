import { CATEGORIES } from '../lib/categories.ts'
import { currentMonth, monthLabel } from '../lib/month.ts'
import { idr, idrShort } from '../lib/money.ts'
import { actions, useStore } from '../lib/store.ts'
import { categorySpend, summarize } from '../lib/summary.ts'
import { Bar, Card, Tone } from '../ui.tsx'

export default function Budget() {
  const { tx, budgets, settings } = useStore()
  const month = currentMonth()
  const summary = summarize(tx, month, settings)

  const totalLimit = Object.values(budgets).reduce((sum, value) => sum + value, 0)

  return (
    <div className="screen">
      <h1 className="screen-title">Anggaran</h1>
      <p className="footnote">
        {monthLabel(month)} · terpakai {idr(summary.spent)}
        {totalLimit > 0 ? ' dari ' + idr(totalLimit) + ' yang kamu rencanakan' : ', belum ada batas yang diisi'}
      </p>

      <Card>
        <ul className="budget-list">
          {CATEGORIES.filter((category) => category.id !== 'lain').map((category) => {
            const limit = budgets[category.id] ?? 0
            const spent = categorySpend(tx, month, settings, category.id)
            const ratio = limit > 0 ? (spent / limit) * 100 : 0
            return (
              <li key={category.id}>
                <div className="row-between">
                  <span className="cat-name">
                    {category.emoji} {category.label}
                  </span>
                  {limit > 0 ? <Tone value={spent} limit={limit} /> : <span className="pill">belum diisi</span>}
                </div>
                <div className="budget-input">
                  <span className="prefix">Rp</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="10000"
                    placeholder="0"
                    value={limit > 0 ? limit : ''}
                    onChange={(event) => actions.setBudget(category.id, Number(event.target.value) || 0)}
                    aria-label={'Batas anggaran ' + category.label}
                  />
                </div>
                <div className="row-between footnote">
                  <span>terpakai {idr(spent)}</span>
                  {limit > 0 && <span>{Math.round(ratio)}%</span>}
                </div>
                {limit > 0 && (
                  <Bar value={ratio} tone={ratio > 100 ? 'over' : ratio >= 80 ? 'warn' : 'ok'} />
                )}
                {limit > 0 && ratio > 100 && (
                  <p className="footnote over-text">Lewat {idrShort(spent - limit)} dari batas bulan ini.</p>
                )}
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
