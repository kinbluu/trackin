import type { Tx } from "./types.ts";

const TRANSFER_HINT =
  /(transfer|top ?up|isi saldo|tarik tunai|penarikan|pindah dana|kirim uang|kirim dana)/;
const CASH_HINT = /(tarik tunai|penarikan|withdraw|atm)/;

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

  const marked = new Map<string, { internal: boolean; pairId?: string }>();

  const owned =
    own.length === 0
      ? []
      : tx.filter((item) => matchesOwn(textOf(item), own));
  for (const item of owned) {
    marked.set(item.id, { internal: true, pairId: item.pairId });
  }

  const outgoing = tx.filter(
    (item) => item.direction === "out" && !item.pairId,
  );
  const incoming = tx.filter((item) => item.direction === "in" && !item.pairId);
  const used = new Set<string>();

  for (const out of outgoing) {
    const partner = incoming.find((item) => {
      if (used.has(item.id)) return false;
      if (item.amount !== out.amount) return false;
      if (Math.abs(dayGap(out.date, item.date)) > windowDays) return false;
      return canPair(out, item, own);
    });
    if (!partner) continue;

    used.add(partner.id);
    const pairId = "pair-" + out.id;
    marked.set(out.id, { internal: true, pairId });
    marked.set(partner.id, { internal: true, pairId });
  }

  if (marked.size === 0) return tx;

  return tx.map((item) => {
    const change = marked.get(item.id);
    if (!change) return item;
    if (item.internal && item.pairId === change.pairId) return item;
    return { ...item, internal: change.internal, pairId: change.pairId };
  });
}

function canPair(out: Tx, incoming: Tx, own: string[]): boolean {
  const outText = textOf(out);
  const inText = textOf(incoming);

  if (own.length > 0 && (matchesOwn(outText, own) || matchesOwn(inText, own)))
    return true;

  if (TRANSFER_HINT.test(outText) || TRANSFER_HINT.test(inText)) {
    return out.source !== incoming.source;
  }

  if (CASH_HINT.test(outText)) return false;
  return false;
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
