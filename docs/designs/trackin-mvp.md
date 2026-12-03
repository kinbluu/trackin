# trackin — spesifikasi MVP

- **Author:** kinbluu
- **Tanggal:** 2026-12-02 (revisi setelah jawaban pemilik)
- **Status:** usulan, menunggu persetujuan. Goldfish review belum dijalankan.
- **Ringkas:** PWA pribadi untuk satu ponsel. Trackin mengurai notifikasi Gmail atau teks tempelan, mengenali pindah dana antar-akun, mencadangkan detail transaksi ke Supabase, dan menunjukkan pola pengeluaran. Teks sumber tersimpan di ponsel.

## 1. Masalah

Pemilik tidak mau mencatat pengeluaran, tetapi butuh tahu ke mana uangnya pergi dan ingin berhenti boros. Notifikasi transaksi sudah dikirim ke Gmail oleh bank dan dompet; yang tidak ada adalah pembaca yang mengubahnya jadi angka, termasuk saat dana berpindah antar-akun sendiri.

## 2. Tujuan dan batas

**Tujuan**

1. Transaksi dari notifikasi Gmail masuk tanpa mengetik nominal atau merchant.
2. Angka bulanan bisa dipercaya: pindah dana antar-akun tidak dihitung sebagai pengeluaran.
3. Menampilkan peringatan saat pengeluaran tumbuh lebih cepat daripada periode pembanding atau anggaran kategori dipakai terlalu cepat.
4. Bisa dipakai di ponsel, dipasang ke home screen, tetap terbuka saat offline.
5. Teks sumber transaksi impor bisa dibuka di perangkat yang menyimpannya.

**Batas**

- Satu pemakai, satu ponsel, dan satu akun Supabase untuk penyimpanan lokal tersebut.
- Penguraian dengan aturan teks, bukan model bahasa.
- Tunai dianggap kecil (pemilik memakai QRIS); input manual tiga ketukan sebagai jalan keluar.

## 3. Keputusan pemilik (menggantikan asumsi)

| #   | Pertanyaan          | Jawaban                                        | Konsekuensi desain                                                                                  |
| --- | ------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A1  | Sumber email        | Mandiri tersering, harus jalan untuk bank lain | Daftar sumber berbasis data + aturan kata kunci yang bisa ditambah sendiri                          |
| A2  | Akses email         | Gmail, read-only                               | Google Identity Services dengan gmail.readonly. Impor QRIS Livin’ otomatis memakai token perpanjangan terenkripsi di Supabase |
| A3  | Porsi tunai         | Kecil, mayoritas QRIS                          | Input manual pelengkap; deteksi sumber wajib mencakup dompet, bukan hanya bank                      |
| A4  | Transfer antar-akun | Harus dikenali                                 | Pencocokan pasangan + kata kunci rekening sendiri                                                   |
| A5  | Ukuran berhasil     | Bisa menahan pengeluaran                       | Insight aktif di layar utama (tempo, proyeksi, porsi sekunder, anggaran cepat habis)                |
| A6  | Penyimpanan         | Supabase                                       | Cadangan detail transaksi dengan RLS per pengguna; teks sumber tetap di ponsel                                           |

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
- Penyimpanan lokal: trackin.v1 untuk transaksi, anggaran, dan antrean penghapusan; pengaturan memakai kunci terpisah.
- Sinkron: @supabase/supabase-js, login email (OTP/tautan ajaib), RLS auth.uid() = user_id.
- PWA: manifest.webmanifest + service worker cache-first, fallback index.html saat offline.
- Browser menghubungi Gmail saat diminta dan saat memeriksa transaksi QRIS Livin’ otomatis. Supabase menangani koneksi Gmail dan cadangan metadata transaksi.

## 5. Sumber transaksi dinamis

- src/lib/sources.ts memuat 20 sumber: Mandiri, BCA, BRI, BNI, Permata, CIMB, Jago, SeaBank, Jenius, BTPN, GoPay, OVO, DANA, ShopeePay, LinkAja, AstraPay, kartu kredit, QRIS, manual, lainnya.
- Aturan pencocokan: kata kunci panjang (lima huruf atau lebih, atau mengandung spasi) dicocokkan bebas; kata kunci pendek (dana, ovo, bca, bri, bni, jago, qris) hanya dihitung bila muncul sebagai merek berhuruf kapital, karena kata-kata itu juga kata biasa dalam bahasa Indonesia ("cek dana kamu" bukan DANA).
- Aturan kustom: pengguna menambah pasangan kata kunci ke sumber di layar Impor; aturan kustom diperiksa lebih dulu daripada daftar bawaan.
- Pengirim tak dikenal jatuh ke "Lainnya" dan bisa diperbaiki tanpa mengubah kode.

## 6. Pengenalan transfer antar-akun

Trackin memeriksa transaksi lama dan baru saat menyimpan impor, mengubah transaksi, atau menjalankan deteksi ulang. Dua baris bisa berpasangan jika nominal sama, arah berlawanan, tanggal berselisih paling lama satu hari, dan ada petunjuk transfer. Sumber harus berbeda kecuali salah satu baris juga cocok dengan kata kunci rekening sendiri.

