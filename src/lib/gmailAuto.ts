import { gooeyToast } from "goey-toast";
import {
  acceptGmailToken,
  clearGmailToken,
  fetchNotifications,
  gmailConfigured,
  isAutomaticSender,
  loadGis,
  requestGmailCode,
} from "./gmail.ts";
import { notifyLocalSave } from "./notifications.ts";
import { parseNotifications } from "./parse.ts";
import { actions, gmailImportState } from "./store.ts";
import {
  gmailBackupReady,
  gmailConnectionRequest,
  gmailSession,
  subscribeStatus,
  supabaseConfigured,
} from "./sync.ts";

const listeners = new Set<() => void>();
let status = { connected: false, message: "" };
let lastAccount: string | null = null;
let lastCheck = 0;
let busy = false;
let active = false;
let connectionVersion = 0;
let access: { value: string; expires: number } | null = null;

function rememberAccess(value: string, expiresIn = 3600) {
  access = { value, expires: Date.now() + expiresIn * 1000 };
  acceptGmailToken(value, expiresIn);
}

function publish(next: typeof status) {
  status = next;
  for (const listener of listeners) listener();
}

export function subscribeGmail(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getGmailStatus() {
  return status;
}

async function request(action: "token" | "disconnect" | "connect", code = "") {
  const { data, error } = await gmailConnectionRequest(action === "connect" ? { action, code } : { action });
  if (data && !error) return data;
  const response = error && "context" in error ? error.context : null;
  const payload = response instanceof Response ? await response.json().catch(() => null) : null;
  if (payload?.error === "gmail_account") throw new Error("Pilih akun Gmail yang sama dengan akun Supabase-mu.");
  if (payload?.error === "refresh_missing") throw new Error("Cabut izin Trackin di Akun Google, lalu sambungkan ulang agar Google memberi token perpanjangan.");
  if (payload?.error === "consent") throw new Error("Google belum memberi izin baca Gmail. Periksa konfigurasi OAuth.");
  if (payload?.error === "owner") throw new Error("Akun ini tidak diizinkan untuk impor otomatis.");
  throw new Error("Koneksi otomatis Gmail belum tersedia. Periksa konfigurasi Supabase atau coba lagi.");
}

export async function connectAutomaticGmail() {
  const account = gmailSession();
  if (!account) throw new Error("Masuk ke Supabase untuk menyambungkan Gmail otomatis.");
  const version = ++connectionVersion;
  const code = await requestGmailCode();
  if (gmailSession() !== account || connectionVersion !== version) return;
  const data = await request("connect", code);
  if (gmailSession() !== account || connectionVersion !== version) return;
  if (data.accessToken) rememberAccess(data.accessToken, data.expiresIn);
  publish({ connected: true, message: "Gmail terhubung untuk impor otomatis." });
  lastCheck = 0;
  void checkGmail();
  return true;
}

export async function disconnectAutomaticGmail() {
  const account = gmailSession();
  const version = ++connectionVersion;
  await request("disconnect");
  if (gmailSession() !== account || connectionVersion !== version) return;
  lastCheck = Date.now();
  access = null;
  clearGmailToken();
  publish({ connected: false, message: "Koneksi otomatis Gmail diputus." });
  return true;
}

async function checkGmail() {
  if (!active) return;
  const account = gmailSession();
  if (account !== lastAccount) {
    lastAccount = account;
    connectionVersion++;
    lastCheck = 0;
    access = null;
    clearGmailToken();
    publish({ connected: false, message: "" });
  }
  if (!account || !gmailBackupReady() || busy || document.hidden || !navigator.onLine) return;
  const now = Date.now();
  if (now - lastCheck < 60_000) return;
  lastCheck = now;
  const version = connectionVersion;
  const previousMessage = status.message;
  busy = true;
  try {
    if (!access || access.expires < now + 30_000) {
      const data = await request("token");
      if (gmailSession() !== account || connectionVersion !== version || !active) return;
      if (!data.accessToken) {
        access = null;
        if (data.reconnect) clearGmailToken();
        const message = data.reconnect
          ? "Izin Gmail berakhir. Sambungkan ulang untuk melanjutkan impor otomatis."
          : "";
        publish({ connected: false, message });
        if (message && message !== previousMessage) {
          gooeyToast.warning("Sambungkan ulang Gmail", { description: message });
        }
        return;
      }
      rememberAccess(data.accessToken, data.expiresIn);
    }
    if (!access) return;
    publish({ connected: true, message: "Memeriksa notifikasi Livin’…" });
    const { seen, query } = gmailImportState();
    const messages = await fetchNotifications(query, { seen, accessToken: access.value });
    if (gmailSession() !== account || connectionVersion !== version || !status.connected || !active) return;
    const { items } = parseNotifications(messages.filter((item) => isAutomaticSender(item.from)), { livinOnly: true });
    const { count, persisted } = actions.importGmail(items);
    if (!count) {
      publish({ connected: true, message: "Sudah diperiksa. Belum ada transaksi Livin’ baru." });
      return;
    }
    const success = count + " transaksi diimpor otomatis";
    const failure = "Impor otomatis gagal disimpan";
    publish({ connected: true, message: persisted ? success + "." : failure + " di perangkat." });
    notifyLocalSave(persisted, success, failure);
  } catch (error) {
    if (gmailSession() === account && connectionVersion === version && active) {
      access = null;
      const message = error instanceof Error ? error.message : "Gmail belum bisa diperiksa.";
      publish({ ...status, message });
      if (message !== previousMessage) {
        gooeyToast.error("Impor otomatis Gmail gagal", { description: message });
      }
    }
  } finally {
    busy = false;
  }
}

export function startGmailImport() {
  if (!gmailConfigured() || !supabaseConfigured()) return;
  active = true;
  void loadGis().catch(() => {});
  const run = () => { void checkGmail(); };
  const unsubscribe = subscribeStatus(run);
  document.addEventListener("visibilitychange", run);
  window.addEventListener("online", run);
  const timer = window.setInterval(run, 60_000);
  run();
  return () => {
    active = false;
    unsubscribe();
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", run);
    window.removeEventListener("online", run);
  };
}
