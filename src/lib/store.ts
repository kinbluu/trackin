import { useSyncExternalStore } from "react";
import type { Budgets, Settings, State, Tx } from "./types.ts";
import { pairTransfers } from "./transfer.ts";

const KEY = "trackin.v1";
const SETTINGS_KEY = "trackin.settings.v1";

const DEFAULT_SETTINGS: Settings = {
  countInternal: false,
  sourceKeywords: {},
  ownAccounts: [],
  gmailQuery:
    "subject:(transaksi OR pembayaran OR debit OR kredit) newer_than:14d",
};

const EMPTY: State = { tx: [], budgets: {}, settings: DEFAULT_SETTINGS };

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    const rawSettings = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<State>) : {};
    const parsedSettings = rawSettings
      ? (JSON.parse(rawSettings) as Partial<Settings>)
      : {};
    return {
      tx: Array.isArray(parsed.tx) ? parsed.tx.map(normalizeTx) : [],
      budgets: parsed.budgets ?? {},
      settings: { ...DEFAULT_SETTINGS, ...parsed.settings, ...parsedSettings },
    };
  } catch {
    return EMPTY;
  }
}

function normalizeTx(item: Tx): Tx {
  const updatedAt = item.updatedAt ?? item.createdAt ?? Date.now();
  return { ...item, updatedAt, createdAt: item.createdAt ?? updatedAt };
}

let state: State = load();
const listeners = new Set<() => void>();
const commitListeners = new Set<() => void>();

function persist() {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ tx: state.tx, budgets: state.budgets }),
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

export function snapshot(): State {
  return state;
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

export const actions = {
  add(items: Omit<Tx, "id" | "createdAt" | "updatedAt">[]): number {
    if (items.length === 0) return 0;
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
  update(id: string, patch: Partial<Tx>) {
    commit({
      ...state,
      tx: state.tx.map((item) =>
        item.id === id ? { ...item, ...patch, updatedAt: Date.now() } : item,
      ),
    });
  },
  remove(id: string) {
    commit({ ...state, tx: state.tx.filter((item) => item.id !== id) });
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
  restore(remoteTx: Tx[], remoteBudgets?: Budgets) {
    const byId = new Map<string, Tx>();
    for (const item of state.tx) byId.set(item.id, item);
    for (const item of remoteTx.map(normalizeTx)) {
      const local = byId.get(item.id);
      if (!local || item.updatedAt > local.updatedAt) byId.set(item.id, item);
    }
    const merged = pairTransfers(
      [...byId.values()],
      state.settings.ownAccounts,
    );
    commit({
      ...state,
      tx: merged,
      budgets: { ...remoteBudgets, ...state.budgets },
    });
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
