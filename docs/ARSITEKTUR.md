# Arsitektur Aplikasi — Smart Posyandu (MVP)

**Versi:** 1.0 — disusun untuk tenggat 30 November 2026
**Acuan:** `PRD.md` (lingkup), `AGENTS.md` (aturan), `database/schema.sql` (data)

Dokumen ini menjelaskan **bagaimana** sistem dibangun: susunan komponen, aliran data,
dan bentuk antarmuka antar komponen. Untuk penjelasan **mengapa** tiap keputusan diambil,
lihat `dokumen/Desain Sistem Inti ... .docx` Bagian 3 dan 4.

---

## 1. Gambaran

Dua bagian yang berjalan terpisah dan jarang saling bicara:

```
┌──────────────────── TABLET (PWA) ────────────────────┐
│                                                       │
│  Antarmuka  ←  Logika tampilan  ←  Penyimpanan lokal  │
│                                      (IndexedDB)      │
│                          ↑                            │
│                     Mesin sinkron                     │
│                          ↓                            │
│                   Layanan jaringan                    │
└───────────────────────────┬───────────────────────────┘
                            │  HTTP + JSON, hanya saat ada koneksi
                            ▼
┌──────────────────── SERVER (VPS Jakarta) ─────────────┐
│  API  →  Logika (status gizi, validasi)  →  PostgreSQL │
│  Pekerja bulanan: cadangan 02.00 WIB + verifikasi      │
└───────────────────────────────────────────────────────┘
```

Bagian tablet **tidak pernah menunggu** bagian server untuk menyimpan atau menampilkan
data. Ini inti dari desain offline-first.

Selain tablet, SPA yang sama melayani dua permukaan tanpa login: `/publik`
(kanal warga) dan `/cek-anak` (wali balita). Keduanya memanggil API yang sama,
memakai sesi wali terpisah dari sesi petugas, dan tidak menulis IndexedDB kader.

## 2. Susunan direktori

```
server/
  src/
    routes/         -- endpoint HTTP
    domain/         -- aturan usaha + repositori (log audit otomatis)
      status_gizi.js
      sinkron.js
      repositori.js
    db/             -- pool, migrasi, data demo
    domain/         -- cookie sesi, sandi pemulihan, enkripsi
    middleware/     -- cookie sesi dan peran
    jobs/           -- pencadangan bulanan, jadwal akhir bulan 02.00 WIB, verifikasi, retensi
    jobs/kodenara.js -- tarik artikel tips KodeNara 03.00 WIB (lihat 4.4)
  tests/            -- node --test
klien/
  src/
    antarmuka/      -- halaman dan komponen
    logika/         -- mesin sinkron, draf formulir
    penyimpanan/    -- IndexedDB (Dexie), antrean sinkron
    jaringan/       -- permintaan HTTP, cookie sesi, ulang coba
database/
  schema.sql
  migrasi/
```

Satu aturan: `routes/` tidak boleh menyentuh SQL, dan `klien/` tidak boleh
menyentuh HTTP dari dalam `logika/`. Ini bukan soal kemurnian — ini supaya aturan
usaha bisa diuji tanpa menjalankan server.

## 3. Tablet

### 3.1 Penyimpanan lokal sebagai sumber kebenaran

IndexedDB menyimpan salinan **seluruh** data yang boleh dilihat kader: balita, kunjungan,
pengukuran, tindak lanjut. Bukan cache — ini yang ditampilkan ke layar.

Konsekuensinya: tidak ada "memuat dari server" di jalur utama. Layar daftar balita membaca
IndexedDB, bukan jaringan.

### 3.2 Antrean sinkron

Setiap perubahan ditulis ke IndexedDB **dan** ke `antrean_sinkron` dalam satu transaksi.
Bila salah satu gagal, keduanya batal.

Struktur antrean:

| Kolom | Tipe | Keterangan |
|-------|------|------------|
| `id` | UUID | Kunci antrean |
| `nama_tabel` | TEXT | Tabel tujuan |
| `id_baris` | UUID | Baris yang diubah |
| `aksi` | TEXT | `buat`, `ubah`, `hapus` |
| `muatan` | JSONB | Isi perubahan |
| `versi` | INTEGER | Menaik pada setiap suntingan |
| `status` | TEXT | `menunggu`, `terkirim`, `gagal` |
| `jumlah_coba` | INTEGER | Berapa kali dicoba |
| `pesan_gagal` | TEXT | Keterangan gagal terakhir |
| `dibuat_pada` | TIMESTAMPTZ | Waktu masuk antrean |

