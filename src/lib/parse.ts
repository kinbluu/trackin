import type { Direction, Tx } from "./types.ts";
import { categorize } from "./categories.ts";
import { parseAmount } from "./money.ts";
import { todayKey } from "./month.ts";
import { detectSource } from "./sources.ts";
import type { Notification } from "./gmail.ts";

export type Candidate = Omit<Tx, "id" | "createdAt" | "updatedAt"> & {
  key: string;
  gmailId?: string;
};

export type ParseResult = {
  items: Candidate[];
  skipped: string[];
};

const INTERNAL =
  /(top ?up|isi saldo|tarik tunai|penarikan|withdraw|pembayaran kartu kredit|pindah dana|transfer ke rekening sendiri|tarik ke rekening|tarik dana)/i;
const INCOMING =
  /(diterima|menerima|\bmasuk\b|\bkredit\b|gaji|refund|pengembalian dana|cashback|transfer dari)/i;
const OUTGOING =
  /(pembayaran|pembelian|\bdebit\b|keluar|dipotong|dibayarkan|\btarik\b|\bbayar\b|berhasil)/i;

const MONTHS: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  peb: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agus: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

export type ParseOptions = {
  livinOnly?: boolean;
  today?: string;
  customSources?: Record<string, string>;
};

export function parseEmails(
  input: string,
  options: ParseOptions = {},
): ParseResult {
  const today = options.today ?? todayKey();
  const items: Candidate[] = [];
  const skipped: string[] = [];

  for (const block of splitBlocks(input)) {
    const amount = parseAmount(block);
    if (amount === null) {
      skipped.push(trimBlock(block));
      continue;
    }
    const direction = directionOf(block);
    const merchant = INTERNAL.test(block)
      ? (internalLabel(block) ?? merchantOf(block))
      : merchantOf(block);
    const date = dateOf(block, today);
    items.push({
      date,
      amount,
      direction,
      merchant,
      category: categorize(block),
      internal: false,
      source: detectSource(block, options.customSources ?? {}),
      raw: trimBlock(block),
      key: dedupeKey(date, amount, direction, merchant),
    });
  }

  return { items, skipped };
}

export function parseNotifications(
  notifications: Notification[],
  options: ParseOptions = {},
): ParseResult {
  const result: ParseResult = { items: [], skipped: [] };
  const today = options.today ?? todayKey();

  for (const notification of notifications) {
    const { text, html, from } = notification;
    const sender = (/<([^<>]+)>/.exec(from)?.[1] ?? from).trim();
    const mandiriSender = /^[^\s@]+@(?:[a-z0-9-]+\.)*bankmandiri\.co\.id$/i.test(sender);
    if (isLivinQr(text)) {
      const merchant = /^penerima\b[ \t]*:?[ \t]*\n?[ \t]*([^\n]+)$/im.exec(text)?.[1].trim();
      const amountText = /^nominal transaksi[ \t]*:?[ \t]*\n?[ \t]*(rp\.?[ \t]*[\d.,]+)$/im.exec(text)?.[1];
      const dateText = /^tanggal[ \t]*:?[ \t]*\n?[ \t]*(\d[^\n]*)$/im.exec(text)?.[1];
      const amount = amountText ? parseAmount(amountText) : null;
      const date = dateText ? scanDate(dateText, today) : null;
      if (!merchant || amount === null || !date) {
        result.skipped.push(trimBlock(text));
        continue;
      }
      result.items.push({
        date,
        time: livinTimeOf(text),
        amount,
        direction: "out",
        merchant,
        category: categorize(merchant),
        internal: false,
        source: "mandiri",
        raw: trimBlock(text),
        gmailId: notification.id,
        key: dedupeKey(date, amount, "out", merchant),
      });
      continue;
    }

    if (options.livinOnly) continue;
    const parsed = parseEmails(html ? text.replace(/\s+/g, " ") : text, options);
    for (const item of parsed.items) {
      result.items.push(mandiriSender ? { ...item, source: "mandiri" } : item);
    }
    result.skipped.push(...parsed.skipped);
  }
  return result;
}

function isLivinQr(text: string): boolean {
  return /pembayaran berhasil/i.test(text) && /detail transaksi anda dengan qr\b/i.test(text);
}

export function livinTimeOf(text: string): string | undefined {
  if (!isLivinQr(text)) return undefined;
  const match = /\bjam[ \t]*:?[ \t]*\n?[ \t]*([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?:[ \t]+(WITA|WIT|WIB)\b)?(?![\d:])/i.exec(text);
  if (!match) return undefined;
  const [, hour, minute, second, zone] = match;
  const clock = second ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
  return zone ? `${clock} ${zone.toUpperCase()}` : clock;
}

export function dedupeKey(
  date: string,
  amount: number,
  direction: Direction,
  merchant: string,
): string {
  return [date, amount, direction, merchant.toLowerCase()].join("|");
}

export function splitBlocks(text: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];

  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) {
      if (current.length > 0) {
        blocks.push(current.join("\n"));
        current = [];
      }
      continue;
    }
    const startsNew =
      parseAmount(line) !== null &&
      current.length > 0 &&
      parseAmount(current.join("\n")) !== null;
    if (startsNew) {
      blocks.push(current.join("\n"));
      current = [line];
      continue;
    }
    current.push(line);
  }

  if (current.length > 0) blocks.push(current.join("\n"));
  return blocks.filter((block) => parseAmount(block) !== null);
}

