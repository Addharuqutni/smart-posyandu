# Smart Posyandu

Aplikasi web PWA (*Progressive Web App*) untuk pencatatan posyandu dan pemantauan tumbuh kembang balita. Dirancang agar kader posyandu tetap bisa mencatat data saat tidak ada sinyal (luring) dan otomatis tersinkronkan saat tersambung internet.

---

## Tangkapan Layar

Data pada gambar berikut adalah **data contoh**, bukan data warga.

![Kanal publik: jadwal posyandu, layanan, dan pengumuman desa](docs/screenshot/kanal-publik.png)

**Kanal publik** — jadwal, layanan, dan pengumuman yang bisa dibuka warga tanpa login.

![Halaman Cek Perkembangan Anak dengan penjelasan status gizi, grafik berat badan, dan riwayat kunjungan beserta LiLA](docs/screenshot/cek-anak.png)

**Cek Perkembangan Anak** — pemantauan berat, tinggi, lingkar kepala, LiLA, grafik pertumbuhan, dan keterangan gizi anak dalam bahasa sehari-hari untuk orang tua/wali.

![Halaman masuk petugas dengan form username dan kata sandi](docs/screenshot/masuk.png)

**Masuk petugas** — akses kader, nakes, dan admin desa.

![Daftar balita kader lintas posyandu dengan ringkasan, filter posyandu, dan status gizi](docs/screenshot/beranda-kader.png)

**Beranda kader** — daftar balita se-desa dengan saringan Posyandu, indikator yang sudah diukur, dan status gizi terakhir.

![Layar Data Balita admin dengan kartu Impor e-PPGBM dan tabel balita terdaftar se-desa](docs/screenshot/balita-admin.png)

**Data Balita & Impor e-PPGBM** — admin desa langsung melihat seluruh balita terdaftar se-desa serta dapat mengunggah berkas Excel/CSV e-PPGBM bulanan dengan pencocokan otomatis tanpa menggandakan.

![Rekap bulanan admin dengan sebaran status gizi WHO 2006](docs/screenshot/rekap-admin.png)

**Rekap admin** — ringkasan kunjungan bulanan, sebaran status gizi tiga indikator WHO 2006 (BB/U, TB/U, BB/TB), dan ekspor CSV 28 kolom e-PPGBM.

---

## Fitur Aplikasi

Fitur disesuaikan dengan peran pengguna:

### 1. Kader Posyandu
- **Daftar & Pencarian Balita:** Menampilkan data balita lintas Posyandu se-desa (kader tidak lagi terikat satu Posyandu, tersedia saringan Posyandu) dengan status gizi terkini (BB/U WHO 2006 / status lama) dan indikator balita yang sudah/belum diukur bulan ini.
- **Pencatatan Kunjungan & Pengukuran:** Input berat badan, tinggi badan, lingkar kepala, LiLA (lingkar lengan atas, 8–30 cm), cara ukur (terlentang/berdiri), status kehadiran, catatan khusus, serta pemeriksaan & program (**KPSP**, **Kelas Ibu Balita**, dan **MBG**). Mendukung penyimpanan draf otomatis.
- **Pendaftaran Balita Baru:** Mendaftarkan balita (termasuk berat lahir dan panjang lahir) beserta data wali/orang tua (termasuk RT/RW) ke Posyandu tujuan secara langsung dari tablet kader saat di lapangan.
- **Grafik Tumbuh Kembang & Riwayat:** Melihat kurva pertumbuhan berat/umur (KMS) berbasis SVG murni yang ringan, riwayat kunjungan bulanan balita (termasuk LiLA dan status BB/U), serta tabel pemeriksaan & program (KPSP, Kelas Ibu Balita, MBG). Dapat diakses langsung lewat `/app/riwayat/<id-balita>`.
- **Mode Luring & Sinkronisasi Otomatis:** Pencatatan tetap berjalan tanpa jaringan internet; data otomatis terkirim begitu kembali online dengan indikator antrean sinkronisasi.