### 3.3 Mesin sinkron

Berjalan otomatis, bukan menunggu kader menekan tombol:

1. Saat aplikasi dibuka.
2. Saat perangkat mendeteksi koneksi kembali.
3. Setiap beberapa menit selama aplikasi terbuka.
4. Setelah setiap penyimpanan.

Urutan pengiriman:

```
1. Kirim antrean ke server (POST /sinkron)
2. Terima balasan: id yang berhasil, id yang ditolak, versi terbaru
3. Tandai antrean terkirim; buang dari antrean
4. Tarik pembaruan server (GET /sinkron?sejak=<waktu>)
5. Terapkan pembaruan ke IndexedDB
```

Kegagalan karena tidak ada koneksi **tidak** menaikkan `jumlah_coba` — tidak ada gunanya
menghitung kegagalan yang wajar. Kegagalan karena server menolak yang dihitung.

### 3.4 Penyiapan awal

Tablet baru belum punya salinan balita. Bila langsung dipakai, kader akan membuat balita
kembar dengan yang sudah ada.

Karena itu: aplikasi menyimpan penanda `sudah_disiapkan`. Bila belum, layar menampilkan
"Perangkat perlu disiapkan di kantor desa" dan **menolak membuka halaman pencatatan**.
Penyiapan = masuk + unduh salinan balita aktif Posyandu.

## 4. Server

### 4.1 Lapisan

| Lapisan | Tanggung jawab | Boleh melakukan |
|---------|----------------|-----------------|
| `routes/` | Terima permintaan, periksa token dan peran | Panggil `domain/` dan `db/` |
| `domain/` | Aturan usaha: status gizi, validasi, sinkronisasi, enkripsi | Panggil `db/` |
| `db/` | Pool PostgreSQL, migrasi, data demo; `repositori.js` mencatat log audit otomatis | SQL |
| `middleware/` | Baca token dari cookie `posyandu_sesi` (HttpOnly), pasang `minta.pengguna` | Baca `sesi_login` |
| `jobs/` | Pencadangan akhir bulan 02.00 WIB, verifikasi hasil, retensi, drill pemulihan | `db/`, `domain/rahasia` |

Log audit ditulis di `domain/repositori.js`, bukan di tiap endpoint. Kalau ditulis di
endpoint, satu endpoint yang lupa mencatat akan membuat lubang pada audit.

### 4.2 Antarmuka sinkronisasi

**Kirim — `POST /sinkron`**

```json
{
  "id_perangkat": "tablet-01",
  "perubahan": [
    {
      "nama_tabel": "pengukuran",
      "id_baris": "8f2c...",
      "aksi": "buat",
      "versi": 1,
      "terjadi_pada": "2026-11-20T03:12:00Z",
      "muatan": { "kunjungan_id": "a91b...", "berat_kg": 9.4, "tinggi_cm": 72.5 }
    }
  ]
}
```

Balasan:

```json
{
  "diterima": ["8f2c..."],
  "ditolak": [
    { "id_baris": "c30d...", "alasan": "waktu_lewat_masa_depan" }
  ],
  "waktu_server": "2026-11-20T03:14:22Z"
}
```

`waktu_server` dikembalikan agar tablet bisa menghitung selisih jamnya — ini penanganan
jam tablet yang melenceng (lihat Bagian 6.2).

**Tarik — `GET /sinkron?sejak=<kursor>&batas=500`**

Mengembalikan perubahan sejak kursor itu, dibatasi per halaman.

Kursor berbentuk `"<iso>|<nama_tabel>|<id>"`, bukan waktu saja. Alasannya: satu
transaksi bisa menyisipkan beberapa baris dengan `diperbarui_pada` identik, dan
kursor berbasis waktu (`> waktu`) akan melewati baris sisanya. Urutan halaman
global: `diperbarui_pada`, lalu `nama_tabel`, lalu `id`.

Selesai ditandai `berikutnya: null` pada halaman kosong; setiap halaman berisi
data menyertakan kursor, termasuk halaman terakhir. Ini mencegah halaman terakhir
diunduh ulang pada setiap sinkronisasi. Logika kursor ada di
`server/src/domain/kursor.js` dan diuji di `server/tests/kursor.test.js`.