function internalLabel(block: string): string | null {
  if (/tarik tunai|penarikan|withdraw/i.test(block)) return "Tarik tunai";
  if (/top ?up|isi saldo/i.test(block)) return "Top up saldo";
  if (/pembayaran kartu kredit/i.test(block)) return "Bayar kartu kredit";
  if (/pindah dana|transfer ke rekening sendiri/i.test(block))
    return "Pindah dana";
  return null;
}

function directionOf(block: string): Direction {
  if (INCOMING.test(block)) return "in";
  if (OUTGOING.test(block)) return "out";
  return "out";
}

const MERCHANT_STOP =
  /(\s+(pada|tgl|tanggal|dengan|senilai|sebesar|berhasil|anda|kamu|rekening)|[,.;:!?]|\n)/i;

const AMOUNT_TAIL = /\s*(?:rp|idr)?\.?\s*[\d.,]+\s*(?:rb|ribu|k|jt|juta)?\s*$/i;

const STOPWORDS = new Set([
  "rekening",
  "akun",
  "transaksi",
  "pembayaran",
  "pembelian",
  "transfer",
  "tanggal",
  "tgl",
  "bca",
  "gopay",
  "ovo",
  "dana",
  "shopeepay",
  "jago",
  "seabank",
  "blu",
  "jenius",
  "mandiri",
  "bri",
  "bni",
  "permata",
  "cimb",
  "linkaja",
  "astrapay",
  "qris",
  "kamu",
  "anda",
  "saldo",
  "kredit",
  "debit",
  "masuk",
  "keluar",
  "berhasil",
  "gagal",
  "senilai",
  "sebesar",
  "dari",
  "untuk",
  "dengan",
  "top",
  "up",
  "isi",
  "nominal",
  "jumlah",
]);

const MERCHANT_PATTERNS = [
  /\b(?:di|ke|kepada|merchant|toko|at)\s+([A-Za-z][A-Za-z0-9&.'’ -]{1,48})/i,
  /\b(?:pembayaran|pembelian|transaksi|bayar)\s+(?:di\s+|ke\s+|kepada\s+)?([A-Za-z][A-Za-z0-9&.'’ -]{1,48})/i,
];

function merchantOf(block: string): string {
  for (const pattern of MERCHANT_PATTERNS) {
    const match = pattern.exec(block);
    if (!match) continue;
    const cleaned = cleanMerchant(match[1]);
    if (cleaned) return cleaned;
  }

  const caps = block.match(
    /\b[A-Z][A-Z0-9&'.-]{2,}(?:\s+[A-Z0-9][A-Z0-9&'.-]+)*/g,
  );
  if (caps) {
    const best = caps
      .map((value) => value.trim())
      .filter(
        (value) => value.length >= 3 && !STOPWORDS.has(value.toLowerCase()),
      )
      .sort((a, b) => b.length - a.length)[0];
    if (best) return best;
  }

  return "Tanpa nama";
}

function cleanMerchant(value: string): string {
  const cut = value
    .split(MERCHANT_STOP)[0]
    .replace(AMOUNT_TAIL, "")
    .trim()
    .replace(/\s+/g, " ");
  if (cut.length < 2) return "";
  if (STOPWORDS.has(cut.toLowerCase())) return "";
  return cut;
}

function dateOf(block: string, fallback: string): string {
  const hinted = /(?:tgl|tanggal|pada|date)\s*[:.-]?\s*([^\n]{0,32})/i.exec(
    block,
  );
  if (hinted) {
    const found = scanDate(hinted[1], fallback);
    if (found) return found;
  }
  return scanDate(block, fallback) ?? fallback;
}

function scanDate(text: string, fallback: string): string | null {
  for (const match of text.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)) {
    const built = isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
    if (built) return built;
  }

  for (const match of text.matchAll(
    /(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?/g,
  )) {
    const year = match[3]
      ? normalizeYear(Number(match[3]))
      : Number(fallback.slice(0, 4));
    const built = isoDate(year, Number(match[2]), Number(match[1]));
    if (built) return built;
  }

  for (const match of text.matchAll(
    /(\d{1,2})\s+([A-Za-z]{3,9})\s*(\d{4})?/g,
  )) {
    const month = MONTHS[match[2].toLowerCase()];
    if (!month) continue;
    const year = match[3] ? Number(match[3]) : Number(fallback.slice(0, 4));
    const built = isoDate(year, month, Number(match[1]));
    if (built) return built;
  }

  return null;
}

function normalizeYear(year: number): number {
  if (year >= 1000) return year;
  return 2000 + year;
}

function isoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const pad = (value: number) => String(value).padStart(2, "0");
  return year + "-" + pad(month) + "-" + pad(day);
}

function trimBlock(block: string): string {
  return block.replace(/\s+/g, " ").trim().slice(0, 400);
}
