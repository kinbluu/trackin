import { useState } from 'react'
import { categoryOf } from '../lib/categories.ts'
import { dayLabel, currentMonth, monthLabel, shiftMonth } from '../lib/month.ts'
import { idr, idrShort } from '../lib/money.ts'
import { useStore } from '../lib/store.ts'
import { buildInsights } from '../lib/insights.ts'
import { categorySpend, summarize } from '../lib/summary.ts'
import { Bar, Card, Empty, SectionTitle } from '../ui.tsx'

type Props = {
  onGoImport: () => void
  onOpenTx: (id: string) => void
}

export default function Home({ onGoImport, onOpenTx }: Props) {
  const { tx, budgets, settings } = useStore()
  const [month, setMonth] = useState(currentMonth())
  const summary = summarize(tx, month, settings)
  const insights = buildInsights(tx, month, settings, budgets)

  const alerts = Object.entries(budgets)
    .map(([categoryId, limit]) => ({
      categoryId,
      limit,
      spent: categorySpend(tx, month, settings, categoryId),
    }))
    .filter((item) => item.spent / item.limit >= 0.8)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)

  const recent = [...summary.counted]
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)))
    .slice(0, 5)

  return (
    <div className="screen">
      <div className="month-nav">
        <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Bulan sebelumnya">
          ‹
        </button>
        <span className="month-label">{monthLabel(month)}</span>
        <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Bulan berikutnya">
          ›
        </button>
      </div>

      <Card className="hero-card">
        <p className="label">Pengeluaran bulan ini</p>
        <p className="display">{idr(summary.spent)}</p>
        <div className="hero-grid">
          <div>
            <p className="label">Masuk</p>
            <p className="value in">{idr(summary.income)}</p>
          </div>
          <div>
            <p className="label">Harian</p>
            <p className="value">{idrShort(summary.dailyAverage)}</p>
          </div>
          <div>
            <p className="label">Selisih</p>
            <p className={'value ' + (summary.net >= 0 ? 'in' : 'out')}>{idr(summary.net)}</p>
          </div>
        </div>
        {summary.transfers > 0 && (
          <p className="footnote">
            {idr(summary.transfers)} pindah antar-akun tidak dihitung sebagai pengeluaran.
          </p>
        )}
      </Card>

      {insights.length > 0 && (
        <Card className="insight-card">
          <SectionTitle>Perhatian</SectionTitle>
          <ul className="insight-list">
            {insights.map((insight) => (
              <li key={insight.title} className={'insight ' + insight.tone}>
                <p className="insight-title">{insight.title}</p>
                <p className="footnote">{insight.detail}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {alerts.length > 0 && (
        <Card className="alert-card">
          <SectionTitle>Anggaran</SectionTitle>
          {alerts.map((item) => {
            const category = categoryOf(item.categoryId)
            const ratio = item.spent / item.limit
            return (
              <div className="alert-row" key={item.categoryId}>
                <div className="row-between">
                  <span>
                    {category.emoji} {category.label}
                  </span>
                  <span className={'value ' + (ratio > 1 ? 'out' : 'warn-text')}>
                    {idrShort(item.spent)} / {idrShort(item.limit)}
                  </span>
                </div>
                <Bar value={ratio * 100} tone={ratio > 1 ? 'over' : 'warn'} />
              </div>
            )
          })}
        </Card>
      )}

      {!summary.hasData && (
        <Empty
          title="Belum ada transaksi bulan ini"
          hint="Tempel notifikasi transaksi dari email, atau catat tunai dengan tombol +."
        >
          <button type="button" className="btn primary" onClick={onGoImport}>
            Impor dari notifikasi
          </button>
        </Empty>
      )}

      {summary.byCategory.length > 0 && (
        <Card>
          <SectionTitle>Ke mana uang pergi</SectionTitle>
          <ul className="cat-list">
            {summary.byCategory.map((category) => (
              <li key={category.id}>
                <div className="row-between">
                  <span className="cat-name">
                    {category.emoji} {category.label}
                  </span>
                  <span className="cat-amount">{idr(category.total)}</span>
                </div>
                <Bar value={category.share * 100} />
                <p className="footnote">{Math.round(category.share * 100)}% dari pengeluaran</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {recent.length > 0 && (
        <Card>
          <SectionTitle>Terakhir</SectionTitle>
          <ul className="tx-list">
            {recent.map((item) => {
              const category = categoryOf(item.category)
              return (
                <li key={item.id}>
                  <button type="button" className="tx-row" onClick={() => onOpenTx(item.id)}>
                    <span className="tx-icon">{category.emoji}</span>
                    <span className="tx-main">
                      <span className="tx-merchant">{item.merchant}</span>
                      <span className="tx-meta">
                        {dayLabel(item.date)} · {category.label}
                        {item.internal ? ' · transfer' : ''}
                      </span>
                    </span>
                    <span className={'tx-amount ' + (item.direction === 'in' ? 'in' : 'out')}>
                      {item.direction === 'in' ? '+' : '−'}
                      {idrShort(item.amount)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