### 4.3 Penyelesaian benturan

Aturan: **perubahan terakhir menang**, berdasar `terjadi_pada`.

```
server terima perubahan dengan versi V
  jika tidak ada baris → terima
  jika ada:
      jika terjadi_pada masuk > terjadi_pada tersimpan → terima, simpan nilai lama ke audit
      selain itu → tolak, kembalikan versi tersimpan
```

Log audit menyimpan `nilai_lama`, jadi keputusan otomatis ini bisa ditelusuri dan dibalik.

### 4.4 Status gizi

Dihitung di server saat pengukuran diterima, lalu dikirim balik ke tablet.

Alasan: rumus dan acuan bisa berubah. Bila rumus ada di tablet, perubahan mengharuskan
pembaruan aplikasi. Dengan menghitung di server, mengganti acuan tidak menyentuh klien.

MVP memakai **persen median BB/U** (PRD Bagian 7.1). Kolom z-skor tetap ada di skema,
dibiarkan kosong. Bentuknya:

```
persen_median = berat_kg / median_berat_umur(usia_bulan, jenis_kelamin) × 100
```

Acuan yang dipakai dicatat pada kolom `sumber_status`, agar bila acuan berubah,
riwayat lama tetap bisa dijelaskan.

Klasifikasi mengikuti KMS kertas yang sudah kader kenal:

| Persen median | Status |
|---------------|--------|
| ≥ 80% | Gizi baik |
| 70–80% | Gizi kurang |
| 60–70% | Gizi buruk |
| < 60% | Gizi buruk (berat) |

Nilai batas dan acuan disimpan di tabel `acuan_berat_umur`, **bukan** ditulis di kode.
Bila ada koreksi, cukup ubah data.

### 4.5 Indeks untuk sinkronisasi

`GET /sinkron` membaca per halaman dengan `WHERE diperbarui_pada >= $1 ORDER BY
diperbarui_pada, id LIMIT n` pada keenam tabel sinkron. Indeks `(diperbarui_pada,
id)` dibuat oleh `database/migrasi/002_indeks_sinkron.sql`.

Tanpa indeks itu PostgreSQL memindai tabel penuh lalu menyortir setiap halaman.
Terukur pada 87.000 kunjungan: 173 ms per halaman menjadi 0,16 ms. Pada data
pilot (puluhan balita) bedanya tidak terasa; pada data uji 3000 balita, tarikan
awal turun dari sekitar 2 menit menjadi sekitar 20 detik.

### 4.6 Konten dari luar (KodeNara)

`jobs/kodenara.js` menarik artikel dari `kodenara.id/insight/public/category/tips`
ke tabel `konten_publik` sebagai baris `jenis = 'edukasi'`. Penjadwalan berjalan
di dalam proses server, tiap hari pukul 03.00 WIB (satu jam setelah pencadangan,
supaya keduanya tidak berebut koneksi).

**KodeNara tidak menyediakan API maupun feed.** Semua `/api`, `/feed`,
`/rss.xml`, `/wp-json` menjawab 404 atau 403. Satu-satunya jalan adalah membaca
HTML halaman kategori, jadi modul ini adalah **scraper**, bukan integrasi resmi.

Prinsip yang dipegang:

| Keadaan | Perilaku |
|---------|----------|
| Struktur HTML berubah | `parseDaftar` mengembalikan daftar kosong; konten lama tetap tayang |
| Halaman 1 gagal diambil | Putaran dibatalkan, tidak ada yang ditulis |
| Halaman lanjutan gagal | Berhenti di situ, yang sudah terkumpul tetap disimpan |
| Artikel diperbarui di sumber | Baris yang sama diperbarui (`ON CONFLICT (id) DO UPDATE`) |

Id baris diturunkan dari hash URL (`idDari`), sehingga tarikan ulang bersifat
idempoten: menjalankan sepuluh kali tetap menghasilkan jumlah baris yang sama.
Baris tarikan ditandai `kategori = 'kodenara-tips'`; `hapusSemua()` hanya
menghapus baris dengan penanda itu, konten buatan admin tidak tersentuh.

Kolom `sumber_url` (migrasi `008_sumber_url.sql`) menyimpan tautan aslinya.
Kanal publik memakainya untuk menampilkan cuplikan 240 karakter + tautan
"Baca selengkapnya", karena isi artikel bisa ribuan karakter dan akan merusak
tata letak kartu bila ditampilkan utuh.

