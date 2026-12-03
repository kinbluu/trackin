import type { Tx } from "./types.ts";

const TRANSFER_HINT =
  /\b(transfer|top ?up|isi saldo|tarik tunai|tarik dana|penarikan|withdraw|pembayaran kartu kredit|pindah dana|kirim uang|kirim dana)\b/;

type Options = {
  windowDays?: number;
};

export function pairTransfers(
  tx: Tx[],
  ownAccounts: string[],
  options: Options = {},
): Tx[] {
  const windowDays = options.windowDays ?? 1;
  const own = ownAccounts
    .map((keyword) => keyword.trim().toLowerCase())
    .filter(Boolean);

  const outgoing = tx.filter(
    (item) => item.direction === "out" && item.transferOverride === undefined,
  );
  const incoming = new Map<number, Tx[]>();
  for (const item of tx) {
    if (item.direction !== "in" || item.transferOverride !== undefined) continue;
    const group = incoming.get(item.amount);
    if (group) group.push(item);
    else incoming.set(item.amount, [item]);
  }
  const matches = new Map<string, Tx | null>();

  for (const out of outgoing) {
    for (const item of incoming.get(out.amount) ?? []) {
      if (Math.abs(dayGap(out.date, item.date)) > windowDays) continue;
      if (!canPair(out, item, own)) continue;
      matches.set(out.id, matches.has(out.id) ? null : item);
      matches.set(item.id, matches.has(item.id) ? null : out);
    }
  }

  const updatedAt = Date.now();
  return tx.map((item) => {
    const partner = matches.get(item.id);
    const pairId = partner && matches.get(partner.id)?.id === item.id
      ? "pair-" + (item.direction === "out" ? item.id : partner.id)
      : undefined;
    const wasStandalone = item.internal && !item.pairId && !matches.has(item.id);
    const internal = item.transferOverride ?? (Boolean(pairId) || wasStandalone);
    if (item.internal === internal && item.pairId === pairId) return item;
    return { ...item, internal, pairId, updatedAt };
  });
}

function canPair(out: Tx, incoming: Tx, own: string[]): boolean {
  const outText = textOf(out);
  const inText = textOf(incoming);

  if (out.pairId && out.pairId === incoming.pairId) return true;

  const hasTransferHint = TRANSFER_HINT.test(outText) || TRANSFER_HINT.test(inText);
  if (!hasTransferHint) return false;

  return out.source !== incoming.source ||
    matchesOwn(outText, own) || matchesOwn(inText, own);
}

function matchesOwn(text: string, own: string[]): boolean {
  return own.some((keyword) => text.includes(keyword));
}

function textOf(item: Tx): string {
  return ((item.merchant ?? "") + " " + (item.raw ?? "")).toLowerCase();
}

function dayGap(left: string, right: string): number {
  const a = Date.parse(left + "T00:00:00");
  const b = Date.parse(right + "T00:00:00");
  if (Number.isNaN(a) || Number.isNaN(b)) return 99;
  return Math.round((a - b) / 86_400_000);
}