### 2. Petugas Kesehatan / Bidan (Nakes)
- **Validasi Pengukuran:** Peninjauan hasil pengukuran kader (berat, tinggi, LiLA) sebelum disahkan secara tunggal maupun massal. Validasi otomatis menghitung z-skor **WHO 2006** untuk tiga indikator (**BB/U**, **TB/U**, **BB/TB**) serta status naik berat badan (`T`/`N`/`B`) di server (baris hasil impor e-PPGBM tetap memakai status bawaan berkas).
- **Pemberian Tindak Lanjut:** Catatan rujukan atau intervensi untuk balita dengan status gizi berisiko (kurang/gizi buruk/stunting).

### 3. Admin Desa
- **Kelola Data Balita & Impor e-PPGBM:** Tambah, perbarui, dan nonaktifkan data master balita se-desa (daftar langsung tampil penuh tanpa harus memilih Posyandu lebih dulu), serta unggah berkas **e-PPGBM** (`.xlsx`, `.xls`, `.csv`) dengan pratinjau sebelum simpan dan pencocokan balita tanpa menggandakan.
- **Laporan & Rekap Bulanan:** Rekapitulasi cakupan posyandu, sebaran status gizi tiga indikator WHO 2006 (**BB/U**, **TB/U**, **BB/TB**) plus indikator persen median lama, dan ekspor **CSV 28 kolom format e-PPGBM**.
- **Manajemen Akun:** Pengelolaan akun pengguna (kader, nakes, admin) tanpa mewajibkan pemilihan satu Posyandu.
- **Pencadangan & Pemulihan Basis Data:** Unduh cadangan berkala, pulihkan data, dan pantau status cadangan langsung dari antarmuka.
- **Kelola Konten Kanal Publik:** Menulis jadwal, informasi layanan, pengumuman desa, dan materi edukasi yang tayang ke warga.

### 4. Kanal Publik (tanpa login)
- **Jadwal Posyandu:** Jadwal terdekat per dusun, hanya yang sudah disetujui petugas kesehatan.
- **Pengumuman & Layanan:** Pemberitahuan resmi desa dan daftar layanan yang tersedia.
- **Edukasi & Pencegahan:** Materi gizi dan kesehatan, termasuk artikel tarikan dari KodeNara.
- **Tampilan Portal Desa:** Header satu bar hijau pine berisi identitas desa, tautan portal, dan tombol "Masuk Petugas" (di layar <760 px tombol pindah ke footer); pita **Sekilas Info** berisi jadwal terdekat dari API. Semua tanggal dan jadwal diambil dari data yang sudah disetujui — tidak ada teks hardcoded.
- **Widget Aksesibilitas:** Tombol bulat di tepi kanan (kanan-bawah di ponsel) membuka panel berisi Kontras, Mode Gelap, Perbesar/Standar/Perkecil Font, Stabilo, Garis Panduan, dan Reset. Pilihan tersimpan di perangkat dan diterapkan sebelum halaman digambar, jadi tema tidak berkedip saat dimuat ulang.

### 5. Cek Perkembangan Anak (wali, tanpa akun)
- **Riwayat Anak:** Orang tua/wali melihat riwayat pengukuran anaknya dengan mencocokkan nama lengkap + NIK anak **dan tanggal lahir** (dipilih lewat dropdown Hari, Bulan, Tahun) — hanya kunjungan yang sudah divalidasi nakes yang tampil.
- **Sesi Terbatas:** Sesi baca 30 menit, cookie terpisah dari sesi petugas, dan hanya satu balita per sesi.
- **Riwayat Visual:** Kartu identitas, banner penjelasan status gizi dalam bahasa sehari-hari beserta tren kenaikan/penurunan berat, empat angka ringkasan (kunjungan, berat, tinggi, status gizi), grafik berat badan interaktif, serta riwayat kunjungan lengkap (termasuk lingkar kepala dan **LiLA**) yang berubah menjadi kartu 2×2 di ponsel.

