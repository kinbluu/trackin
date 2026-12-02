const UNITS: Record<string, number> = {
  rb: 1_000,
  ribu: 1_000,
  k: 1_000,
  jt: 1_000_000,
  juta: 1_000_000,
  m: 1_000_000_000,
};

export function parseAmount(text: string): number | null {
  const withCurrency = [
    ...text.matchAll(
      /(?:rp|idr)\.?\s*([\d.,]+)\s*(rb|ribu|k|jt|juta|m)?(?![a-z])/gi,
    ),
  ];
  const matches =
    withCurrency.length > 0
      ? withCurrency
      : [...text.matchAll(/(?<![\w.])(\d[\d.,]*)\s*(rb|ribu|k|jt|juta)\b/gi)];

  for (const match of matches) {
    const value = toNumber(match[1], match[2]);
    if (value !== null && value >= 1) return value;
  }
  return null;
}

function toNumber(digits: string, unit?: string): number | null {
  const raw = digits.replace(/\s/g, "").replace(/[.,]+$/, "");
  if (!/\d/.test(raw)) return null;

  const hasDot = raw.includes(".");
  const hasComma = raw.includes(",");
  let normalized = raw;

  if (hasDot && hasComma) {
    const decimal = raw.lastIndexOf(".") > raw.lastIndexOf(",") ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    normalized = raw.split(thousands).join("").replace(decimal, ".");
  } else if (hasDot || hasComma) {
    const separator = hasComma ? "," : ".";
    const parts = raw.split(separator);
    const tail = parts[parts.length - 1];
    normalized =
      tail.length === 3 && parts.length > 1 ? parts.join("") : parts.join(".");
  }

  const base = Number.parseFloat(normalized);
  if (!Number.isFinite(base)) return null;
  const factor = unit ? (UNITS[unit.toLowerCase()] ?? 1) : 1;
  return Math.round(base * factor);
}

const formatter = new Intl.NumberFormat("id-ID");

export function idr(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  return sign + "Rp" + formatter.format(Math.abs(rounded));
}

export function idrShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000)
    return sign + "Rp" + short(abs / 1_000_000_000) + " M";
  if (abs >= 1_000_000) return sign + "Rp" + short(abs / 1_000_000) + " jt";
  if (abs >= 10_000) return sign + "Rp" + short(abs / 1_000) + " rb";
  return idr(amount);
}

function short(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return String(rounded).replace(".", ",");
}
