import {
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import type { Tx } from "./types.ts";
import {
  acknowledgeDeletes,
  actions,
  onCommit,
  transactionSyncState,
} from "./store.ts";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as
  string | undefined;

export type SyncStatus = {
  configured: boolean;
  email: string | null;
  busy: boolean;
  message: string;
  lastSync: number | null;
};

type Row = {
  id: string;
  date: string;
  transaction_time: string | null;
  amount: number;
  direction: string;
  merchant: string;
  category: string;
  internal: boolean;
  source: string;
  transfer_override: boolean | null;
  pair_id: string | null;
  created_at: number;
  updated_at: number;
};

let client: SupabaseClient | null = null;
let session: Session | null = null;
const configured = SUPABASE_URL !== undefined && SUPABASE_KEY !== undefined;

let status: SyncStatus = {
  configured,
  email: null,
  busy: false,
  message: configured ? "belum masuk" : "belum diset",
  lastSync: null,
};

const listeners = new Set<() => void>();

function publish(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  for (const listener of listeners) listener();
}

export function subscribeStatus(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getStatus(): SyncStatus {
  return status;
}

export function supabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function getClient(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_KEY)
    throw new Error("Supabase belum diset di .env.local");
  if (!client) client = createClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}

export async function initSync() {
  if (!supabaseConfigured()) return;
  const supabase = getClient();
  const { data } = await supabase.auth.getSession();
  session = data.session;
  publish({
    email: session?.user.email ?? null,
    message: session ? "siap" : "belum masuk",
  });

  supabase.auth.onAuthStateChange((event, next) => {
    session = next;
    publish({ email: next?.user.email ?? null });
    if (event === "SIGNED_IN" && next) {
      window.setTimeout(() => void pullThenPush(), 0);
    }
  });

  onCommit(() => {
    if (!session) return;
    void schedulePush();
  });

  if (session) await pullThenPush();
}

export async function signIn(email: string) {
  const supabase = getClient();
  publish({ busy: true, message: "mengirim tautan masuk" });
  try {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    publish({ message: error ? error.message : "cek email untuk tautan masuk" });
    return !error;
  } finally {
    publish({ busy: false });
  }
}

export async function signOut() {
  const supabase = getClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    publish({ message: error.message });
    return false;
  }
  session = null;
  publish({ email: null, message: "belum masuk" });
  return true;
}

export function gmailSession() {
  const linked = transactionSyncState().account;
  return session && (!linked || linked === session.user.id) ? session.user.id : null;
}

export function gmailBackupReady() {
  return Boolean(session && transactionSyncState().account === session.user.id);
}

type GmailConnectionRequest = { action: "token" | "disconnect" } | { action: "connect"; code: string };

export async function gmailConnectionRequest(body: GmailConnectionRequest) {
  if (!gmailSession() || !session) throw new Error("Masuk ke akun Supabase milikmu.");
  return await getClient().functions.invoke<{
    connected: boolean;
    reconnect?: boolean;
    accessToken?: string;
    expiresIn?: number;
  }>("gmail-connection", {
    body,
    headers: { Authorization: "Bearer " + session.access_token },
  });
}

let timer: number | undefined;
let syncing = false;
const TRANSACTION_COLUMNS =
  "id,date,transaction_time,amount,direction,merchant,category,internal,source,transfer_override,pair_id,created_at,updated_at";

function schedulePush() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (syncing) {
      schedulePush();
      return;
    }
    void push();
  }, 1200);
}

export async function pullThenPush() {
  const account = session?.user.id;
  if ((await pull()) && session?.user.id === account) await push();
}

export async function pull(): Promise<boolean> {
  if (!session || syncing) return false;
  const account = session.user.id;
  const linkedAccount = transactionSyncState().account;
  if (linkedAccount && linkedAccount !== account) {
    publish({ message: "Perangkat ini sudah terhubung ke akun Supabase lain" });
    return false;
  }

  const auth = "Bearer " + session.access_token;
  syncing = true;
  publish({ busy: true, message: "menarik data" });
  try {
    const { data, error } = await getClient()
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .setHeader("Authorization", auth)
      .overrideTypes<Row[], { merge: false }>();
    if (session?.user.id !== account) return false;
    if (error) {
      publish({ message: error.message });
      return false;
    }

    const rows = data ?? [];
    actions.restore(account, rows.map(fromRow));
    publish({ message: rows.length + " baris di server", lastSync: Date.now() });
    return true;
  } finally {
    syncing = false;
    publish({ busy: false });
  }
}

export async function push(): Promise<boolean> {
  if (!session || syncing) return false;
  const account = session.user.id;
  const local = transactionSyncState();
  if (local.account !== account) {
    publish({ message: local.account
      ? "Perangkat ini sudah terhubung ke akun Supabase lain"
      : "Tarik data dari Supabase sebelum mengirim" });
    return false;
  }

  const supabase = getClient();
  const auth = "Bearer " + session.access_token;
  syncing = true;
  publish({ busy: true, message: "mengirim data" });
  try {
    if (local.tx.length > 0) {
      const { error } = await supabase
        .from("transactions")
        .upsert(local.tx.map(toRow), { onConflict: "id" })
        .setHeader("Authorization", auth);
      if (session?.user.id !== account) return false;
      if (error) {
        publish({ message: error.message });
        return false;
      }
    }

    if (local.deletedIds.length > 0) {
      const { error } = await supabase
        .from("transactions")
        .delete()
        .in("id", local.deletedIds)
        .setHeader("Authorization", auth);
      if (session?.user.id !== account) return false;
      if (error) {
        publish({ message: error.message });
        return false;
      }
      acknowledgeDeletes(local.deletedIds);
    }

    publish({ message: "tersinkron", lastSync: Date.now() });
    return true;
  } finally {
    syncing = false;
    publish({ busy: false });
  }
}

function toRow(item: Tx): Row {
  return {
    id: item.id,
    date: item.date,
    transaction_time: item.time ?? null,
    amount: Math.round(item.amount),
    direction: item.direction,
    merchant: item.merchant,
    category: item.category,
    internal: item.internal,
    source: item.source,
    transfer_override: item.transferOverride ?? null,
    pair_id: item.pairId ?? null,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

function fromRow(row: Row): Tx {
  return {
    id: row.id,
    date: row.date,
    time: row.transaction_time ?? undefined,
    amount: row.amount,
    direction: row.direction === "in" ? "in" : "out",
    merchant: row.merchant,
    category: row.category,
    internal: row.internal,
    source: row.source,
    transferOverride: row.transfer_override ?? undefined,
    pairId: row.pair_id ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
