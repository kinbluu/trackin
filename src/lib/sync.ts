import {
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import type { Budgets, Tx } from "./types.ts";
import { actions, onCommit, snapshot } from "./store.ts";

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
  user_id: string;
  date: string;
  amount: number;
  direction: string;
  merchant: string;
  category: string;
  internal: boolean;
  source: string;
  raw: string | null;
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
    if (event === "SIGNED_IN" && next) void pullThenPush();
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
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin },
  });
  publish({
    busy: false,
    message: error ? error.message : "cek email untuk tautan masuk",
  });
}

export async function signOut() {
  const supabase = getClient();
  await supabase.auth.signOut();
  session = null;
  publish({ email: null, message: "belum masuk" });
}

let timer: number | undefined;

function schedulePush() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    // push() skips while one is running, so a commit made mid-push would never
    // reach the mirror: keep the timer armed until the push has finished.
    if (pushing) {
      schedulePush();
      return;
    }
    void push();
  }, 1200);
}

export async function pullThenPush() {
  const account = session?.user.id ?? null;
  const pulled = await pull();
  // Push menghapus setiap id server yang tidak ada di snapshot lokal, jadi baru
  // aman kalau tarik berhasil untuk akun yang sama.
  if (!pulled || !session || session.user.id !== account) return;
  await push();
}

export async function pull(): Promise<boolean> {
  if (!session) return false;
  const account = session.user.id;
  const supabase = getClient();
  const auth = "Bearer " + session.access_token;
  publish({ busy: true, message: "menarik data" });
  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .setHeader("Authorization", auth);
  if (error) {
    publish({ busy: false, message: error.message });
    return false;
  }
  const rows = (data ?? []) as Row[];
  const { data: stateRow, error: stateError } = await supabase
    .from("app_state")
    .select("budgets")
    .setHeader("Authorization", auth)
    .maybeSingle();
  if (stateError) {
    publish({ busy: false, message: stateError.message });
    return false;
  }
  // Restore menulis ke state lokal dan memicu kirim tertunda, jadi hasil tarik
  // akun lain tidak boleh masuk begitu saja setelah sesi berganti.
  if (!session || session.user.id !== account) {
    publish({ busy: false, message: "akun berganti, tarik dibatalkan" });
    return false;
  }
  const budgets = (stateRow?.budgets ?? undefined) as Budgets | undefined;
  actions.restore(rows.map(fromRow), budgets);
  publish({
    busy: false,
    message: rows.length + " baris di server",
    lastSync: Date.now(),
  });
  return true;
}

let pushing = false;

export async function push() {
  if (!session || pushing) return;
  const supabase = getClient();
  // Baris tidak membawa pemilik; setiap permintaan dikunci ke sesi asal snapshot,
  // supaya pergantian akun di tengah kirim tidak menulis data akun lain.
  const auth = "Bearer " + session.access_token;
  const local = snapshot();

  pushing = true;
  publish({ busy: true, message: "mengirim data" });

  const { data: remoteRows, error: listError } = await supabase
    .from("transactions")
    .select("id")
    .setHeader("Authorization", auth);
  if (listError) {
    pushing = false;
    publish({ busy: false, message: listError.message });
    return;
  }

  const remoteIds = ((remoteRows ?? []) as { id: string }[]).map(
    (row) => row.id,
  );

  // Lokal kosong bisa berarti perangkat baru atau data baru direset.
  // Menghapus semua baris server dalam kondisi itu adalah kehilangan data, jadi hentikan di sini.
  if (local.tx.length === 0 && remoteIds.length > 0) {
    pushing = false;
    publish({
      busy: false,
      message: "lokal kosong, server tidak diubah. Tekan tarik dulu.",
    });
    return;
  }

  const rows = local.tx.map(toRow);

  if (rows.length > 0) {
    const { error } = await supabase
      .from("transactions")
      .upsert(rows, { onConflict: "id" })
      .setHeader("Authorization", auth);
    if (error) {
      pushing = false;
      publish({ busy: false, message: error.message });
      return;
    }
  }

  const localIds = new Set(local.tx.map((item) => item.id));
  const stale = remoteIds.filter((id) => !localIds.has(id));

  if (stale.length > 0) {
    await supabase
      .from("transactions")
      .delete()
      .in("id", stale)
      .setHeader("Authorization", auth);
  }

  await supabase
    .from("app_state")
    .upsert(
      {
        budgets: local.budgets,
        settings: local.settings,
        updated_at: Date.now(),
      },
      { onConflict: "user_id" },
    )
    .setHeader("Authorization", auth);

  pushing = false;
  publish({ busy: false, message: "tersinkron", lastSync: Date.now() });
}

function toRow(item: Tx): Omit<Row, "user_id"> {
  return {
    id: item.id,
    date: item.date,
    amount: Math.round(item.amount),
    direction: item.direction,
    merchant: item.merchant,
    category: item.category,
    internal: item.internal,
    source: item.source,
    raw: item.raw ?? null,
    pair_id: item.pairId ?? null,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

function fromRow(row: Row): Tx {
  return {
    id: row.id,
    date: row.date,
    amount: row.amount,
    direction: row.direction === "in" ? "in" : "out",
    merchant: row.merchant,
    category: row.category,
    internal: row.internal,
    source: row.source,
    raw: row.raw ?? undefined,
    pairId: row.pair_id ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
