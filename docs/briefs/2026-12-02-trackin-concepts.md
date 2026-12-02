# trackin — catatan uang otomatis dari email

- **Author:** kinbluu
- **Date:** 2026-12-02
- **Status:** jawaban pemilik sudah masuk; spesifikasi disesuaikan. Goldfish review belum dijalankan.

## Overview

Aplikasi pribadi untuk satu pemakai: pemiliknya. Masalahnya bukan "tidak punya alat", tapi "tidak mau mencatat". Setiap transaksi non-tunai sudah meninggalkan jejak berupa email notifikasi. trackin mengambil jejak itu, mengubahnya jadi daftar transaksi, lalu menjawab satu pertanyaan: bulan ini uang pergi ke mana, dan mana yang perlu ditahan.

## Jawaban pemilik (2026-12-02)

1. **Sumber transaksi:** Mandiri paling sering, tapi harus jalan untuk bank dan dompet lain. Tidak boleh ada aturan yang dikunci ke satu bank.
2. **Akses email:** Gmail, cakupan baca saja (read-only).
3. **Tunai:** kecil, karena pemilik hampir selalu pakai QRIS. Input manual cukup sebagai jalan keluar, bukan alur utama.
4. **Transfer antar-akun:** harus dikenali otomatis supaya tidak dihitung dua kali.
5. **Ukuran berhasil:** bisa menahan pengeluaran dan sadar saat mulai boros, bukan sekadar laporan bulanan.
6. **Penyimpanan:** mutasi disimpan di Supabase, bukan hanya di perangkat.

## Analysis

**Kontradiksi utama, masih ada tapi mengecil.** Pemilik tidak mau mencatat, dan transaksi tanpa email hanya bisa masuk lewat tangan. Dengan jawaban nomor 3, lubangnya kecil karena QRIS hampir selalu menghasilkan notifikasi. Yang tersisa: tarik tunai dan jajan pasar. Input manual dibuat tiga ketukan dan tidak dipaksa muncul di alur utama.

**QRIS adalah sumber yang paling sering, bukan bank.** Notifikasi QRIS biasanya datang dari dompet atau aplikasi bank pengirim, bukan dari merchant. Artinya kata kunci sumber harus mencakup dompet (GoPay, OVO, DANA, ShopeePay) dan akun bank sekaligus, dan satu transaksi bisa terlihat dari dua sisi. Ini alasan penanda sumber dibuat berbasis data dan bisa ditambah sendiri, bukan daftar tetap di dalam kode pengurai.

**Nomor 4 menyentuh hal yang lebih dalam dari kosmetik.** Top-up dompet dari rekening muncul dua kali: sekali sebagai keluar dari Mandiri, sekali sebagai masuk di GoPay. Kalau dua-duanya dihitung, pengeluaran bulanan bisa membengkak puluhan persen, dan kepercayaan pada angka hilang sekali saja sudah cukup untuk membuat aplikasi ditinggalkan. Karena itu pencocokan pasangan transaksi (nominal sama, arah berlawanan, jarak satu hari, ada kata kunci transfer) dikerjakan di mesin, bukan diserahkan ke disiplin pemilik.

**Nomor 5 mengubah bentuk keluaran.** Kalau tujuan akhirnya menahan pengeluaran, ringkasan pasif tidak cukup. Yang dibutuhkan peringatan yang datang sebelum uang habis: tempo belanja dibanding periode yang sama bulan lalu, perkiraan akhir bulan, porsi uang ke kategori sekunder, dan anggaran yang habis lebih cepat dari kalender. Empat hal itu yang sekarang muncul di layar utama di bawah angka besar.

**Nomor 1 dan 6 menambah permukaan risiko, bukan hanya fitur.** Sumber dinamis berarti aturan pengurai menjadi data yang bisa salah dikonfigurasi. Supabase berarti data keuangan pindah keluar dari perangkat, dan anon key ada di klien. Mitigasi: sumber tak dikenal jatuh ke "Lainnya" dan bisa diperbaiki lewat aturan kata kunci; Supabase memakai RLS per pengguna dan login email, sehingga kunci publik tidak bisa membaca data orang lain; aplikasi tetap bisa dipakai tanpa Supabase, jadi kalau sinkron bermasalah pencatatan tidak berhenti.

**Biaya.** Tidak ada model bahasa per transaksi. Penguraian tetap aturan teks: bisa diaudit, gratis, dan salahnya kelihatan di aturan mana. Panggilan jaringan hanya ke Gmail (saat diminta) dan Supabase (saat menyimpan).

## Goals vs. Non-Goals

**In-scope:**

- Impor dari teks tempelan dan dari Gmail (read-only, kueri bisa diatur).
- Sumber transaksi dinamis: 20 sumber bawaan, kata kunci sendiri bisa ditambah.
- Pengenalan transfer antar-akun: kata kunci rekening sendiri, pencocokan pasangan, pengecualian dari total.
- Insight pengeluaran: tempo vs bulan lalu, perkiraan akhir bulan, porsi sekunder, anggaran yang cepat habis.
- Penyimpanan perangkat + Supabase (opsional, login email).
- Anggaran per kategori, ledger yang bisa diubah, input tunai tiga ketukan, ekspor JSON.
- PWA mobile-first, jalan offline setelah dibuka sekali.

**Out-of-scope:**

- Multi-user, berbagi data, keluarga.
- Rekonsiliasi rekening koran (PDF), OCR struk, screenshot.
- Utang, investasi, aset, perencanaan pensiun.
- Nasihat keuangan otomatis.

## Alternatives Weighed

- **Akses Gmail lewat server (OAuth code + client secret).** Ditolak: butuh hosting dan menyimpan rahasia klien untuk satu pengguna. Dipakai model token Google Identity Services di browser, tanpa rahasia klien.
- **Hanya Supabase tanpa mode lokal.** Ditolak: aplikasi mati saat offline atau saat kunci salah. Sekarang lokal dulu, sinkron menyusul.
- **Deteksi transfer pakai aturan nominal saja.** Ditolak: gaji masuk dan pembelian besar bisa punya nominal sama. Pencocokan butuh arah berlawanan, jarak tanggal, dan kata kunci.

## Key Decisions & Staging

1. Pengurai memakai aturan kata kunci per sumber; daftar sumber adalah data di src/lib/sources.ts, bukan kode bercabang per bank.
2. Transfer antar-akun dicocokkan berpasangan lalu dikeluarkan dari total; bisa dimatikan di pengaturan.
3. Lokal dulu, Supabase sebagai cermin (last-write-wins per baris lewat updatedAt).
4. Gmail memakai token berumur pendek (sekitar satu jam), tanpa refresh token yang disimpan.
5. Insight dihitung dari data yang sama dengan ringkasan, bukan angka terpisah yang bisa berbeda.

## Masih terbuka

- Apakah notifikasi Mandiri yang masuk ke Gmail berbentuk teks penuh atau HTML berat (mempengaruhi hasil ekstraksi).
- Apakah perlu kategori kustom (sekarang tujuh kategori tetap).
- Apakah Supabase dipakai dari satu akun saja atau perlu akun cadangan.
