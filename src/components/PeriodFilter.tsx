import type { CSSProperties } from "react";
import { SegmentedControl } from "glisse";
import type { Period } from "../lib/month.ts";

const PERIODS = [
  { value: "all", label: "Semua waktu" },
  { value: "month", label: "Bulan ini" },
  { value: "week", label: "Minggu ini" },
];

const FIT_ROW = {
  "--lg-tab-width": "min(112px, calc((100vw - 48px) / 3))",
} as CSSProperties;

export function PeriodFilter({ value, onChange }: {
  value: Period;
  onChange: (period: Period) => void;
}) {
  return (
    <SegmentedControl
      aria-label="Periode transaksi"
      items={PERIODS}
      value={value}
      onValueChange={(next) => {
        if (next === "all" || next === "month" || next === "week") onChange(next);
      }}
      size="lg"
      style={FIT_ROW}
    />
  );
}
