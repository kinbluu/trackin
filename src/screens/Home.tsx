import { useState } from "react";
import { Button } from "glisse";
import { categoryOf } from "../lib/categories.ts";
import {
  dayLabel,
  currentMonth,
  daysElapsed,
  monthLabel,
  periodRange,
  shiftMonth,
  todayKey,
  type Period,
} from "../lib/month.ts";
import { idr, idrShort } from "../lib/money.ts";
import { useStore } from "../lib/store.ts";
import { buildInsights } from "../lib/insights.ts";
import { categorySpend, periodBalance, summarizePeriod } from "../lib/summary.ts";
import { Bar } from "../components/Bar.tsx";
import { Card } from "../components/Card.tsx";
import { CategoryMark } from "../components/CategoryMark.tsx";
import { Empty } from "../components/Empty.tsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SectionTitle } from "../components/SectionTitle.tsx";
import { PeriodFilter } from "../components/PeriodFilter.tsx";

type Props = {
  onGoImport: () => void;
  onOpenTx: (id: string) => void;
};

export default function Home({ onGoImport, onOpenTx }: Props) {
  const { tx, budgets, settings } = useStore();
  const [month, setMonth] = useState(currentMonth);
  const [period, setPeriod] = useState<Period>("month");
  const today = todayKey();
  const range = periodRange(period, month, today);
  const periodTx = tx.filter(
    (item) => item.date >= range.start && item.date <= range.end,
  );
  const summary = summarizePeriod(periodTx, settings);
  const { opening, closing } = periodBalance(tx, range);
  const insights = period === "month"
    ? buildInsights(tx.filter((item) => item.date <= today), month, settings, budgets)
    : [];
  const pastMonth = month < today.slice(0, 7);

  const alerts = (period === "month" ? Object.entries(budgets) : [])
    .map(([categoryId, limit]) => ({
      categoryId,
      limit,
      spent: categorySpend(periodTx, month, settings, categoryId),
    }))
    .filter((item) => item.spent / item.limit >= 0.8)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit);

  const recent = [...summary.counted]
    .sort((a, b) =>
      a.date === b.date
        ? b.createdAt - a.createdAt
        : b.date.localeCompare(a.date),
    )
    .slice(0, 5);

  return (
    <div className="screen">
      <h1 className="sr-only">Ringkasan</h1>
      <PeriodFilter
        value={period}
        onChange={(next) => {
          setPeriod(next);
          if (next === "month") setMonth(currentMonth());
        }}
      />
      {period === "month" && (
        <div className="month-nav">
          <Button
            className="tap"
            icon={<ChevronLeft />}
            aria-label="Bulan sebelumnya"
            onClick={() => setMonth(shiftMonth(month, -1))}
          />
          <span className="month-label">{monthLabel(month)}</span>
          <Button
            className="tap"
            icon={<ChevronRight />}
            aria-label="Bulan berikutnya"
            disabled={!pastMonth}
            onClick={() => setMonth(shiftMonth(month, 1))}
          />
        </div>
      )}

      <section className="hero">
        <p className="label">
          {period === "month" && pastMonth ? "Saldo akhir bulan" : "Saldo tercatat"}
        </p>
        <p className="display">{idr(closing)}</p>
        <div className="hero-grid">
          <div>
            <p className="label">Saldo awal</p>
            <p className={"value wrap-anywhere text-sm " + (opening < 0 ? "out" : "")}>
              {idr(opening)}
            </p>
          </div>
          <div>
            <p className="label">Masuk</p>
            <p className="value in wrap-anywhere text-sm">{idr(summary.income)}</p>
          </div>
          <div>
            <p className="label">Keluar</p>
            <p className="value out wrap-anywhere text-sm">{idr(summary.spent)}</p>
          </div>
        </div>
        {period === "month" && summary.spent > 0 && (
          <p className="footnote">
            Rata-rata keluar {idrShort(summary.spent / daysElapsed(month))} per hari.
          </p>
        )}
        {summary.transfers > 0 && (
          <p className="footnote">Transfer antar-akun dikecualikan dari saldo.</p>
        )}
      </section>

      {insights.length > 0 && (
        <Card>
          <SectionTitle>Perhatian</SectionTitle>
          <ul className="insight-list">
            {insights.map((insight) => (
              <li key={insight.title} className={"insight " + insight.tone}>
                <span className="insight-dot" aria-hidden="true" />
                <div>
                  <p className="insight-title">{insight.title}</p>
                  <p className="footnote">{insight.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {alerts.length > 0 && (
        <Card>
          <SectionTitle>Anggaran</SectionTitle>
          {alerts.map((item) => {
            const category = categoryOf(item.categoryId);
            const ratio = item.spent / item.limit;
            return (
              <div className="alert-row" key={item.categoryId}>
                <div className="row-between">
                  <span className="cat-name">{category.label}</span>
                  <span
                    className={"value " + (ratio > 1 ? "out" : "warn-text")}
                  >
                    {idrShort(item.spent)} / {idrShort(item.limit)}
                  </span>
                </div>
                <Bar value={ratio * 100} tone={ratio > 1 ? "over" : "warn"} />
              </div>
            );
          })}
        </Card>
      )}

      {!summary.hasData && (
        <Empty
          title="Belum ada transaksi pada periode ini"
          hint="Tempel notifikasi transaksi dari email, atau catat tunai lewat tombol +."
        >
          <Button variant="filled" onClick={onGoImport}>
            Impor dari notifikasi
          </Button>
        </Empty>
      )}

      {summary.byCategory.length > 0 && (
        <Card>
          <SectionTitle>Ke mana uang pergi</SectionTitle>
          <ul className="cat-list">
            {summary.byCategory.map((category) => (
              <li key={category.id}>
                <div className="row-between">
                  <span className="cat-name">{category.label}</span>
                  <span className="cat-amount">{idr(category.total)}</span>
                </div>
                <div className="bar-row">
                  <Bar value={category.share * 100} tone="neutral" />
                  <span className="bar-share">
                    {Math.round(category.share * 100)}%
                  </span>
                </div>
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
              const category = categoryOf(item.category);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="tx-row"
                    onClick={() => onOpenTx(item.id)}
                  >
                    <CategoryMark label={category.label} />
                    <span className="tx-main">
                      <span className="tx-merchant">{item.merchant}</span>
                      <span className="tx-meta">
                        {dayLabel(item.date)} · {category.label}
                        {item.internal ? " · transfer" : ""}
                      </span>
                    </span>
                    <span
                      className={
                        "tx-amount " + (item.direction === "in" ? "in" : "out")
                      }
                    >
                      {item.direction === "in" ? "+" : "−"}
                      {idrShort(item.amount)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