### 6. Fitur Umum & Keamanan
- **Log Aktivitas:** Catatan audit masuk, keluar, percobaan gagal, dan perubahan data — hanya untuk admin desa.
- **Privasi Data:** Enkripsi NIK serta proteksi sesi berbasis cookie `HttpOnly` (`SameSite=Strict`).

---

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS v4, grafik SVG murni, IndexedDB (Dexie/PWA)
- **Backend:** Node.js (>=20), Express.js, SheetJS (`xlsx` untuk impor e-PPGBM)
- **Database:** PostgreSQL (>=14)
- **Keamanan:** Argon2 (password hash), AES-GCM (enkripsi data sensitif), Helmet

---

## Setup & Menjalankan

### Kebutuhan
- Node.js versi 20+
- PostgreSQL versi 14+

### Langkah Cepat

1. **Pasang Dependensi**
   ```bash
   npm run siapkan
   ```

2. **Atur Environment**
   ```bash
   cp .env.contoh .env
   # Sesuaikan DATABASE_URL, KUNCI_RAHASIA, dan VITE_API
   ```

3. **Inisialisasi Database & Buat Admin**
   ```bash
   createdb posyandu
   npm run migrasi
   npm run buat-admin -- admin_desa "Nama Admin"
   ```

4. **Jalankan Aplikasi**
   ```bash
   npm run dev:server   # terminal 1 — API di http://127.0.0.1:3000
   npm run dev:klien    # terminal 2 — antarmuka di http://127.0.0.1:5173
   ```
   Buka `http://127.0.0.1:5173` di peramban. Klien meneruskan panggilan `/api`
   ke server lewat proksi Vite, jadi cukup satu alamat yang dibuka.

---

## Perintah Bantuan

```bash
npm run impor:eppgbm            # Impor KETENGER OKT.xls + NOV.xlsx (admin desa bisa unggah via layar Balita)
npm run demo                    # Isi 3.000 balita + 16 konten kanal publik untuk pengujian
npm run demo:hapus              # Bersihkan data demo (konten buatan sendiri tetap utuh)
npm run uji                     # Jalankan unit test (klien & server)
npm run cadangan                # Buat file cadangan database
npm run konten:kodenara         # Tarik artikel tips KodeNara sekarang
npm run konten:kodenara:bersih  # Buang artikel hasil tarikan
npm run cek:jenis               # Cek tipe TypeScript bertahap
npm run pratinjau               # Sajikan hasil bangun produksi (dist) di 4173
npm run periksa:produksi        # Preflight konfigurasi produksi (hanya membaca)
```

---

## Dokumentasi Teknis

Panduan mendalam ada di folder `docs/`:
- `docs/PANDUAN-PEMAKAI.md` — Panduan alur operasional bagi kader, nakes, admin desa, dan wali.
- `docs/PANDUAN-PENGGUNA-WEBSITE-POSYANDU.pdf` — Panduan pengguna siap cetak (berformat PDF).
- `docs/PANDUAN-PENGEMBANG.md` — Petunjuk pengembangan, struktur kode, dan produksi.
- `docs/ARSITEKTUR.md` — Desain sistem, skema data, status gizi WHO 2006 / e-PPGBM, dan keamanan.
- `docs/API.md` — Referensi seluruh 52 endpoint, autentikasi, impor e-PPGBM, dan balasan galat.
- `docs/PANDUAN-GO-LIVE.md` — Runbook eksekusi go-live produksi VPS (env, systemd, data awal, smoke test).
- `docs/PANDUAN-TLS.md` — Blok Nginx HTTPS, cache aset, cookie `Secure`, preflight produksi.
- `docs/VALIDASI-KLINIS.md` — Lembar keputusan nakes (menunggu tanda tangan).
- `docs/LAPORAN-PROYEK-SMART-POSYANDU.pdf` — Laporan teknis & dokumentasi proyek lengkap (berformat PDF).
- `docs/PANDUAN-PENGEMBANG.md` §9 — Aturan kanal publik, widget aksesibilitas, dan gerak (reveal, reduced-motion).
