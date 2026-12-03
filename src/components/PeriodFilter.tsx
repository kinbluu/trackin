import { FillSegmented } from "./FillSegmented.tsx";
import type { Period } from "../lib/month.ts";

const PERIODS = [
  { value: "all", label: "Semua waktu" },
  { value: "month", label: "Bulan ini" },
  { value: "week", label: "Minggu ini" },
];

export function PeriodFilter({ value, onChange }: {
  value: Period;
  onChange: (period: Period) => void;
}) {
  return (
    <FillSegmented
      aria-label="Periode transaksi"
      items={PERIODS}
      value={value}
      onValueChange={(next) => {
        if (next === "all" || next === "month" || next === "week") onChange(next);
      }}
      size="lg"
    />
  );
}
