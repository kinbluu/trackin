import type { Budgets, Settings, Tx } from "./types.ts";
import { CATEGORIES } from "./categories.ts";
import { daysElapsed, daysInMonth, shiftMonth } from "./month.ts";
import { idr, idrShort } from "./money.ts";
import { categorySpend, summarize } from "./summary.ts";

export type Insight = {
  tone: "warn" | "info" | "ok";
  title: string;
  detail: string;
};

const PRIMARY = new Set(["makan", "transport", "tagihan", "kesehatan"]);

export function buildInsights(
  tx: Tx[],
  month: string,
  settings: Settings,
  budgets: Budgets,
): Insight[] {
  const insights: Insight[] = [];
  const current = summarize(tx, month, settings);
  if (!current.hasData) return insights;

  const elapsed = daysElapsed(month);
  const total = daysInMonth(month);
  const previousKey = shiftMonth(month, -1);

  const previousSameSpan = tx
    .filter((item) => item.date.startsWith(previousKey))
    .filter((item) => Number(item.date.slice(8, 10)) <= elapsed)
    .filter((item) => item.direction === "out")
    .filter((item) => settings.countInternal || !item.internal)
    .reduce((sum, item) => sum + item.amount, 0);

  if (previousSameSpan > 0) {
    const ratio = current.spent / previousSameSpan;
    if (ratio >= 1.15) {
      insights.push({
        tone: "warn",
        title: "Lebih cepat dari bulan lalu",
        detail:
          idrShort(current.spent) +
          " dalam " +
          elapsed +
          " hari, " +
          Math.round((ratio - 1) * 100) +
          "% di atas periode yang sama bulan lalu (" +
          idrShort(previousSameSpan) +
          ").",
      });
    } else if (ratio <= 0.85) {
      insights.push({
        tone: "ok",
        title: "Lebih hemat dari bulan lalu",
        detail:
          Math.round((1 - ratio) * 100) +
          "% di bawah periode yang sama bulan lalu (" +
          idrShort(previousSameSpan) +
          ").",
      });
    }
  }

  if (elapsed >= 3) {
    const projected = (current.spent / elapsed) * total;
    insights.push({
      tone: "info",
      title: "Perkiraan akhir bulan",
      detail:
        "Kalau tempo ini bertahan: " +
        idrShort(projected) +
        " (" +
        idr(current.spent) +
        " sejauh ini).",
    });
  }

  const secondary = current.byCategory
    .filter((category) => !PRIMARY.has(category.id))
    .reduce((sum, category) => sum + category.total, 0);

  if (current.spent > 0 && secondary / current.spent >= 0.4) {
    insights.push({
      tone: "warn",
      title: "Separuh uang ke hal sekunder",
      detail:
        idrShort(secondary) +
        " (" +
        Math.round((secondary / current.spent) * 100) +
        "%) ke " +
        CATEGORIES.filter((category) => !PRIMARY.has(category.id))
          .map((category) => category.label)
          .join(", ") +
        ".",
    });
  }

  const biggest = current.counted
    .filter((item) => item.direction === "out")
    .sort((a, b) => b.amount - a.amount)[0];

  if (biggest) {
    insights.push({
      tone: "info",
      title: "Pengeluaran terbesar",
      detail:
        biggest.merchant +
        " " +
        idr(biggest.amount) +
        " pada " +
        biggest.date +
        ".",
    });
  }

  const pace = elapsed / total;
  for (const categoryId of Object.keys(budgets)) {
    const limit = budgets[categoryId];
    if (!limit || limit <= 0) continue;
    const spent = categorySpend(tx, month, settings, categoryId);
    if (spent / limit > pace + 0.2) {
      const label =
        CATEGORIES.find((category) => category.id === categoryId)?.label ??
        categoryId;
      insights.push({
        tone: "warn",
        title: "Anggaran " + label + " cepat habis",
        detail:
          idrShort(spent) +
          " dari " +
          idrShort(limit) +
          " terpakai padahal bulan baru jalan " +
          Math.round(pace * 100) +
          "%.",
      });
      break;
    }
  }

  const order = { warn: 0, info: 1, ok: 2 };
  return insights.sort((a, b) => order[a.tone] - order[b.tone]).slice(0, 4);
}