Pasangan otomatis dibuat hanya jika kedua baris saling menjadi satu-satunya kandidat. Jika pilihan pasangan lebih dari satu, baris tetap dihitung sesuai arah aslinya. Pemilik bisa menetapkan atau membatalkan tanda transfer untuk setiap baris di layar Transaksi. Deteksi ulang mempertahankan pilihan itu.

Transfer dikecualikan dari perhitungan pengeluaran secara bawaan. Pengaturan “Hitung transfer antar-akun sebagai pengeluaran” memasukkannya kembali.

## 7. Gmail read-only

- Google Identity Services (https://accounts.google.com/gsi/client), model token: token akses langsung di browser, tanpa client secret, tanpa refresh token.
- Cakupan: https://www.googleapis.com/auth/gmail.readonly.
- Alur: tombol Hubungkan menghasilkan token yang disimpan di memori browser beserta masa berlakunya; tombol Tarik & urai menjalankan messages.list dengan kueri (default: subject transaksi/pembayaran/debit/kredit, newer_than:30d, bisa diubah). Impor manual dan otomatis membaca semua halaman hasil, lalu memakai messages.get format=full untuk pesan yang perlu dibaca.
- Ekstraksi: bagian text/plain didahulukan; bila hanya ada text/html, tag dibuang. Hasilnya masuk ke pengurai yang sama dengan tempelan teks.
- Impor manual memakai token baca sementara. Untuk impor otomatis, pemilik login ke Supabase dan memberi izin Gmail satu kali. Edge Function memeriksa akun pemilik dan menyimpan token perpanjangan terenkripsi. Google dapat meminta izin ulang jika akses dicabut atau token kedaluwarsa.
- Selama halaman terlihat, browser memeriksa kueri Gmail setiap menit. Impor otomatis menyimpan pembayaran QRIS Livin’ yang berhasil dari pengirim yang dikonfigurasi dan memakai ID email untuk mencegah pengulangan. Format lain tersedia di pratinjau impor manual. Kutipan teks sumber tetap di ponsel dan disertakan dalam ekspor JSON.

## 8. Penyimpanan Supabase

- Supabase mencadangkan ID, tanggal, nominal, arah, merchant, kategori, sumber, status dan pasangan transfer, pilihan transfer manual, serta waktu pembuatan dan perubahan. Teks sumber, anggaran, dan pengaturan berada di ponsel.
- RLS membatasi setiap operasi ke akun yang masuk. Ponsel menautkan penyimpanan lokal ke satu akun setelah tarikan pertama berhasil. Tarikan menggabungkan detail transaksi per ID dengan waktu perubahan terbaru dan mempertahankan teks sumber yang sudah ada di ponsel.
- Hapus satu transaksi dari layar Transaksi untuk mengantrekan penghapusan di Supabase. Antrean tersimpan saat offline sampai server mengonfirmasi. Reset dari Pengaturan menghapus transaksi, teks sumber, dan anggaran di ponsel. Detail yang sudah dicadangkan bisa ditarik kembali.
- Impor tempel, catat manual, ringkasan, dan anggaran tersedia tanpa Supabase. Login dan sinkronisasi memerlukan konfigurasi Supabase dan jaringan. Impor dari Gmail juga memerlukan konfigurasi Gmail dan jaringan.

## 9. Insight (tujuan menahan pengeluaran)

src/lib/insights.ts menghasilkan paling banyak empat kartu, peringatan lebih dulu:

1. **Tempo vs bulan lalu** — pengeluaran sampai hari ke-N dibandingkan dengan tanggal 1 sampai N pada bulan sebelumnya, atau sampai akhir bulan jika lebih pendek. Jika pengeluaran pembanding nol, kartu tidak tampil. Selisih 15% ke atas memicu peringatan, selisih 15% ke bawah menampilkan apresiasi.
2. **Perkiraan akhir bulan** — setelah minimal tiga hari, bagi pengeluaran dengan jumlah hari berjalan dan kalikan dengan jumlah hari kalender bulan itu.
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
| Token Gmail bocor lewat perangkat  | Cakupan baca saja. Token akses di memori browser. Token perpanjangan terenkripsi dan terbatas pada fungsi server             |
| Anon key Supabase disalahgunakan   | RLS per pengguna; tanpa login tidak ada baris yang terbaca                                                  |
| Data hilang saat cache dibersihkan | Ekspor JSON + cermin Supabase                                                                               |
| Format notifikasi berubah          | Aturan per sumber berupa data, baris gagal urai dihitung dan ditampilkan                                    |

## 13. Tahapan

- **M1 (selesai):** pengurai, impor tempel, ringkasan, ledger, anggaran, input cepat, PWA, sumber dinamis, pencocokan transfer, insight.
- **M1.5 (selesai di kode, butuh kredensial pemilik):** Gmail read-only, sinkron Supabase.
- **M2:** kategori kustom, rekap mingguan, ekspor CSV.

## 14. Yang masih terbuka

1. Bentuk notifikasi Mandiri di Gmail: teks penuh atau HTML berat.
2. Perlu kategori yang bisa ditambah sendiri atau tetap tujuh.
