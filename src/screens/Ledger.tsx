import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Checkbox, Sheet } from "glisse";
import { CATEGORY_ITEMS, categoryOf } from "../lib/categories.ts";
import { dayLabel, periodRange, type Period } from "../lib/month.ts";
import { idr } from "../lib/money.ts";
import { notifyLocalSave } from "../lib/notifications.ts";
import { actions, isQuickAddTransaction, useStore } from "../lib/store.ts";
import { CategoryMark } from "../components/CategoryMark.tsx";
import { Empty } from "../components/Empty.tsx";
import { FillSegmented } from "../components/FillSegmented.tsx";
import { PeriodFilter } from "../components/PeriodFilter.tsx";
import { Select } from "../components/Select.tsx";
import QuickAdd from "./QuickAdd.tsx";

type Filter = "all" | "out" | "in" | "internal";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "out", label: "Keluar" },
  { value: "in", label: "Masuk" },
  { value: "internal", label: "Transfer" },
];

const DIRECTIONS = [
  { value: "out", label: "Keluar" },
  { value: "in", label: "Masuk" },
];

export default function Ledger({
  focusId,
  onSelect,
  onGoImport,
}: {
  focusId: string | null;
  onSelect: (id: string | null) => void;
  onGoImport: () => void;
}) {
  const { tx } = useStore();
  const [filter, setFilter] = useState<Filter>("all");
  const [period, setPeriod] = useState<Period>("all");
  const { start, end } = periodRange(period);
  const [editingId, setEditingId] = useState<string | null>(null);

  const groups = useMemo(() => {
    const filtered = tx.filter((item) => {
      if (period !== "all" && (item.date < start || item.date > end)) return false;
      if (filter === "all") return true;
      if (filter === "internal") return item.internal;
      if (item.internal) return false;
      return item.direction === filter;
    });

    const sorted = [...filtered].sort((a, b) =>
      a.date === b.date
        ? b.createdAt - a.createdAt
        : b.date.localeCompare(a.date),
    );

    const map = new Map<string, typeof sorted>();
    for (const item of sorted) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return [...map.entries()];
  }, [tx, filter, period, start, end]);

  const active = focusId
    ? (tx.find((item) => item.id === focusId) ?? null)
    : null;

  return (
    <div className="screen">
      <h1 className="screen-title">Transaksi</h1>
      <search className="contents">
        <PeriodFilter value={period} onChange={setPeriod} />
        <FillSegmented
          aria-label="Filter transaksi"
          items={FILTERS}
          value={filter}
          onValueChange={(value) => setFilter(value as Filter)}
          size="lg"
        />
      </search>

      {groups.length === 0 &&
        (period !== "all" || filter !== "all" ? (
          <Empty
            title="Tidak ada yang cocok"
            hint="Filter ini tidak menemukan transaksi."
          >
            <Button
              variant="filled"
              onClick={() => {
                setPeriod("all");
                setFilter("all");
              }}
            >
              Tampilkan semua
            </Button>
          </Empty>
        ) : (
          <Empty
            title="Belum ada transaksi"
            hint="Impor notifikasi dulu, atau catat tunai lewat tombol +."
          >
            <Button variant="filled" onClick={onGoImport}>
              Impor dari notifikasi
            </Button>
          </Empty>
        ))}

      {groups.map(([date, items]) => {
        const dayOut = items.reduce(
          (sum, item) =>
            item.direction === "out" && !item.internal
              ? sum + item.amount
              : sum,
          0,
        );
        return (
          <section className="day-group" key={date}>
            <div className="day-head">
              <span>{dayLabel(date)}</span>
              <span>{dayOut > 0 ? "−" + idr(dayOut) : ""}</span>
            </div>
            <ul className="tx-list">
              {items.map((item) => {
                const category = categoryOf(item.category);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="tx-row"
                      onClick={() => onSelect(item.id)}
                    >
                      <CategoryMark label={category.label} />
                      <span className="tx-main">
                        <span className="tx-merchant">{item.merchant}</span>
                        <span className="tx-meta">
                          {category.label} · {item.source}
                          {item.time && ` · ${item.time}`}
                          {item.internal ? " · transfer" : ""}
                        </span>
                      </span>
                      <span
                        className={
                          "tx-amount " +
                          (item.direction === "in" ? "in" : "out")
                        }
                      >
                        {item.direction === "in" ? "+" : "−"}
                        {idr(item.amount)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {active && active.id === editingId && isQuickAddTransaction(active) ? (
        <QuickAdd transaction={active} onClose={() => setEditingId(null)} />
      ) : active && (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open) onSelect(null);
          }}
          title="Detail transaksi"
          closeButton={false}
          action={
            <Button
              className="tap"
              aria-label="Tutup"
              icon={<X />}
              onClick={() => onSelect(null)}
            />
          }
        >
          <div className="sheet-body">
            <p className="display small">{idr(active.amount)}</p>
            <p className="footnote">
              {active.merchant} · {active.date}
              {active.time && ` · ${active.time}`} · {active.source}
            </p>

            <p className="label" id="edit-direction">
              Arah
            </p>
            <FillSegmented
              aria-labelledby="edit-direction"
              items={DIRECTIONS}
              value={active.direction}
              onValueChange={(value) =>
                notifyLocalSave(actions.update(active.id, { direction: value as "out" | "in" }), "Arah transaksi diperbarui")
              }
              size="lg"
            />

            <p className="label" id="edit-category">
              Kategori
            </p>
            <Select
              aria-labelledby="edit-category"
              items={CATEGORY_ITEMS}
              value={active.category}
              onValueChange={(value) =>
                notifyLocalSave(actions.update(active.id, { category: value }), "Kategori transaksi diperbarui")
              }
              size="lg"
            />

            <label className="switch-row">
              <Checkbox
                checked={active.internal}
                onCheckedChange={(checked) =>
                  notifyLocalSave(actions.update(active.id, { transferOverride: checked }), "Status transfer diperbarui")
                }
                role="switch"
              />
              <span>
                Transfer antar-akun sendiri (tidak dihitung pengeluaran)
              </span>
            </label>

            {active.raw && <p className="raw">{active.raw}</p>}

            {isQuickAddTransaction(active) && (
              <Button variant="filled" onClick={() => setEditingId(active.id)}>
                Edit transaksi
              </Button>
            )}
            <Button
              destructive
              onClick={() => {
                const persisted = actions.remove(active.id);
                onSelect(null);
                if (persisted !== null) notifyLocalSave(persisted, "Transaksi dihapus");
              }}
            >
              Hapus transaksi
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
