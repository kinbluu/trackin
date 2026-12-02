# trackin — spesifikasi MVP

- **Author:** kinbluu
- **Tanggal:** 2026-12-02 (revisi setelah jawaban pemilik)
- **Status:** usulan, menunggu persetujuan. Goldfish review belum dijalankan.
- **Ringkas:** PWA satu pemakai. Menarik notifikasi transaksi dari Gmail (atau tempelan teks), mengurainya jadi mutasi, mengenali pindah dana antar-akun, menyimpannya di Supabase, lalu menunjukkan ke mana uang pergi dan mana yang perlu ditahan.

## 1. Masalah

Pemilik tidak mau mencatat pengeluaran, tetapi butuh tahu ke mana uangnya pergi dan ingin berhenti boros. Notifikasi transaksi sudah dikirim ke Gmail oleh bank dan dompet; yang tidak ada adalah pembaca yang mengubahnya jadi angka, termasuk saat dana berpindah antar-akun sendiri.

## 2. Tujuan dan batas

**Tujuan**

1. Transaksi dari notifikasi Gmail masuk tanpa mengetik nominal atau merchant.
2. Angka bulanan bisa dipercaya: pindah dana antar-akun tidak dihitung sebagai pengeluaran.
3. Memberi peringatan sebelum uang habis, bukan hanya laporan setelah bulan berganti.
4. Bisa dipakai di ponsel, dipasang ke home screen, tetap terbuka saat offline.
5. Setiap baris bisa diaudit: teks asal disimpan dan bisa dibuka.

**Batas**

- Satu pemakai. Login hanya untuk Supabase.
- Penguraian dengan aturan teks, bukan model bahasa.
- Tunai dianggap kecil (pemilik memakai QRIS); input manual tiga ketukan sebagai jalan keluar.

## 3. Keputusan pemilik (menggantikan asumsi)

| #   | Pertanyaan          | Jawaban                                        | Konsekuensi desain                                                                                  |
| --- | ------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A1  | Sumber email        | Mandiri tersering, harus jalan untuk bank lain | Daftar sumber berbasis data + aturan kata kunci yang bisa ditambah sendiri                          |
| A2  | Akses email         | Gmail, read-only                               | OAuth Google Identity Services, cakupan gmail.readonly, token sekitar satu jam, tanpa refresh token |
| A3  | Porsi tunai         | Kecil, mayoritas QRIS                          | Input manual pelengkap; deteksi sumber wajib mencakup dompet, bukan hanya bank                      |
| A4  | Transfer antar-akun | Harus dikenali                                 | Pencocokan pasangan + kata kunci rekening sendiri                                                   |
| A5  | Ukuran berhasil     | Bisa menahan pengeluaran                       | Insight aktif di layar utama (tempo, proyeksi, porsi sekunder, anggaran cepat habis)                |
| A6  | Penyimpanan         | Supabase                                       | Cermin data dengan RLS per pengguna; mode lokal tetap ada                                           |

## 4. Arsitektur

    Gmail (read-only, kueri)            Teks tempelan
            |                                  |
            v                                  v
       fetchNotificationTexts()  ---->  parseEmails()
                                           |  splitBlocks -> blok per transaksi
                                           |  nominal, arah, merchant, tanggal
                                           |  sumber (sources.ts) + aturan kustom
                                           v
                                      Candidate[]  --(pratinjau + centang)-->  actions.add()
                                                                                  |
                                                  pairTransfers()  <-- rekening sendiri + pasangan
                                                                                  v
                                                 store (localStorage)  <-->  Supabase (RLS)
                                                                                  |
                                                            summarize() + buildInsights()

- Klien saja: Vite + React + TypeScript. Tidak ada server milik sendiri.
- Penyimpanan lokal: dua kunci localStorage (trackin.v1 untuk transaksi dan anggaran, kunci terpisah untuk pengaturan).
- Sinkron: @supabase/supabase-js, login email (OTP/tautan ajaib), RLS auth.uid() = user_id.
- PWA: manifest.webmanifest + service worker cache-first, fallback index.html saat offline.
- Tidak ada telemetri. Panggilan jaringan hanya ke Gmail (saat diminta) dan Supabase (saat sinkron).

