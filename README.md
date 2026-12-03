# trackin

Pencatat uang pribadi yang membaca notifikasi transaksi, bukan menuntut kamu mengetik ulang.

Trackin memungut notifikasi yang sudah ada di email (QRIS, transfer bank, dompet digital), mengubahnya jadi daftar transaksi, lalu menjawab satu pertanyaan: bulan ini uang pergi ke mana, dan mana yang perlu ditahan. Datanya tinggal di ponsel; Supabase hanya cadangan opsional.

**Ini aplikasi personal: satu orang, satu ponsel.** Tidak ada akun tim, berbagi data, atau peran pengguna. Keputusan produknya mengikuti itu:

- Data lokal lebih dulu, jadi aplikasi tetap jalan saat offline atau saat Supabase belum diatur.
- Impor Gmail memakai token baca berumur pendek di browser, bukan server yang menyimpan rahasia.
- Kategori tetap tujuh; tidak ada undangan, anggota, atau ruang kerja bersama.

Alasannya sederhana: pemiliknya tidak mau mencatat, sementara hampir semua transaksi non-tunai sudah meninggalkan jejak. Aplikasi ini memungut jejak itu, bukan menambah pekerjaan baru.

## Jalan

    npm install
    npm run dev      # http://localhost:5173
    npm run build    # tsc -b && vite build
    npm run lint     # oxlint

## Yang sudah ada

- **Impor Gmail** — tarik email notifikasi dengan kueri yang bisa diatur, cakupan gmail.readonly, token berumur pendek di browser.
- **Impor tempel** — untuk notifikasi SMS, WhatsApp, atau email yang malas dihubungkan.
- **Pengurai** — nominal (Rp, rb, jt), arah masuk/keluar, merchant, tanggal, arah, sumber. Sumber dinamis: Mandiri, BCA, BRI, BNI, Permata, CIMB, Jago, SeaBank, Jenius, BTPN, GoPay, OVO, DANA, ShopeePay, LinkAja, AstraPay, kartu kredit, QRIS, plus aturan kata kunci buatan sendiri.
- **Transfer antar-akun** — pasangan dengan nominal sama, arah berlawanan, dan tanggal berdekatan bisa dikecualikan dari total. Jika ada beberapa kandidat, transaksi tetap dihitung sampai kamu menandainya sendiri.
- **Insight** — tempo belanja dibanding bulan lalu, perkiraan akhir bulan, porsi uang ke kategori sekunder, anggaran yang habis lebih cepat dari kalender.
- **Ringkasan, Anggaran, Transaksi** — angka bulanan per kategori, batas per kategori, ledger yang bisa diubah dan dihapus.
- **Input tiga ketukan** untuk transaksi tunai.
- **Supabase** — cadangan detail transaksi dengan RLS per pengguna. Teks sumber, anggaran, dan pengaturan tetap di ponsel.
- **PWA** — manifest + service worker, bisa dipasang dan dibuka offline.

## Sambungkan Gmail

1. Google Cloud Console: aktifkan **Gmail API**.
2. Credentials, Create credentials, OAuth client ID, tipe **Web application**.
3. Authorized JavaScript origins: http://localhost:5173 (tambahkan juga domain produksimu nanti).
4. Isi .env.local:

       VITE_GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com

5. Muat ulang aplikasi, buka layar Impor, tekan Hubungkan lalu Tarik & urai.

Impor manual memakai token baca sementara. Untuk menyambungkan Gmail sekali dan menarik transaksi otomatis saat Trackin terbuka, aktifkan langkah tambahan di bawah.

### Impor QRIS Livin’ otomatis

