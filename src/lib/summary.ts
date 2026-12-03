import type { Settings, Tx } from "./types.ts";
import { CATEGORIES, categoryOf } from "./categories.ts";
import { daysElapsed, type PeriodRange } from "./month.ts";

export type CategoryTotal = {
  id: string;
  label: string;
  total: number;
  share: number;
};

type PeriodSummary = {
  spent: number;
  income: number;
  net: number;
  transfers: number;
  byCategory: CategoryTotal[];
  counted: Tx[];
  hasData: boolean;
};

export function summarize(tx: Tx[], month: string, settings: Settings) {
  const summary = summarizePeriod(tx.filter((item) => item.date.startsWith(month)), settings);
  return { ...summary, month, dailyAverage: summary.spent / Math.max(1, daysElapsed(month)) };
}

export function summarizePeriod(transactions: Tx[], settings: Settings): PeriodSummary {
  const visible = settings.countInternal
    ? transactions
    : transactions.filter((item) => !item.internal);

  const spent = visible.reduce(
    (sum, item) => (item.direction === "out" ? sum + item.amount : sum),
    0,
  );
  const income = visible.reduce(
    (sum, item) => (item.direction === "in" ? sum + item.amount : sum),
    0,
  );
  const transfers = transactions.reduce(
    (sum, item) => (item.internal ? sum + item.amount : sum),
    0,
  );

  const totals = new Map<string, number>();
  for (const item of visible) {
    if (item.direction !== "out") continue;
    totals.set(item.category, (totals.get(item.category) ?? 0) + item.amount);
  }

  const byCategory: CategoryTotal[] = CATEGORIES.map((category) => {
    const total = totals.get(category.id) ?? 0;
    return {
      id: category.id,
      label: category.label,
      total,
      share: spent > 0 ? total / spent : 0,
    };
  })
    .filter((category) => category.total > 0)
    .sort((a, b) => b.total - a.total);

  return {
    spent,
    income,
    net: income - spent,
    transfers,
    byCategory,
    counted: visible,
    hasData: transactions.length > 0,
  };
}

export function periodBalance(tx: Tx[], { start, end }: PeriodRange) {
  let opening = 0;
  let closing = 0;
  for (const item of tx) {
    if (item.internal || item.date > end) continue;
    const signedAmount = item.direction === "in" ? item.amount : -item.amount;
    if (item.date < start) opening += signedAmount;
    closing += signedAmount;
  }
  return { opening, closing };
}

export function categorySpend(
  tx: Tx[],
  month: string,
  settings: Settings,
  categoryId: string,
): number {
  return tx.reduce((sum, item) => {
    if (!item.date.startsWith(month)) return sum;
    if (item.direction !== "out") return sum;
    if (item.internal && !settings.countInternal) return sum;
    if (item.category !== categoryId) return sum;
    return sum + item.amount;
  }, 0);
}

export function categoryLabel(id: string): string {
  return categoryOf(id).label;
}