## 5. Sumber transaksi dinamis

- src/lib/sources.ts memuat 20 sumber: Mandiri, BCA, BRI, BNI, Permata, CIMB, Jago, SeaBank, Jenius, BTPN, GoPay, OVO, DANA, ShopeePay, LinkAja, AstraPay, kartu kredit, QRIS, manual, lainnya.
- Aturan pencocokan: kata kunci panjang (lima huruf atau lebih, atau mengandung spasi) dicocokkan bebas; kata kunci pendek (dana, ovo, bca, bri, bni, jago, qris) hanya dihitung bila muncul sebagai merek berhuruf kapital, karena kata-kata itu juga kata biasa dalam bahasa Indonesia ("cek dana kamu" bukan DANA).
- Aturan kustom: pengguna menambah pasangan kata kunci ke sumber di layar Impor; aturan kustom diperiksa lebih dulu daripada daftar bawaan.
- Pengirim tak dikenal jatuh ke "Lainnya" dan bisa diperbaiki tanpa mengubah kode.

## 6. Pengenalan transfer antar-akun

Tiga lapis, dijalankan setiap kali transaksi disimpan dan bisa diulang manual:

1. **Kata kunci rekening sendiri.** Daftar kata (nama pemilik, nomor rekening, nama dompet) di layar Impor. Baris yang memuatnya langsung ditandai transfer.
2. **Pasangan transaksi.** Keluar dan masuk dengan nominal sama, arah berlawanan, jarak tanggal maksimal satu hari, dan sedikitnya satu sisi memuat kata kunci transfer (transfer, top up, isi saldo, tarik tunai, penarikan, pindah dana). Kedua baris diberi pairId yang sama dan internal = true.
3. **Pengecualian dari total.** internal tidak dihitung sebagai pengeluaran kecuali pengguna menyalakan "Hitung transfer antar-akun" di pengaturan.

Batas yang diakui: pasangan dengan nominal sama, arah berlawanan, dan jarak satu hari tanpa kata kunci transfer tidak dianggap transfer, supaya gaji masuk dan pembelian besar tidak saling menutup.

## 7. Gmail read-only