1. Di Supabase SQL Editor, jalankan isi [gmail-connection.sql](supabase/gmail-connection.sql). Tabel ini menyimpan token perpanjangan terenkripsi dan hanya bisa diakses Edge Function.
2. Di Edge Function Secrets, isi variabel berikut. Gunakan akun Gmail yang sama untuk login Supabase dan memberi izin Gmail.

   | Secret | Nilai |
   | --- | --- |
   | `TRACKIN_APP_ORIGIN` | Alamat HTTPS Trackin, tanpa slash di akhir |
   | `TRACKIN_GMAIL_OWNER_EMAIL` | Email pribadi pemilik |
   | `TRACKIN_GOOGLE_CLIENT_ID` | Client ID yang sama dengan `VITE_GOOGLE_CLIENT_ID` |
   | `TRACKIN_GOOGLE_CLIENT_SECRET` | Client Secret dari Google Cloud |
   | `TRACKIN_GMAIL_TOKEN_KEY` | Kunci acak dari `openssl rand -base64 32` |

3. Deploy fungsi dari root repo dengan `supabase functions deploy gmail-connection --project-ref PROJECT_REF`. Fungsi memverifikasi JWT dan email pemilik sendiri. Jalankan ulang [schema.sql](supabase/schema.sql) jika skema transaksi belum punya kolom jam.
4. Di Google Cloud, pakai **Authorized JavaScript origins** yang sama dengan `TRACKIN_APP_ORIGIN`. Dengan status **External → Testing**, Google mengakhiri token Gmail setelah tujuh hari. Pindahkan ke **In production** sesuai persyaratan Google agar batas tujuh hari tersebut tidak berlaku. Jika Google tidak mengeluarkan token perpanjangan karena pernah memberi izin lewat impor manual, cabut akses lama Trackin di pengaturan Akun Google, lalu sambungkan ulang. [Masa berlaku token OAuth](https://developers.google.com/identity/protocols/oauth2#expiration)
5. Deploy frontend terbaru. Masuk ke Supabase di Trackin, lalu buka **Impor → Gmail → Hubungkan impor otomatis** dan pilih Gmail yang sama. Trackin memeriksa notifikasi QRIS Livin’ setelah tersambung dan setiap menit selama halaman terlihat. Impor otomatis dan **Tarik & urai** memeriksa semua halaman hasil Gmail. Kueri bawaan mencakup satu tahun terakhir (`newer_than:1y`) dan bisa diubah di layar Impor. Pengaturan yang masih menggunakan kueri bawaan 14 atau 30 hari otomatis memakai rentang baru. Sumber otomatis memakai pengirim domain `bankmandiri.co.id`. Jika alamat yang benar berbeda, set `VITE_GMAIL_AUTO_SENDER` ke alamat tersebut di hosting lalu build ulang.

Browser memproses isi email. Supabase menyimpan metadata transaksi dan token perpanjangan terenkripsi. Untuk email selain QRIS Livin’, gunakan **Tarik & urai**.

## Sambungkan Supabase

1. Buat project di supabase.com.
2. SQL editor: jalankan isi supabase/schema.sql. Untuk project lama, gunakan klien terbaru saat mengulang skema. Skema ini menghapus kolom teks sumber dan tabel cadangan anggaran serta pengaturan lama di Supabase. Ekspor JSON dari ponsel terlebih dahulu jika perlu menyimpan salinan lokal.
3. Settings, API: salin Project URL dan anon key ke .env.local:

       VITE_SUPABASE_URL=https://xxxx.supabase.co
       VITE_SUPABASE_ANON_KEY=eyJhbGciOi...

4. Authentication, Providers: aktifkan Email (tautan ajaib). Tambahkan http://localhost:5173 ke Site URL / redirect URLs.
5. Muat ulang, buka layar Impor, masuk dengan emailmu.

Row Level Security aktif: anon key hanya bisa membaca dan menulis baris milik pengguna yang sedang login.

## Yang belum ada

- Kategori kustom (sekarang tujuh kategori tetap).
- Rekap mingguan dan ekspor CSV.
- Impor otomatis ketika Trackin tertutup.

## Dokumen

- [docs/designs/trackin-mvp.md](docs/designs/trackin-mvp.md), spesifikasi MVP.
- [docs/briefs/2026-12-02-trackin-concepts.md](docs/briefs/2026-12-02-trackin-concepts.md), brief konsep dan keputusan.
- [docs/brand/README.md](docs/brand/README.md), logo, warna, dan aturan pemakaian.
