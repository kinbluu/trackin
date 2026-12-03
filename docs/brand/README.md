# trackin — panduan logo

Satu halaman. Cukup untuk dipakai sendiri, bukan untuk studio.

## 1. Logonya

- **Ide:** satu lembar catatan dengan satu sudut terlipat — halaman yang selalu siap dibuka lagi. Bentuknya menandai
  apa yang aplikasi ini buat: catatan uang yang tersusun sendiri, bukan laporan bank.
- **Bentuk:** persegi 176 dengan radius 28 dan potongan sudut 84, di atas grid 256.
- **Versi:** horizontal (utama) · stacked · mark saja · ikon aplikasi.
- **Berkas:** `docs/brand/*.svg` (master, vektor) dan `public/` untuk ikon yang dipakai aplikasi. Wordmark sudah
  di-outline, jadi tidak butuh font untuk dipakai.

## 2. Ruang aman

Sisakan ruang kosong minimal **25% dari tinggi mark** di setiap sisi. Untuk lockup horizontal, ukur dari mark dan dari
ujung kanan wordmark. Tidak ada jarak tetap dalam piksel — ruang aman ikut membesar saat logo diperbesar.

## 3. Ukuran minimum

| Versi | Layar | Cetak |
| --- | --- | --- |
| Horizontal | 120 px lebar | 30 mm lebar |
| Stacked | 96 px lebar | 24 mm lebar |
| Mark saja | 24 px | 6 mm |
| Favicon | 16 px (pakai `favicon.svg`) | — |

Di bawah ukuran itu, pakai mark saja — wordmark akan jadi kabur sebelum mark-nya.

## 4. Warna

| Nama | HEX | RGB | CMYK | Dipakai untuk |
| --- | --- | --- | --- | --- |
| Biru trackin | `#3D8FEF` | 61 143 239 | 75 40 0 6 | mark, ikon, aksen |
| Biru gelap | `#1558C0` | 21 88 192 | 89 54 0 25 | teks biru di latar terang |
| Tinta | `#0A0E14` | 10 14 20 | 0 0 0 92 | wordmark, satu warna |
| Putih | `#FFFFFF` | 255 255 255 | 0 0 0 0 | reversed, di atas biru |

Pantone belum ditetapkan. Untuk cetak satu warna, pakai Tinta 100%.

**Kontras:** biru di atas putih 3,29:1 — cukup untuk grafik dan mark, **tidak** untuk teks kecil. Wordmark selalu
tinta atau putih; jangan menaruh teks kecil berwarna biru di atas putih. Tinta di atas biru 5,87:1, biru gelap di atas
putih 6,59:1.

**Pasangan yang disetujui:** biru di atas putih · biru + wordmark tinta di atas putih · putih di atas biru ·
putih di atas tinta · tinta di atas putih (satu warna).

## 5. Tipografi

- Wordmark: **Manrope Bold** (700), tracking −2%, huruf kecil semua. Manrope berlisensi SIL Open Font License.
- Detail milik sendiri: titik huruf `i` diganti kotak dengan potongan 45° di kanan atas — potongan yang sama dengan
  sudut mark. Di ukuran kecil potongan itu menyatu jadi titik biasa; di ukuran besar ia yang membedakan wordmark ini
  dari Manrope yang diketik langsung.
- Teks aplikasi: tumpukan `system-ui` yang sudah dipakai sekarang — tidak berubah.
- Studi tipografi (11 kandidat, 4 finalis): `png/type-study.png`.
- Jangan mengetik ulang "trackin" untuk membuat logo. Pakai SVG; huruf sudah di-outline, jarak sudah diatur, dan titik
  `i` sudah custom.

## 6. Jangan

- Jangan regangkan, miringkan, atau putar logo.
- Jangan ubah warna di luar tabel di atas, jangan tambah gradasi, bayangan, garis luar, atau efek.
- Jangan ubah susunan lockup atau ubah ukuran mark terhadap wordmark.
- Jangan pakai mark di atas foto ramai tanpa kotak biru atau bidang tenang di belakangnya.
- Jangan menaruh mark biru di atas latar biru muda tanpa pemisah — pakai versi tinta.

## 7. Berkas

| Berkas | Isi |
| --- | --- |
| `mark-blue.svg`, `mark-ink.svg`, `mark-white.svg` | mark saja, 256×256 |
| `lockup-horizontal-{light,dark,mono,reverse}.svg` | mark + wordmark sejajar |
| `lockup-stacked-{light,dark,mono,reverse}.svg` | mark di atas wordmark |
| `icon-rounded.svg`, `icon-square.svg`, `icon-maskable.svg` | ikon aplikasi |
| `png/` | render untuk presentasi dan pemeriksaan |
| `presentation/` | board 5 slide |

Ikon yang dipakai aplikasi ada di `public/favicon.svg`, `public/favicon.ico`, dan `public/icons/`.

## 8. Catatan

- Logo ini belum melewati pemeriksaan merek dagang. Sebelum dipakai publik, cari kemiripan di basis data merek
  (mis. DJKI di Indonesia) dan pencarian gambar terbalik.
- Mark dibuat dari bentuk geometris; tidak ada aset pihak ketiga di dalamnya selain huruf Inter yang di-outline.