- Google Identity Services (https://accounts.google.com/gsi/client), model token: token akses langsung di browser, tanpa client secret, tanpa refresh token.
- Cakupan: https://www.googleapis.com/auth/gmail.readonly.
- Alur: tombol Hubungkan menghasilkan token yang disimpan di localStorage beserta masa berlakunya; tombol Tarik & urai menjalankan messages.list dengan kueri (default: subject transaksi/pembayaran/debit/kredit, newer_than:14d, bisa diubah), lalu messages.get format=full per pesan.
- Ekstraksi: bagian text/plain didahulukan; bila hanya ada text/html, tag dibuang. Hasilnya masuk ke pengurai yang sama dengan tempelan teks.
- Batas: token kedaluwarsa sekitar satu jam (hubungkan ulang), tidak ada penarikan latar belakang, tidak ada isi email yang disimpan di server mana pun.

## 8. Penyimpanan Supabase

- Skema di supabase/schema.sql: tabel transactions (id uuid, user_id, date, amount, direction, merchant, category, internal, source, raw, pair_id, created_at, updated_at) dan app_state (user_id, budgets jsonb, settings jsonb).
- RLS aktif di kedua tabel dengan policy auth.uid() = user_id. Anon key di klien hanya bisa menyentuh baris milik pengguna yang sedang login.
- Sinkron: tarik semua baris, gabung per id dengan updatedAt terbaru menang, kirim ulang; baris yang sudah tidak ada di lokal dihapus di server. Pengiriman otomatis setelah perubahan (debounce sekitar 1,2 detik), penarikan saat login.
- Tanpa VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY, aplikasi tetap jalan penuh secara lokal.

## 9. Insight (tujuan menahan pengeluaran)

src/lib/insights.ts menghasilkan paling banyak empat kartu, peringatan lebih dulu:

1. **Tempo vs bulan lalu** — pengeluaran sampai hari ke-N dibanding periode sama bulan sebelumnya. Lima belas persen lebih tinggi = peringatan; lima belas persen lebih rendah = apresiasi.
2. **Perkiraan akhir bulan** — tempo harian dikali jumlah hari.
3. **Porsi sekunder** — Belanja + Hiburan + Lain-lain dibanding total; empat puluh persen atau lebih = peringatan.
4. **Anggaran cepat habis** — kategori yang persentase pemakaian anggarannya melampaui persentase waktu berjalan lebih dari 20 poin.

## 10. Antarmuka (mobile-first)

Lima tujuan di bilah bawah: Ringkasan, Transaksi, + (catat cepat), Anggaran, Impor.

1. **Ringkasan** — pemilih bulan, total keluar, masuk, selisih, rata-rata harian, catatan transfer yang dikecualikan, kartu Perhatian (insight), peringatan anggaran, bar per kategori, lima transaksi terakhir.
2. **Transaksi** — filter Semua/Keluar/Masuk/Transfer, dikelompokkan per tanggal, ketuk untuk mengubah kategori, arah, tanda transfer, atau menghapus.
3. **Anggaran** — batas per kategori, status aman/hampir penuh/lewat, peringatan lewat batas.
4. **Impor** — tempel teks, Gmail (hubungkan, kueri, tarik & urai), rekening sendiri + deteksi transfer, aturan sumber, pratinjau bercentang, sinkron Supabase, ekspor/reset.
5. **+** — nominal, arah, kategori, catatan; tiga ketukan untuk transaksi tunai.

Prinsip tampilan: satu angka besar per layar, garis pemisah tipis, teks 13 sampai 16 piksel, target sentuh minimal 44 piksel, aman untuk env(safe-area-inset-*), mode gelap dan terang.

## 11. Cara memasang (untuk pemilik)

1. npm install, lalu npm run dev, buka http://localhost:5173.
2. **Gmail:** Google Cloud Console, aktifkan Gmail API, Credentials, Create OAuth client ID, tipe Web application, Authorized JavaScript origins http://localhost:5173. Isi VITE_GOOGLE_CLIENT_ID di .env.local, muat ulang.
3. **Supabase:** buat project, SQL editor, jalankan supabase/schema.sql. Settings, API: salin URL dan anon key ke .env.local (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY). Auth, Providers, aktifkan Email, tambahkan http://localhost:5173 di redirect URLs. Muat ulang, lalu masuk lewat layar Impor.

## 12. Risiko

| Risiko                             | Mitigasi                                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Angka diam-diam salah              | Pratinjau wajib, teks asal disimpan, transfer dicocokkan dan bisa dimatikan, baris bisa diubah atau dihapus |
| Aturan sumber salah konfigurasi    | Aturan kustom bisa dihapus; pengirim tak dikenal jatuh ke "Lainnya"                                         |
| Token Gmail bocor lewat perangkat  | Cakupan baca saja, tanpa refresh token, berlaku sekitar satu jam, bisa dicabut dari akun Google             |
| Anon key Supabase disalahgunakan   | RLS per pengguna; tanpa login tidak ada baris yang terbaca                                                  |
| Data hilang saat cache dibersihkan | Ekspor JSON + cermin Supabase                                                                               |
| Format notifikasi berubah          | Aturan per sumber berupa data, baris gagal urai dihitung dan ditampilkan                                    |

## 13. Tahapan

- **M1 (selesai):** pengurai, impor tempel, ringkasan, ledger, anggaran, input cepat, PWA, sumber dinamis, pencocokan transfer, insight.
- **M1.5 (selesai di kode, butuh kredensial pemilik):** Gmail read-only, sinkron Supabase.
- **M2:** kategori kustom, rekap mingguan, ekspor CSV, penarikan Gmail terjadwal saat aplikasi dibuka.

## 14. Yang masih terbuka

1. Bentuk notifikasi Mandiri di Gmail: teks penuh atau HTML berat.
2. Perlu kategori yang bisa ditambah sendiri atau tetap tujuh.
3. Apakah perlu beberapa akun Supabase (misalnya akun cadangan).