Matikan dengan `KODENARA_HARIAN=false` bila server tidak boleh menghubungi
internet. Tarik manual: `npm run konten:kodenara`. Bersihkan:
`npm run konten:kodenara:bersih`.

Parser diuji terhadap HTML sungguhan yang disimpan di `server/tests/fixtures/`.
Kalau kodenara.id mengubah markup, tesnya merah sebelum sampai produksi —
memperbarui fixture dengan `curl` seperti dicatat di kepala `kodenara.test.js`.

**Batas yang disadari:** ini bergantung pada HTML pihak ketiga. Kalau situs
sumbernya menambahkan feed, ganti `parseDaftar`/`parseArtikel` dengan
`fetch` + `JSON.parse`; sisa modul tidak perlu berubah.

### 4.7 Peta rute

Semua rute didaftarkan di `app.js`. Yang bertanda **publik** tidak butuh sesi;
sisanya wajib masuk, dan sebagian menambahkan syarat peran.

| Rute | Akses | Berkas |
|------|-------|--------|
| `GET /sehat`, `GET /waktu` | publik | `app.js` |
| `POST /masuk`, `GET /saya`, `POST /keluar` | publik / sesi | `routes/masuk.js` |
| `GET /posyandu/publik` | publik | `routes/posyandu.js` |
| `GET /konten-publik` | publik | `routes/konten.js` |
| `POST /wali/cari`, `GET /wali/riwayat`, `POST /wali/keluar` | publik (nama + NIK anak; cookie `posyandu_wali` sendiri, 30 menit) | `routes/wali.js` |
| `GET/POST /sinkron` | sesi | `routes/sinkron.js` |
| `GET /posyandu/semua`, `POST/PATCH/DELETE /posyandu/:id` | admin desa | `routes/posyandu.js` |
| `GET/PATCH /akun-saya` | sesi (milik sendiri) | `routes/pengguna.js` |
| `GET/POST/PATCH /pengguna` | admin desa | `routes/pengguna.js` |
| `GET /konten-publik/semua`, `POST/PATCH/DELETE /konten-publik` | sesi (kader: hanya jadwal miliknya) | `routes/konten.js` |
| `POST /konten-publik/:id/putuskan` | nakes, admin desa | `routes/konten.js` |
| `GET /aktivitas` | admin desa | `routes/aktivitas.js` |
| `GET /sesi`, `DELETE /sesi/:id` | admin desa | `routes/sesi.js` |
| `GET /balita`, `/kunjungan`, `/validasi`, `/rekap`, `/kualitas`, `/ekspor.csv` | sesi, lingkup per peran | `routes/data.js`, `routes/laporan.js` |
| `GET/POST /cadangan`, `POST /cadangan/:nama/pulihkan` | admin desa | `routes/cadangan.js` |

Setiap rute baru **wajib** ditambahkan ke `JALUR_API` di `klien/vite.config.js`
(proksi pengembangan) dan ke daftar API `klien/public/sw.js`.
`server/tests/proksi.test.js` menjaga keduanya tetap sinkron dengan `routes/*.js`;
rute yang lupa ditambahkan tetap jalan di mesin pengembang tetapi bisa terkena
cache service worker di produksi.

## 5. Keamanan

| Aspek | Cara |
|-------|------|
| Kata sandi | Argon2id; tidak pernah dikirim ke tablet |
| Sesi | Token di server; dikirim lewat cookie `HttpOnly` + header `X-Requested-With` (CSRF); bisa dicabut admin |
| Kata sandi lupa | Tidak ada pemulihan mandiri; admin desa yang menyetel ulang |
| Percobaan masuk | 5 kali gagal → kunci 15 menit + catat audit |
| NIK | Dienkripsi; tidak ikut ekspor |
| Transport | TLS (HTTPS) wajib |
| Cadangan | Berkas terenkripsi; kunci terpisah dari berkas |
| Audit | Setiap perubahan tercatat, tidak bisa diubah |

Kredensial (`hash_kata_sandi`, token, `log_audit`) **tidak ikut tersinkron** ke tablet. Token pun tidak pernah ada di penyimpanan web klien: yang disimpan hanya data tampilan pemakai, dan bukti masuk adalah cookie `HttpOnly`.
Konsekuensinya: kader lupa kata sandi tidak bisa memulihkan dari tablet.

