import { useSyncExternalStore } from "react";
import type { Budgets, Settings, State, Tx } from "./types.ts";
import { pairTransfers } from "./transfer.ts";
import { dedupeKey, livinTimeOf, type Candidate } from "./parse.ts";

const KEY = "trackin.v1";
const SETTINGS_KEY = "trackin.settings.v1";

const GMAIL_SUBJECT = "subject:(transaksi OR pembayaran OR debit OR kredit)";

const DEFAULT_SETTINGS: Settings = {
  countInternal: false,
  sourceKeywords: {},
  ownAccounts: [],
  gmailQuery: GMAIL_SUBJECT + " newer_than:1y",
};

const EMPTY: State = { tx: [], budgets: {}, settings: DEFAULT_SETTINGS };

type SyncState = { account: string | null; deletedIds: string[] };
let syncState: SyncState = { account: null, deletedIds: [] };
const gmailSeen = new Set<string>();

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    const rawSettings = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw
      ? (JSON.parse(raw) as Partial<State & { sync: SyncState; gmailSeen: string[] }>)
      : {};
    syncState = {
      account: parsed.sync?.account ?? null,
      deletedIds: parsed.sync?.deletedIds ?? [],
    };
    for (const id of parsed.gmailSeen ?? []) gmailSeen.add(id);
    const parsedSettings = rawSettings
      ? (JSON.parse(rawSettings) as Partial<Settings>)
      : {};
    const settings = { ...DEFAULT_SETTINGS, ...parsed.settings, ...parsedSettings };
    if (
      settings.gmailQuery === GMAIL_SUBJECT + " newer_than:14d" ||
      settings.gmailQuery === GMAIL_SUBJECT + " newer_than:30d"
    ) {
      settings.gmailQuery = DEFAULT_SETTINGS.gmailQuery;
    }
    return {
      tx: Array.isArray(parsed.tx) ? parsed.tx.map(normalizeTx) : [],
      budgets: parsed.budgets ?? {},
      settings,
    };
  } catch {
    return EMPTY;
  }
}

function normalizeTx(item: Tx): Tx {
  const updatedAt = item.updatedAt ?? item.createdAt ?? Date.now();
  const time = item.time ?? (item.source === "mandiri" && item.raw
    ? livinTimeOf(item.raw)
    : undefined);
  return { ...item, time, updatedAt, createdAt: item.createdAt ?? updatedAt };
}

let state: State = load();
const listeners = new Set<() => void>();
const commitListeners = new Set<() => void>();

function persist() {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ tx: state.tx, budgets: state.budgets, sync: syncState, gmailSeen: [...gmailSeen] }),
    );
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  } catch {
    // storage penuh atau diblokir: data tetap hidup di memori sesi ini
  }
}

function commit(next: State) {
  state = next;
  persist();
  for (const listener of listeners) listener();
  for (const listener of commitListeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function onCommit(listener: () => void) {
  commitListeners.add(listener);
  return () => {
    commitListeners.delete(listener);
  };
}

export function gmailImportState() {
  return { seen: gmailSeen as ReadonlySet<string>, query: state.settings.gmailQuery };
}

export function transactionSyncState() {
  return { ...syncState, tx: state.tx };
}

export function acknowledgeDeletes(ids: string[]) {
  const sent = new Set(ids);
  syncState = {
    ...syncState,
    deletedIds: syncState.deletedIds.filter((id) => !sent.has(id)),
  };
  persist();
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto)
    return crypto.randomUUID();
  return (
    "tx-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 8)
  );
}

export function isQuickAddTransaction(item: Tx): boolean {
  return item.source === "manual" && item.raw === undefined;
}

export const actions = {
  importGmail(items: Candidate[]) {
    const received = new Map<string, Candidate>();
    const existing = new Map<string, Tx[]>();
    const savedSources = new Set<string>();
    for (const item of state.tx) {
      if (item.source === "mandiri" && item.raw) savedSources.add(item.raw);
      const key = dedupeKey(item.date, item.amount, item.direction, item.merchant);
      const group = existing.get(key);
      if (group) group.push(item);
      else existing.set(key, [item]);
    }
    for (const item of items) {
      if (!item.gmailId || gmailSeen.has(item.gmailId)) continue;
      gmailSeen.add(item.gmailId);
      if (item.raw && savedSources.has(item.raw)) continue;
      if (existing.get(item.key)?.some((saved) => saved.source === item.source &&
        (!saved.time || !item.time || saved.time === item.time))) continue;
      received.set(item.gmailId, item);
    }
    if (received.size === 0) {
      persist();
      return 0;
    }
    return actions.add([...received.values()].map(({ gmailId: _gmailId, key: _key, ...item }) => item));
  },
  add(items: Omit<Tx, "id" | "createdAt" | "updatedAt">[], gmailIds: string[] = []): number {
    if (items.length === 0) return 0;
    for (const id of gmailIds) gmailSeen.add(id);
    const now = Date.now();
    const added = items.map((item) => ({
      ...item,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    }));
    const merged = pairTransfers(
      [...added, ...state.tx],
      state.settings.ownAccounts,
    );
    commit({ ...state, tx: merged });
    return added.length;
  },
  updateQuickAdd(id: string, patch: Pick<Tx, "date" | "amount" | "direction" | "merchant" | "category">) {
    const item = state.tx.find((transaction) => transaction.id === id);
    if (item && isQuickAddTransaction(item)) actions.update(id, patch);
  },
  update(id: string, patch: Partial<Tx>) {
    const tx = state.tx.map((item) =>
      item.id === id ? { ...item, ...patch, updatedAt: Date.now() } : item,
    );
    commit({ ...state, tx: pairTransfers(tx, state.settings.ownAccounts) });
  },
  remove(id: string) {
    if (!state.tx.some((item) => item.id === id)) return;
    syncState = { ...syncState, deletedIds: [...syncState.deletedIds, id] };
    const tx = state.tx.filter((item) => item.id !== id);
    commit({ ...state, tx: pairTransfers(tx, state.settings.ownAccounts) });
  },
  setBudget(category: string, limit: number) {
    const budgets: Budgets = { ...state.budgets };
    if (limit > 0) budgets[category] = limit;
    else delete budgets[category];
    commit({ ...state, budgets });
  },
  setSettings(patch: Partial<Settings>) {
    commit({ ...state, settings: { ...state.settings, ...patch } });
  },
  pairAll() {
    commit({
      ...state,
      tx: pairTransfers(state.tx, state.settings.ownAccounts),
    });
  },
  restore(account: string, remoteTx: Tx[]) {
    syncState = { ...syncState, account };
    const deleted = new Set(syncState.deletedIds);
    const byId = new Map(state.tx.map((item) => [item.id, item]));
    for (const item of remoteTx.map(normalizeTx)) {
      if (deleted.has(item.id)) continue;
      const local = byId.get(item.id);
      if (!local || item.updatedAt > local.updatedAt) {
        byId.set(item.id, { ...item, time: item.time ?? local?.time, raw: local?.raw });
      }
    }
    const tx = pairTransfers([...byId.values()], state.settings.ownAccounts);
    commit({ ...state, tx });
  },
  reset() {
    commit({ ...EMPTY, settings: state.settings });
  },
};

export function useStore(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}

export function exportJson(): string {
  return JSON.stringify(state, null, 2);
}
