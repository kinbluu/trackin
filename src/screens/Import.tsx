import { useMemo, useRef, useState } from "react";
import { gooeyToast } from "goey-toast";
import { Button, Checkbox, Dialog } from "glisse";
import { inputHints } from "@ui-sdk/core";
import { Textarea } from "@ui-sdk/react/textarea";
import { CATEGORY_ITEMS, categoryOf } from "../lib/categories.ts";
import {
  connectGmail,
  fetchNotifications,
  gmailConfigured,
  gmailConnected,
} from "../lib/gmail.ts";
import {
  connectAutomaticGmail,
  disconnectAutomaticGmail,
  getGmailStatus,
  subscribeGmail,
} from "../lib/gmailAuto.ts";
import { idr } from "../lib/money.ts";
import { notifyLocalSave } from "../lib/notifications.ts";
import {
  dedupeKey,
  parseEmails,
  parseNotifications,
  type Candidate,
  type ParseResult,
} from "../lib/parse.ts";
import { SOURCE_ITEMS, sourceLabel } from "../lib/sources.ts";
import { actions, exportJson, gmailImportState, useStore } from "../lib/store.ts";
import {
  getStatus,
  signIn,
  signOut,
  supabaseConfigured,
  subscribeStatus,
  pull,
  push,
} from "../lib/sync.ts";
import { useSyncExternalStore } from "react";
import { Card } from "../components/Card.tsx";
import { Field, FieldLabel } from "../components/Field.tsx";
import { Input } from "../components/Input.tsx";
import { SectionTitle } from "../components/SectionTitle.tsx";
import { Select } from "../components/Select.tsx";

type Draft = Candidate & { checked: boolean };

const SAMPLE =
  "BCA: Transaksi Debit Rp48.500,00 tgl 01/12 di INDOMARET CABANG DAGO. Saldo Rp1.204.500";

export default function Import() {
  const { tx, settings } = useStore();
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);

  const existing = useMemo(() => {
    const keys = new Set<string>();
    for (const item of tx)
      keys.add(
        dedupeKey(item.date, item.amount, item.direction, item.merchant),
      );
    return keys;
  }, [tx]);

  function stage(result: ParseResult, fromGmail = false) {
    const { seen } = gmailImportState();
    const next = result.items.map((item) => ({
      ...item,
      checked: !existing.has(item.key) && !(item.gmailId && seen.has(item.gmailId)),
    }));
    setDrafts(next);
    setSkipped(result.skipped);
    if (!next.length) {
      gooeyToast.error("Tidak ada transaksi yang terbaca", {
        description: fromGmail ? "Periksa kueri Gmail." : "Pastikan teks memuat nominal transaksi.",
      });
    } else if (!next.some((draft) => draft.checked)) {
      gooeyToast.info("Semua transaksi sudah tercatat");
    } else if (fromGmail) {
      gooeyToast.info("Email diambil dari Gmail", { description: "Periksa pratinjau sebelum menyimpan." });
    }
  }

  function handleSave() {
    if (!drafts) return;
    const checked = drafts.filter((draft) => draft.checked);
    const items = checked.map((draft) => ({
      date: draft.date,
      time: draft.time,
      amount: draft.amount,
      direction: draft.direction,
      merchant: draft.merchant,
      category: draft.category,
      internal: draft.internal,
      source: draft.source,
      raw: draft.raw,
      pairId: draft.pairId,
    }));
    const { count, persisted } = actions.add(
      items,
      checked.flatMap((item) => item.gmailId ? [item.gmailId] : []),
    );
    if (!count) return;
    setDrafts(null);
    setText("");
    notifyLocalSave(persisted, count + " transaksi berhasil diimpor", "Impor gagal disimpan");
  }

  return (
    <div className="screen">
      <h1 className="screen-title">Impor</h1>

      <PasteCard
        text={text}
        onTextChange={setText}
        onStage={() => stage(parseEmails(text, { customSources: settings.sourceKeywords }))}
      />

      <GmailCard onStage={(result) => stage(result, true)} />

      <OwnAccountsCard />

      <RulesCard />

      {drafts && drafts.length > 0 && (
        <PreviewCard
          drafts={drafts}
          onDraftsChange={setDrafts}
          existing={existing}
          onSave={handleSave}
        />
      )}

      {drafts && drafts.length === 0 && (
        <Card>
          <p className="footnote">
            Tidak ada nominal yang terbaca. Pastikan teksnya memuat jumlah uang,
            misal "Rp48.500" atau "48rb".
          </p>
        </Card>
      )}

      {skipped.length > 0 && (
        <Card>
          <p className="footnote">
            {skipped.length} potongan tanpa nominal dilewati:
          </p>
          <ul className="skip-list">
            {skipped.slice(0, 3).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      )}

      <SyncCard />

      <SettingsCard />
    </div>
  );
}

