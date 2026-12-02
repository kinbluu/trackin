import { useMemo, useState } from 'react'
import { CATEGORIES, categoryOf } from '../lib/categories.ts'
import { connectGmail, fetchNotificationTexts, gmailConfigured, gmailConnected } from '../lib/gmail.ts'
import { idr } from '../lib/money.ts'
import { dedupeKey, parseEmails, type Candidate } from '../lib/parse.ts'
import { SOURCES, sourceLabel } from '../lib/sources.ts'
import { actions, exportJson, useStore } from '../lib/store.ts'
import { getStatus, signIn, signOut, supabaseConfigured, subscribeStatus, pull, push } from '../lib/sync.ts'
import { useSyncExternalStore } from 'react'
import { Card, SectionTitle } from '../ui.tsx'

type Draft = Candidate & { checked: boolean }

const SAMPLE = 'BCA: Transaksi Debit Rp48.500,00 tgl 01/12 di INDOMARET CABANG DAGO. Saldo Rp1.204.500'

export default function Import() {
  const { tx, settings } = useStore()
  const [text, setText] = useState('')
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [skipped, setSkipped] = useState<string[]>([])
  const [saved, setSaved] = useState(0)
  const [gmailBusy, setGmailBusy] = useState(false)
  const [gmailNote, setGmailNote] = useState('')
  const [keyword, setKeyword] = useState('')
  const [keywordSource, setKeywordSource] = useState('mandiri')
  const [email, setEmail] = useState('')
  const sync = useSyncExternalStore(subscribeStatus, getStatus, getStatus)

  const existing = useMemo(() => {
    const keys = new Set<string>()
    for (const item of tx) keys.add(dedupeKey(item.date, item.amount, item.direction, item.merchant))
    return keys
  }, [tx])

  function stage(input: string) {
    const result = parseEmails(input, { customSources: settings.sourceKeywords })
    setDrafts(
      result.items.map((item) => ({
        ...item,
        checked: !existing.has(item.key),
      })),
    )
    setSkipped(result.skipped)
    setSaved(0)
  }

  function handleSave() {
    if (!drafts) return
    const checked = drafts.filter((draft) => draft.checked)
    const items = checked.map((draft) => ({
      date: draft.date,
      amount: draft.amount,
      direction: draft.direction,
      merchant: draft.merchant,
      category: draft.category,
      internal: draft.internal,
      source: draft.source,
      raw: draft.raw,
      pairId: draft.pairId,
    }))
    const count = actions.add(items)
    setSaved(count)
    setDrafts(null)
    setText('')
  }

  async function handleGmail() {
    setGmailBusy(true)
    setGmailNote('')
    try {
      if (!gmailConnected()) await connectGmail()
      const texts = await fetchNotificationTexts(settings.gmailQuery)
      if (texts.length === 0) {
        setGmailNote('Tidak ada email yang cocok dengan kueri itu. Longgarkan kata kuncinya.')
      } else {
        stage(texts.join('\n\n'))
        setGmailNote(texts.length + ' email ditarik. Periksa pratinjau di bawah.')
      }
    } catch (error) {
      setGmailNote(error instanceof Error ? error.message : String(error))
    } finally {
      setGmailBusy(false)
    }
  }

  function download() {
    const blob = new Blob([exportJson()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'trackin-' + new Date().toISOString().slice(0, 10) + '.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  const checkedCount = drafts ? drafts.filter((draft) => draft.checked).length : 0
  const internalCount = tx.filter((item) => item.internal).length
  const rules = Object.entries(settings.sourceKeywords)

  return (
    <div className="screen">
      <h1 className="screen-title">Impor</h1>

      <Card>
        <SectionTitle>Tempel notifikasi</SectionTitle>
        <p className="footnote">
          Buka email atau SMS transaksi, salin isinya, tempel di sini. Satu pesan per baris atau satu email lengkap, dua-duanya bisa.
        </p>
        <label className="label" htmlFor="import-text">
          Teks notifikasi
        </label>
        <textarea
          id="import-text"
          className="import-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={6}
          placeholder={SAMPLE}
        />
        <div className="row-actions">
          <button type="button" className="btn" onClick={() => setText(SAMPLE)}>
            Isi contoh
          </button>
          <button type="button" className="btn primary" onClick={() => stage(text)} disabled={text.trim().length < 4}>
            Urai
          </button>
        </div>
        {saved > 0 && <p className="footnote ok-text">{saved} transaksi tersimpan.</p>}
      </Card>

      <Card>
        <SectionTitle>Gmail</SectionTitle>
        {!gmailConfigured() ? (
          <p className="footnote">
            Belum ada Client ID. Buat OAuth client tipe Web application di Google Cloud Console, lalu isi
            VITE_GOOGLE_CLIENT_ID di .env.local. Cakupan yang diminta hanya gmail.readonly.
          </p>
        ) : (
          <>
            <p className="footnote">
              Menarik email dengan kueri di bawah, hanya baca. Token akses berlaku sekitar satu jam.
            </p>
            <label className="label" htmlFor="gmail-query">
              Kueri
            </label>
            <input
              id="gmail-query"
              className="text-input"
              value={settings.gmailQuery}
              onChange={(event) => actions.setSettings({ gmailQuery: event.target.value })}
            />
            <div className="row-actions">
              <button type="button" className="btn" onClick={() => { void connectGmail().catch((error: unknown) => setGmailNote(String(error))) }}>
                {gmailConnected() ? 'Hubungkan ulang' : 'Hubungkan'}
              </button>
              <button type="button" className="btn primary" onClick={() => void handleGmail()} disabled={gmailBusy}>
                {gmailBusy ? 'Menarik…' : 'Tarik & urai'}
              </button>
            </div>
            {gmailNote && <p className="footnote">{gmailNote}</p>}
          </>
        )}
      </Card>

      <Card>
        <SectionTitle action={<span className="footnote">{internalCount} transfer dikenali</span>}>Rekening sendiri</SectionTitle>
        <p className="footnote">
          Isi kata kunci yang menandai rekening atau dompet milikmu (nama pemilik, nomor, nama dompet). Dipakai untuk menandai pindah dana antar-akun supaya tidak dihitung dua kali.
        </p>
        <label className="label" htmlFor="own-accounts">
          Kata kunci rekening
        </label>
        <input
          id="own-accounts"
          className="text-input"
          defaultValue={settings.ownAccounts.join(', ')}
          onBlur={(event) =>
            actions.setSettings({
              ownAccounts: event.target.value.split(',').map((value) => value.trim()).filter(Boolean),
            })
          }
          placeholder="misal: kinbluu, 1234567890, gopay saya"
        />
        <button type="button" className="btn" onClick={() => actions.pairAll()}>
          Deteksi transfer antar-akun
        </button>
      </Card>

      <Card>
        <SectionTitle>Aturan sumber</SectionTitle>
        <p className="footnote">
          Pengirim yang tidak dikenali otomatis masuk "Lainnya". Tambahkan kata kunci khas bank atau dompetmu di sini.
        </p>
        <div className="rule-row">
          <label className="label" htmlFor="rule-keyword">
            Kata kunci
          </label>
          <label className="label" htmlFor="rule-source">
            Sumber
          </label>
          <input
            id="rule-keyword"
            className="text-input"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="misal: livin"
          />
          <select
            id="rule-source"
            className="select"
            value={keywordSource}
            onChange={(event) => setKeywordSource(event.target.value)}
          >
            {SOURCES.map((source) => (
              <option key={source.id} value={source.id}>
                {source.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="btn"
          disabled={keyword.trim().length < 2}
          onClick={() => {
            actions.setSettings({
              sourceKeywords: { ...settings.sourceKeywords, [keyword.trim().toLowerCase()]: keywordSource },
            })
            setKeyword('')
          }}
        >
          Tambah aturan
        </button>
        {rules.length > 0 && (
          <ul className="rule-list">
            {rules.map(([rule, source]) => (
              <li key={rule}>
                <span>
                  {rule} → {sourceLabel(source)}
                </span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    const next = { ...settings.sourceKeywords }
                    delete next[rule]
                    actions.setSettings({ sourceKeywords: next })
                  }}
                >
                  hapus
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {drafts && drafts.length > 0 && (
        <Card>
          <SectionTitle action={<span className="footnote">{checkedCount} dipilih</span>}>Pratinjau</SectionTitle>
          <ul className="preview-list">
            {drafts.map((draft, index) => (
              <li key={draft.key + index}>
                <label className="preview-row">
                  <input
                    type="checkbox"
                    checked={draft.checked}
                    onChange={(event) => {
                      const next = [...drafts]
                      next[index] = { ...draft, checked: event.target.checked }
                      setDrafts(next)
                    }}
                  />
                  <span className="tx-main">
                    <span className="tx-merchant">
                      {draft.merchant}
                      {existing.has(draft.key) && <span className="pill warn">duplikat</span>}
                    </span>
                    <span className="tx-meta">
                      {draft.date} · {sourceLabel(draft.source)}
                      {draft.internal ? ' · transfer' : ''}
                    </span>
                  </span>
                  <span className={'tx-amount ' + (draft.direction === 'in' ? 'in' : 'out')}>
                    {draft.direction === 'in' ? '+' : '−'}
                    {idr(draft.amount)}
                  </span>
                </label>
                <select
                  className="select"
                  value={draft.category}
                  onChange={(event) => {
                    const next = [...drafts]
                    next[index] = { ...draft, category: event.target.value }
                    setDrafts(next)
                  }}
                  aria-label={'Kategori untuk ' + draft.merchant}
                >
                  {CATEGORIES.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="footnote">{categoryOf(draft.category).label} terpilih otomatis dari teks.</p>
              </li>
            ))}
          </ul>
          <button type="button" className="btn primary" onClick={handleSave} disabled={checkedCount === 0}>
            Simpan {checkedCount} transaksi
          </button>
        </Card>
      )}

      {drafts && drafts.length === 0 && (
        <Card>
          <p className="footnote">
            Tidak ada nominal yang terbaca. Pastikan teksnya memuat jumlah uang, misal "Rp48.500" atau "48rb".
          </p>
        </Card>
      )}

      {skipped.length > 0 && (
        <Card>
          <p className="footnote">{skipped.length} potongan tanpa nominal dilewati:</p>
          <ul className="skip-list">
            {skipped.slice(0, 3).map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <SectionTitle>Sinkron Supabase</SectionTitle>
        {!supabaseConfigured() ? (
          <p className="footnote">
            Belum diset. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di .env.local, jalankan supabase/schema.sql
            di project Supabase, lalu muat ulang aplikasi.
          </p>
        ) : (
          <>
            {sync.email ? (
              <>
                <p className="footnote">
                  Masuk sebagai {sync.email} · {sync.message}
                  {sync.lastSync ? ' · terakhir ' + new Date(sync.lastSync).toLocaleTimeString('id-ID') : ''}
                </p>
                <div className="row-actions">
                  <button type="button" className="btn" onClick={() => void pull()}>
                    Tarik sekarang
                  </button>
                  <button type="button" className="btn" onClick={() => void push()}>
                    Kirim sekarang
                  </button>
                </div>
                <button type="button" className="btn" onClick={() => void signOut()}>
                  Keluar
                </button>
              </>
            ) : (
              <>
                <p className="footnote">Masuk dengan email, tautan ajaib dikirim ke kotak masukmu.</p>
                <label className="label" htmlFor="sync-email">
                  Email
                </label>
                <input
                  id="sync-email"
                  className="text-input"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="email"
                />
                <button type="button" className="btn primary" onClick={() => void signIn(email)} disabled={sync.busy || !email.includes('@')}>
                  Kirim tautan masuk
                </button>
                <p className="footnote">{sync.message}</p>
              </>
            )}
          </>
        )}
      </Card>

      <Card>
        <SectionTitle>Pengaturan</SectionTitle>
        <label className="switch-row">
          <input
            type="checkbox"
            checked={settings.countInternal}
            onChange={(event) => actions.setSettings({ countInternal: event.target.checked })}
          />
          <span>Hitung transfer antar-akun sebagai pengeluaran</span>
        </label>
        <p className="footnote">
          Matikan (default) supaya top-up saldo, tarik tunai, dan bayar kartu kredit tidak dihitung dua kali.
        </p>
        <div className="row-actions">
          <button type="button" className="btn" onClick={download}>
            Ekspor JSON
          </button>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              if (window.confirm('Hapus semua transaksi dan anggaran di perangkat ini?')) actions.reset()
            }}
          >
            Hapus semua data
          </button>
        </div>
        <p className="footnote">
          Data tersimpan di perangkat ini dan, kalau Supabase aktif, di project Supabase-mu. Pasang ke home screen
          (Safari: Bagikan → Tambah ke Layar Utama, Chrome: menu → Instal aplikasi) supaya tidak hilang saat tab ditutup.
        </p>
      </Card>
    </div>
  )
}
