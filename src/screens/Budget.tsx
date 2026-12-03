import { useRef } from "react";
import { CATEGORIES } from "../lib/categories.ts";
import { currentMonth, monthLabel } from "../lib/month.ts";
import { idr, idrShort } from "../lib/money.ts";
import { notifyLocalSave } from "../lib/notifications.ts";
import { actions, useStore } from "../lib/store.ts";
import { categorySpend, summarize } from "../lib/summary.ts";
import { Bar } from "../components/Bar.tsx";
import { Card } from "../components/Card.tsx";
import { Input } from "../components/Input.tsx";
import { Tone } from "../components/Tone.tsx";

export default function Budget() {
  const { tx, budgets, settings } = useStore();
  const budgetSave = useRef<boolean | null>(null);
  const month = currentMonth();
  const summary = summarize(tx, month, settings);

  const totalLimit = Object.values(budgets).reduce(
    (sum, value) => sum + value,
    0,
  );

  return (
    <div className="screen">
      <h1 className="screen-title">Anggaran</h1>
      <p className="footnote">
        {monthLabel(month)} · terpakai {idr(summary.spent)}
        {totalLimit > 0
          ? " dari " + idr(totalLimit) + " yang kamu rencanakan"
          : ", belum ada batas yang diisi"}
      </p>

      <Card>
        <ul className="budget-list">
          {CATEGORIES.filter((category) => category.id !== "lain").map(
            (category) => {
              const limit = budgets[category.id] ?? 0;
              const spent = categorySpend(tx, month, settings, category.id);
              const ratio = limit > 0 ? (spent / limit) * 100 : 0;
              const showUsage = limit > 0 || spent > 0;
              return (
                <li key={category.id}>
                  <div className="row-between">
                    <label
                      className="cat-name"
                      htmlFor={"budget-" + category.id}
                    >
                      {category.label}
                    </label>
                    {limit > 0 && <Tone value={spent} limit={limit} />}
                  </div>
                  <div className="budget-field">
                    <Input
                      id={"budget-" + category.id}
                      aria-describedby={
                        showUsage ? "budget-usage-" + category.id : undefined
                      }
                      inputMode="numeric"
                      prefix="Rp"
                      placeholder="0"
                      value={limit > 0 ? limit.toLocaleString("id-ID") : ""}
                      onValueChange={(value) => {
                        const next = Number(value.replace(/\D/g, "")) || 0;
                          if (next !== limit) budgetSave.current = actions.setBudget(category.id, next);
                        }}
                        onBlur={() => {
                          if (budgetSave.current === null) return;
                        notifyLocalSave(budgetSave.current, limit ? "Anggaran disimpan" : "Batas anggaran dihapus");
                        budgetSave.current = null;
                      }}
                      size="lg"
                    />
                  </div>
                  {showUsage && (
                    <div
                      className="row-between footnote"
                      id={"budget-usage-" + category.id}
                    >
                      <span>terpakai {idr(spent)}</span>
                      {limit > 0 && <span>{Math.round(ratio)}%</span>}
                    </div>
                  )}
                  {limit > 0 && (
                    <Bar
                      value={ratio}
                      tone={ratio > 100 ? "over" : ratio >= 80 ? "warn" : "ok"}
                    />
                  )}
                  {limit > 0 && ratio > 100 && (
                    <p className="footnote over-text">
                      Lewat {idrShort(spent - limit)} dari batas bulan ini.
                    </p>
                  )}
                </li>
              );
            },
          )}
        </ul>
      </Card>
    </div>
  );
}