type PasteCardProps = {
  text: string;
  onTextChange: (text: string) => void;
  onStage: () => void;
};

function PasteCard({ text, onTextChange, onStage }: PasteCardProps) {
  return (
    <Card>
      <SectionTitle>Tempel notifikasi</SectionTitle>
      <p className="footnote">
        Buka email atau SMS transaksi, salin isinya, tempel di sini. Satu pesan
        per baris atau satu email lengkap, dua-duanya bisa.
      </p>
      <Field>
        <FieldLabel>Teks notifikasi</FieldLabel>
        <Textarea
          className="import-text"
          value={text}
          onValueChange={onTextChange}
          autoResize
          rows={6}
          placeholder={SAMPLE}
        />
      </Field>
      <div className="row-actions">
        <Button onClick={() => onTextChange(SAMPLE)}>Isi contoh</Button>
        <Button
          variant="filled"
          onClick={onStage}
          disabled={text.trim().length < 4}
        >
          Urai
        </Button>
      </div>
    </Card>
  );
}

function GmailCard({ onStage }: { onStage: (result: ParseResult) => void }) {
  const { settings } = useStore();
  const [gmailBusy, setGmailBusy] = useState(false);
  const [gmailNote, setGmailNote] = useState("");
  const querySave = useRef<boolean | null>(null);
  const [connectionBusy, setConnectionBusy] = useState(false);
  const gmail = useSyncExternalStore(subscribeGmail, getGmailStatus);
  const backup = useSyncExternalStore(subscribeStatus, getStatus);

  async function setAutomaticConnection() {
    setConnectionBusy(true);
    setGmailNote("");
    try {
      const changed = gmail.connected ? await disconnectAutomaticGmail() : await connectAutomaticGmail();
      if (changed) gooeyToast.success(gmail.connected ? "Koneksi otomatis Gmail diputus" : "Gmail otomatis terhubung");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setGmailNote(message);
      gooeyToast.error(gmail.connected ? "Gagal memutus koneksi Gmail" : "Gagal menghubungkan Gmail", { description: message });
    } finally {
      setConnectionBusy(false);
    }
  }

  async function handleGmail() {
    setGmailBusy(true);
    setGmailNote("");
    try {
      if (!gmailConnected()) await connectGmail();
      const notifications = await fetchNotifications(settings.gmailQuery);
      if (notifications.length === 0) {
        setGmailNote("Tidak ada email yang cocok. Longgarkan kata kunci kueri Gmail.");
        gooeyToast.info("Tidak ada email yang cocok", { description: "Longgarkan kata kunci kueri Gmail." });
      } else {
        onStage(
          parseNotifications(notifications, { customSources: settings.sourceKeywords }),
        );
        setGmailNote(notifications.length + " email ditarik.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setGmailNote(message);
      gooeyToast.error("Gagal mengambil email Gmail", { description: message });
    } finally {
      setGmailBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle>Gmail</SectionTitle>
      {!gmailConfigured() ? (
        <p className="footnote">
          Belum ada Client ID. Buat OAuth client tipe Web application di Google
          Cloud Console, lalu isi VITE_GOOGLE_CLIENT_ID di .env.local. Cakupan
          yang diminta hanya gmail.readonly.
        </p>
      ) : (
        <>
          <p className="footnote">
            Impor otomatis memeriksa pembayaran QRIS Livin’ saat Trackin terbuka.
            Pakai Tarik & urai untuk memeriksa notifikasi lain.
          </p>
          <Field>
            <FieldLabel>Kueri</FieldLabel>
            <Input
              value={settings.gmailQuery}
              onValueChange={(value) => {
                querySave.current = actions.setSettings({ gmailQuery: value });
              }}
              onBlur={() => {
                if (querySave.current === null) return;
                notifyLocalSave(querySave.current, "Kueri Gmail disimpan");
                querySave.current = null;
              }}
            />
          </Field>
          <div className="row-actions">
            {backup.email && (
              <Button
                loading={connectionBusy}
                onClick={() => void setAutomaticConnection()}
              >
                {gmail.connected ? "Putuskan impor otomatis" : "Hubungkan impor otomatis"}
              </Button>
            )}
            <Button
              variant="filled"
              loading={gmailBusy}
              onClick={() => void handleGmail()}
            >
              Tarik & urai
            </Button>
          </div>
          <p className="footnote">
            {gmailNote || gmail.message || (!backup.email && "Masuk ke Supabase untuk menyambungkan impor otomatis.")}
          </p>
        </>
      )}
    </Card>
  );
}

function OwnAccountsCard() {
  const { tx, settings } = useStore();
  const internalCount = tx.filter((item) => item.internal).length;

  return (
    <Card>
      <SectionTitle
        action={
          <span className="footnote">{internalCount} transfer dikenali</span>
        }
      >
        Rekening sendiri
      </SectionTitle>
      <p className="footnote" id="own-accounts-hint">
        Nama, nomor rekening, atau nama dompet milikmu membantu mencocokkan
        dua transaksi dari sumber yang sama.
      </p>
      <Field>
        <FieldLabel>Kata kunci rekening</FieldLabel>
        <Input
          aria-describedby="own-accounts-hint"
          defaultValue={settings.ownAccounts.join(", ")}
          onBlur={(event) => {
            const ownAccounts = event.target.value.split(",").map((value) => value.trim()).filter(Boolean);
            if (ownAccounts.join(", ") === settings.ownAccounts.join(", ")) return;
            notifyLocalSave(actions.setSettings({ ownAccounts }), "Kata kunci rekening disimpan");
          }}
          placeholder="misal: kinbluu, 1234567890, gopay saya"
        />
      </Field>
      <Button onClick={() => notifyLocalSave(actions.pairAll(), "Pemeriksaan transfer selesai")}>
        Deteksi transfer antar-akun
      </Button>
    </Card>
  );
}

function RulesCard() {
  const { settings } = useStore();
  const [keyword, setKeyword] = useState("");
  const [keywordSource, setKeywordSource] = useState("mandiri");
  const rules = Object.entries(settings.sourceKeywords);

  return (
    <Card>
      <SectionTitle>Aturan sumber</SectionTitle>
      <p className="footnote">
        Pengirim yang tidak dikenali otomatis masuk "Lainnya". Tambahkan kata
        kunci khas bank atau dompetmu di sini.
      </p>
      <div className="rule-row">
        <Field>
          <FieldLabel>Kata kunci</FieldLabel>
          <Input
            value={keyword}
            onValueChange={setKeyword}
            placeholder="misal: livin"
          />
        </Field>
        <div className="field">
          <label className="label" htmlFor="rule-source">
            Sumber
          </label>
          <Select
            id="rule-source"
            items={SOURCE_ITEMS}
            value={keywordSource}
            onValueChange={setKeywordSource}
          />
        </div>
      </div>
      <Button
        disabled={keyword.trim().length < 2}
        onClick={() => {
          const rule = keyword.trim().toLowerCase();
          const persisted = actions.setSettings({
            sourceKeywords: { ...settings.sourceKeywords, [rule]: keywordSource },
          });
          setKeyword("");
          notifyLocalSave(persisted, "Aturan sumber disimpan");
        }}
      >
        Tambah aturan
      </Button>
      {rules.length > 0 && (
        <ul className="rule-list">
          {rules.map(([rule, source]) => (
            <li key={rule}>
              <span>
                {rule} → {sourceLabel(source)}
              </span>
              <Button
                className="tap"
                size="sm"
                onClick={() => {
                  const next = { ...settings.sourceKeywords };
                  delete next[rule];
                  notifyLocalSave(actions.setSettings({ sourceKeywords: next }), "Aturan sumber dihapus");
                }}
              >
                hapus
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type PreviewCardProps = {
  drafts: Draft[];
  onDraftsChange: (drafts: Draft[]) => void;
  existing: Set<string>;
  onSave: () => void;
};

function PreviewCard({
  drafts,
  onDraftsChange,
  existing,
  onSave,
}: PreviewCardProps) {
  const checkedCount = drafts.filter((draft) => draft.checked).length;

  return (
    <Card>
      <SectionTitle
        action={<span className="footnote">{checkedCount} dipilih</span>}
      >
        Pratinjau
      </SectionTitle>
      <ul className="preview-list">
        {drafts.map((draft, index) => (
          <li key={draft.key + index}>
            <label className="preview-row">
              <Checkbox
                checked={draft.checked}
                onCheckedChange={(checked) => {
                  const next = [...drafts];
                  next[index] = { ...draft, checked };
                  onDraftsChange(next);
                }}
              />
              <span className="tx-main">
                <span className="tx-merchant">
                  {draft.merchant}
                  {existing.has(draft.key) && (
                    <span className="pill warn">duplikat</span>
                  )}
                </span>
                <span className="tx-meta">
                  {draft.date}
                  {draft.time && ` · ${draft.time}`} · {sourceLabel(draft.source)}
                  {draft.internal ? " · transfer" : ""}
                </span>
              </span>
              <span
                className={
                  "tx-amount " + (draft.direction === "in" ? "in" : "out")
                }
              >
                {draft.direction === "in" ? "+" : "−"}
                {idr(draft.amount)}
              </span>
            </label>
            <Select
              aria-label={"Kategori untuk " + draft.merchant}
              items={CATEGORY_ITEMS}
              value={draft.category}
              onValueChange={(value) => {
                const next = [...drafts];
                next[index] = { ...draft, category: value };
                onDraftsChange(next);
              }}
            />
            <p className="footnote">
              {categoryOf(draft.category).label} terpilih otomatis dari teks.
            </p>
          </li>
        ))}
      </ul>
      <Button variant="filled" onClick={onSave} disabled={checkedCount === 0}>
        Simpan {checkedCount} transaksi
      </Button>
    </Card>
  );
}

function SyncCard() {
  const sync = useSyncExternalStore(subscribeStatus, getStatus, getStatus);
  const [email, setEmail] = useState("");

  async function runSync(action: () => Promise<boolean>, success: string, failure: string) {
    try {
      if (await action()) gooeyToast.success(success);
      else gooeyToast.error(failure);
    } catch {
      gooeyToast.error(failure);
    }
  }

  return (
    <Card>
      <SectionTitle>Sinkron Supabase</SectionTitle>
      {!supabaseConfigured() ? (
        <p className="footnote">
          Belum diset. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di
          .env.local, jalankan supabase/schema.sql di project Supabase, lalu
          muat ulang aplikasi.
        </p>
      ) : (
        <>
          {sync.email ? (
            <>
              <p className="footnote">
                Masuk sebagai {sync.email} · {sync.message}
                {sync.lastSync
                  ? " · terakhir " +
                    new Date(sync.lastSync).toLocaleTimeString("id-ID")
                  : ""}
              </p>
              <div className="row-actions">
                <Button
                  disabled={sync.busy}
                  onClick={() => void runSync(pull, "Data ditarik dari Supabase", "Gagal menarik data")}
                >
                  Tarik sekarang
                </Button>
                <Button
                  disabled={sync.busy}
                  onClick={() => void runSync(push, "Data dikirim ke Supabase", "Gagal mengirim data")}
                >
                  Kirim sekarang
                </Button>
              </div>
              <Button onClick={() => void runSync(signOut, "Keluar dari Supabase", "Gagal keluar dari Supabase")}>
                Keluar
              </Button>
            </>
          ) : (
            <>
              <p className="footnote">
                Masuk dengan email, tautan ajaib dikirim ke kotak masukmu.
              </p>
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void runSync(() => signIn(email), "Tautan masuk dikirim", "Gagal mengirim tautan masuk");
                }}
              >
                <Field>
                  <FieldLabel>Email</FieldLabel>
                  <Input
                    type="email"
                    required
                    value={email}
                    onValueChange={setEmail}
                    placeholder="email"
                    {...inputHints("email", { enter: "send" })}
                  />
                </Field>
                {/* The browser holds the empty or malformed address back, so
                    the button stays enabled and the press gets an answer. */}
                <Button variant="filled" type="submit" loading={sync.busy}>
                  Kirim tautan masuk
                </Button>
              </form>
              <p className="footnote">
                {sync.message}
              </p>
            </>
          )}
        </>
      )}
    </Card>
  );
}

function SettingsCard() {
  const { settings } = useStore();
  const [confirmReset, setConfirmReset] = useState(false);

  function download() {
    const blob = new Blob([exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = "trackin-" + new Date().toISOString().slice(0, 10) + ".json";
      link.click();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function handleDownload() {
    try {
      download();
      gooeyToast.success("Unduhan JSON dimulai");
    } catch {
      gooeyToast.error("Gagal mengekspor JSON");
    }
  }

  return (
    <Card>
      <SectionTitle>Pengaturan</SectionTitle>
      <label className="switch-row">
        <Checkbox
          checked={settings.countInternal}
          onCheckedChange={(checked) =>
            notifyLocalSave(actions.setSettings({ countInternal: checked }), "Pengaturan transfer disimpan")
          }
          aria-describedby="count-internal-hint"
          role="switch"
        />
        <span>Hitung transfer antar-akun sebagai pengeluaran</span>
      </label>
      <p className="footnote" id="count-internal-hint">
        Transfer yang dikenali atau kamu tandai dikecualikan secara bawaan.
        Transaksi dengan beberapa kemungkinan pasangan tetap dihitung.
      </p>
      <div className="row-actions">
        <Button onClick={handleDownload}>Ekspor JSON</Button>
        <Button destructive onClick={() => setConfirmReset(true)}>
          Hapus semua data
        </Button>
      </div>
      <p className="footnote">
        Supabase mencadangkan detail transaksi. Teks sumber, anggaran, dan
        pengaturan tersimpan di perangkat ini. Ekspor JSON menyertakan teks
        sumber untuk cadanganmu sendiri. Pasang ke layar utama lewat Safari
        (Bagikan) atau Chrome (menu browser).
      </p>

      <Dialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Hapus semua data?"
        description="Transaksi, teks sumber, dan anggaran di perangkat ini akan dihapus. Detail transaksi yang sudah dicadangkan bisa ditarik kembali dari Supabase."
        actions={
          <>
            <Button onClick={() => setConfirmReset(false)}>Batal</Button>
            <Button
              destructive
              onClick={() => {
                const persisted = actions.reset();
                setConfirmReset(false);
                notifyLocalSave(persisted, "Data di perangkat dihapus");
              }}
            >
              Hapus semua
            </Button>
          </>
        }
      />
    </Card>
  );
}