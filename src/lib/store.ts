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

function persist(key = KEY) {
  try {
    const value = key === SETTINGS_KEY
      ? state.settings
      : { tx: state.tx, budgets: state.budgets, sync: syncState, gmailSeen: [...gmailSeen] };
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function commit(next: State, key = KEY) {
  state = next;
  const dataSaved = persist();
  const settingsSaved = persist(SETTINGS_KEY);
  for (const listener of listeners) listener();
  for (const listener of commitListeners) listener();
  return key === SETTINGS_KEY ? settingsSaved : dataSaved;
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
      return { count: 0, persisted: persist() };
    }
    return actions.add([...received.values()].map(({ gmailId: _gmailId, key: _key, ...item }) => item));
  },
  add(items: Omit<Tx, "id" | "createdAt" | "updatedAt">[], gmailIds: string[] = []): { count: number; persisted: boolean } {
    if (items.length === 0) return { count: 0, persisted: true };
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
    return { count: added.length, persisted: commit({ ...state, tx: merged }) };
  },
  updateQuickAdd(id: string, patch: Pick<Tx, "date" | "amount" | "direction" | "merchant" | "category">) {
    const item = state.tx.find((transaction) => transaction.id === id);
    if (item && isQuickAddTransaction(item)) return actions.update(id, patch);
    return null;
  },
  update(id: string, patch: Partial<Tx>) {
    const tx = state.tx.map((item) =>
      item.id === id ? { ...item, ...patch, updatedAt: Date.now() } : item,
    );
    return commit({ ...state, tx: pairTransfers(tx, state.settings.ownAccounts) });
  },
  remove(id: string) {
    if (!state.tx.some((item) => item.id === id)) return null;
    syncState = { ...syncState, deletedIds: [...syncState.deletedIds, id] };
    const tx = state.tx.filter((item) => item.id !== id);
    return commit({ ...state, tx: pairTransfers(tx, state.settings.ownAccounts) });
  },
  setBudget(category: string, limit: number) {
    const budgets: Budgets = { ...state.budgets };
    if (limit > 0) budgets[category] = limit;
    else delete budgets[category];
    return commit({ ...state, budgets });
  },
  setSettings(patch: Partial<Settings>) {
    return commit({ ...state, settings: { ...state.settings, ...patch } }, SETTINGS_KEY);
  },
  pairAll() {
    return commit({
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
    return commit({ ...EMPTY, settings: state.settings });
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
