# trackin

Pencatat uang pribadi yang membaca notifikasi transaksi, bukan menuntut kamu mengetik ulang. Satu pemakai di satu ponsel. Supabase opsional untuk mencadangkan detail transaksi.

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

Token akses berlaku sekitar satu jam, hanya untuk membaca, dan tidak disimpan di perangkat ini: setelah memuat ulang, hubungkan lagi.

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
- Penarikan Gmail terjadwal otomatis saat aplikasi dibuka.

## Dokumen

- docs/designs/trackin-mvp.md, spesifikasi MVP.
- docs/briefs/2026-12-02-trackin-concepts.md, brief konsep dan keputusan.