## 6. Keadaan sulit yang harus ditangani

### 6.1 Koneksi hilang di tengah pencatatan

Tidak masalah. Penyimpanan lokal tidak bergantung jaringan. Antrean menunggu.

### 6.2 Jam tablet melenceng

Aturan benturan bergantung jam perangkat. Penanganannya:

- Tablet simpan selisih jamnya terhadap server dari balasan `waktu_server`.
- Server tolak perubahan ber-`terjadi_pada` lebih dari 1 hari di masa depan, dan
  **tandai untuk ditinjau**, jangan ditolak diam-diam.
- Penanda kualitas menampilkan peringatan bila selisih besar.

### 6.3 Tablet hilang atau rusak sebelum sinkron

Data yang hanya ada di tablet itu hilang. Dua pengurang risiko:

- Tanda jumlah tertunda ditampilkan mencolok di beranda.
- Sinkronisasi otomatis, bukan hanya saat aplikasi dibuka.

Risiko ini tidak bisa dihilangkan tanpa perangkat tambahan. Bila pada pemakaian nyata
sering terjadi, tambahkan jadwal sinkronisasi wajib di akhir hari layanan.

### 6.4 Dua tablet ubah balita yang sama

Aturan perubahan terakhir menang. Jarang terjadi pada praktiknya; bila terjadi, log audit
menyimpan nilai lama sehingga bisa ditelusuri.

## 7. Data

Skema ada di `database/schema.sql`. Ringkas:

| Kelompok | Tabel |
|----------|-------|
| Identitas | `posyandu`, `kader`, `orang_tua`, `balita`, `balita_orang_tua` |
| Layanan | `kunjungan`, `pengukuran`, `tindak_lanjut` |
| Sistem (server saja) | `pengguna`, `sesi_login`, `akses_wali` (sesi baca wali "Cek Perkembangan Anak", token hash, 30 menit), `log_audit`, `uji_cadangan` |
| Acuan | `acuan_berat_umur` (median BB/U menurut usia dan jenis kelamin) |
| Khusus tablet | `antrean_sinkron` (IndexedDB, bukan PostgreSQL) |

Konvensi yang mengikat: `id` UUID dibuat di klien; baris tidak dihapus fisik;
setiap tabel punya `dibuat_pada`, `diperbarui_pada`, `dihapus_pada`, `id_perangkat`.

## 8. Uji

Delapan uji ini wajib ada dan wajib lolos. Rinciannya di `AGENTS.md` Bagian 5.3.

1. Uji luring
2. Uji benturan
3. Uji hapus
4. Uji rentang nilai
5. Uji audit
6. Uji halaman sinkron
7. Uji proksi
8. Uji parser konten luar

Uji dijalankan tanpa menjalankan server untuk bagian `domain/` (aturan murni), dan
dengan basis data ujian untuk bagian `db/`.

## 9. Yang belum diputuskan

| Hal | Keputusan dari | Batas |
|-----|----------------|-------|
| Pustaka grafik untuk KMS | Tim pengembang | Minggu 3 |
| Penyedia hosting dan domain | Tim dan desa | Sebelum minggu 3 |

## 10. Kerangka yang dipakai

| Lapisan | Pilihan |
|---------|---------|
| Basis data | PostgreSQL 14+ |
| API | Express 5 + `pg` (SQL tulis tangan), `helmet`, `@node-rs/argon2` |
| Klien | React 18 + Vite + Tailwind CSS v4 |
| Penyimpanan lokal | Dexie.js (IndexedDB) |
| Grafik KMS | Chart.js |
| Enkripsi | AES-256-GCM (`node:crypto`) untuk NIK dan berkas cadangan |
| Uji | `node --test` (server), Vitest (klien) |

Backend Python (FastAPI) sudah dipensiunkan seluruhnya; tidak ada kode Python
di jalur jalan. `npm run dev:server` dan `npm run dev:klien` dijalankan di dua
terminal. Berkas pembangkit dokumen `.docx`/`.xlsx` tidak ada di repositori.

Klien dan server terpisah: `klien/` tidak mengimpor apa pun dari `server/`, dan
sebaliknya. Keduanya hanya sepakat pada bentuk JSON yang dijelaskan di Bagian 4.2.
