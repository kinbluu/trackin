import { gooeyToast } from "goey-toast";
import { X } from "lucide-react";
import { useState } from "react";
import { Button, SegmentedControl, Sheet } from "glisse";
import { CATEGORY_ITEMS } from "../lib/categories.ts";
import { idr } from "../lib/money.ts";
import { todayKey } from "../lib/month.ts";
import { notifyLocalSave } from "../lib/notifications.ts";
import { actions } from "../lib/store.ts";
import type { Tx } from "../lib/types.ts";
import { Field, FieldLabel } from "../components/Field.tsx";
import { Input } from "../components/Input.tsx";
import { Select } from "../components/Select.tsx";

const DIRECTIONS = [
  { value: "out", label: "Keluar" },
  { value: "in", label: "Masuk" },
];

export default function QuickAdd({ onClose, transaction }: {
  onClose: () => void;
  transaction?: Tx;
}) {
  const [raw, setRaw] = useState(() => transaction ? String(transaction.amount) : "");
  const [direction, setDirection] = useState(transaction?.direction ?? "out");
  const [category, setCategory] = useState(transaction?.category ?? "makan");
  const [merchant, setMerchant] = useState(transaction?.merchant ?? "");
  const [date, setDate] = useState(() => transaction?.date ?? todayKey());

  const amount = Number(raw.replace(/\D/g, ""));
  const canSave = amount > 0 && date !== "";

  function save() {
    if (!canSave) return;
    const details = {
      date,
      amount,
      direction,
      merchant: merchant.trim() || (direction === "in" ? "Uang masuk" : "Tunai"),
      category,
    };
    const persisted = transaction
      ? actions.updateQuickAdd(transaction.id, details)
      : actions.add([{ ...details, internal: false, source: "manual" }]).persisted;
    onClose();
    if (persisted === null) gooeyToast.error("Transaksi sudah tidak tersedia");
    else notifyLocalSave(persisted, transaction ? "Transaksi diperbarui" : "Transaksi ditambahkan");
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={transaction ? "Edit transaksi" : "Catat cepat"}
      closeButton={false}
      action={
        <Button
          className="tap"
          aria-label="Tutup"
          icon={<X />}
          onClick={onClose}
        />
      }
    >
      <form
        className="sheet-body"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field>
          <FieldLabel>Nominal</FieldLabel>
          <Input
            inputMode="numeric"
            required
            pattern="[0-9.,]+"
            value={raw}
            onValueChange={setRaw}
            placeholder="0"
            size="lg"
            autoFocus={!transaction}
          />
        </Field>
        <p className="display small">{amount > 0 ? idr(amount) : "Rp0"}</p>

        <p className="label" id="quick-direction">
          Arah
        </p>
        <SegmentedControl
          aria-labelledby="quick-direction"
          items={DIRECTIONS}
          value={direction}
          onValueChange={(value) => setDirection(value as "out" | "in")}
          size="lg"
        />

        <p className="label" id="quick-category">
          Kategori
        </p>
        <Select
          aria-labelledby="quick-category"
          items={CATEGORY_ITEMS}
          value={category}
          onValueChange={setCategory}
          size="lg"
        />

        <Field>
          <FieldLabel>Tanggal</FieldLabel>
          <Input type="date" required value={date} onValueChange={setDate} />
        </Field>

        <Field>
          <FieldLabel>Catatan (opsional)</FieldLabel>
          <Input
            value={merchant}
            onValueChange={setMerchant}
            placeholder="misal: parkir, jajan pasar"
          />
        </Field>

        <Button variant="filled" type="submit">
          {transaction ? "Simpan perubahan" : "Simpan"}
        </Button>
      </form>
    </Sheet>
  );
}
