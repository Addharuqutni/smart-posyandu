# Panduan Pengembang — Smart Posyandu

Dokumen ini untuk **pengembang**. Untuk pemakai (kader/admin desa), tulis di
`PANDUAN-PEMAKAI.md`.

**Status:** MVP selesai dan diperluas dengan integrasi **e-PPGBM** serta **z-skor WHO 2006**
(BB/U, TB/U, BB/TB) per 7 Desember 2026. Fitur yang masih ditunda ke fase berikutnya:
dasbor wilayah, ekspor PDF dari aplikasi, modul imunisasi, ibu hamil, 2FA, dan lampiran foto.

---

## 1. Gambaran singkat

| Bagian | Teknologi |
|--------|-----------|
| Server | Node + Express 5 + `pg` (SQL tulis tangan; tanpa ORM) + `xlsx` (impor e-PPGBM). |
| Klien | React + Vite + Tailwind CSS v4 (PWA, IndexedDB lewat Dexie.js). |
| Basis data | PostgreSQL 14+; `database/schema.sql` sumber kebenaran. |
| Uji | Server: `node --test`. Klien: Vitest. |

**Kondisi lapangan yang menentukan segalanya:** koneksi tidak selalu tersedia.
Setiap fungsi kader harus berjalan tanpa server: bukan pesan error ramah, melainkan
benar-benar menyimpan data.

---

## 2. Menjalankan dari awal

```bash
createdb posyandu                 # basis data kosong
cp .env.contoh .env               # lalu isi DATABASE_URL, KUNCI_RAHASIA, VITE_API
npm run siapkan                   # pasang dependensi klien + server
npm run migrasi                   # terapkan skema ke PostgreSQL
npm run buat-admin -- admin_desa "Nama Kamu"   # akun admin pertama (sandi ditanyakan)
npm run dev:server                # API :3000 (terminal 1)
npm run dev:klien                 # klien :5173 (terminal 2)
npm run uji                       # uji klien lalu server
```

**Jangan** jalankan `npm run demo` di basis data produksi: ia mengisi 3.000 balita
contoh plus 16 konten kanal publik (jadwal, layanan, pengumuman, edukasi) dari
berbagai status persetujuan. Hapus dengan `npm run demo:hapus` — konten yang
Anda buat sendiri tidak ikut terhapus, hanya baris ber-id demo.

### Skrip yang tersedia
| `npm run dev:server` / `dev:klien` | Menjalankan salah satu. |
| `npm run bangun` | Bangun klien produksi → `klien/dist`. |
| `npm run pratinjau` | Sajikan `dist` (mode produksi). **Tanpa proksi API** → panggilan API gagal di mesin lokal. |
| `npm run uji` | Uji klien + server. |
| `npm run migrasi` | Terapkan skema. |
| `npm run demo` / `demo:hapus` | Isi / bersihkan data contoh (3.000 balita + 16 konten). Jangan di produksi. |
| `npm run impor:eppgbm` | Impor dua berkas e-PPGBM KETENGER (OKT + NOV) dari CLI. `--dry-run` untuk pratinjau, `--hapus` membuang hasilnya. Untuk unggahan bulanan, admin desa memakai layar Balita. |
| `npm run buat-admin -- <username> "<Nama>"` | Buat akun admin desa pertama; kata sandi ditanyakan, tidak disimpan di kode. |
| `npm run cadangan` | Cadangkan sekarang (verifikasi & pangkas). |
| `npm run pulih -- <berkas> [--ke <DATABASE_URL>]` | Uji pemulihan (drill). |
| `npm run siap:produksi` | Bangun klien + terapkan skema (satu perintah). |
| `npm run cek:jenis` | Cek tipe TypeScript bertahap (`klien/src/**/*.ts`). |
| `npm run periksa:produksi` | Preflight konfigurasi produksi, hanya membaca berkas. |
| `npm run konten:kodenara` | Tarik artikel tips KodeNara sekarang (juga jalan otomatis 03.00 WIB). |
| `npm run konten:kodenara:bersih` | Buang semua artikel hasil tarikan; konten buatan admin tetap. |

### Uji cepat satu berkas

```bash
cd server && npx cross-env NODE_ENV=test node --test tests/halaman-sinkron.test.js
cd klien  && npx vitest run --root . src/logika/terakhir.test.js
```

**Dari folder `klien`, selalu pakai `--root .`.** Tanpa itu Vitest memindai ke
atas, menemukan `server/tests/*.js` yang memakai `node:test`, lalu melaporkan
"No test suite found" untuk 27 berkas. `npm run uji` di root sudah benar karena
memakai `--prefix`.

Empat tes di `server/tests/cadangan-potong.test.js` butuh basis data terpisah
dengan nama memuat `uji`/`test`; tanpa itu tes **diskip**, bukan gagal. Jangan
pernah menunjukkannya ke basis data `posyandu` produksi: tes membuat dan
menghapus tabel `uji_cadangan_*`. Siapkan sekali di PostgreSQL lokal:

```bash
# Muat .env root tanpa menampilkan nilainya; cek host lokal dulu.
export DATABASE_URL="$(node -e "require('./server/node_modules/dotenv').config({path:'.env'});const u=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1','::1'].includes(u.hostname))process.exit(2);u.pathname='/posyandu_uji';process.stdout.write(u.toString())")"

node -e "const u=new URL(process.env.DATABASE_URL);u.pathname='/postgres';const {Client}=require('./server/node_modules/pg');const c=new Client({connectionString:u.toString()});c.connect().then(()=>c.query('CREATE DATABASE posyandu_uji')).catch(e=>{if(e.code!=='42P04')throw e}).finally(()=>c.end())"
node server/src/db/migrate.js
cd server && NODE_ENV=test node --test tests/cadangan-potong.test.js
```

`dotenv` tidak menimpa `DATABASE_URL` yang sudah ada di lingkungan, jadi env
eksplisit aman. Dari root, `npm run uji` dengan `DATABASE_URL` yang sama akan
menjalankan seluruh tes server tanpa skip.

---

## 3. Konfigurasi (satu berkas di root)

`.env` di root dipakai **klien dan server**. Salin dari `.env.contoh`. |

| Variabel | Dipakai | Catatan |
|----------|---------|---------|
| `DATABASE_URL` | server | Wajib. |
| `KUNCI_RAHASIA` | server | Wajib. Enkripsi NIK & cadangan (kalau kunci lain kosong). |
| `KUNCI_ENKRIPSI` | server | Kosong → ikut `KUNCI_RAHASIA`. |
| `KUNCI_CADANGAN` | server | Simpan **terpisah** dari berkas cadangannya. |
| `PORT` / `HOST` | server | Port & alamat dengar. `HOST=127.0.0.1` (bawaan) = hanya lewat Nginx di mesin yang sama. |
| `MENIT_SESI_TABLET` / `MENIT_SESI_ADMIN` | server | 10080 (7 hari) / 480 (8 jam). |
| `TOLERANSI_JAM_KE_DEPAN` | server | 24. |
| `COOKIE_SECURE` | server | Kosong → ikut `NODE_ENV` (produksi: Secure). `false` wajib bila diakses lewat `http://<ip-vps>` — tanpa itu cookie dibuang browser dan login selalu gagal. |
| `TRUST_PROXY` | server | `loopback` (bawaan). Jangan `true`: batas brute-force bisa dilewati dengan memalsukan `X-Forwarded-For`. |
| `BATAS_WAKTU_KUERI_MS` | server | 10000. Batas satu pernyataan SQL; naikkan bila pemulihan cadangan besar terpotong. |
| `FOLDER_CADANGAN` | server | Relatif ke **root proyek** → `posyandu/cadangan`. |
| `CADANGAN_BULANAN` | server | `true`. Cadangan otomatis hari terakhir bulan pukul 02.00 WIB. |
| `KODENARA_HARIAN` | server | `true`. Setel `false` bila VPS tidak boleh keluar internet. |
| `ASAL_DIIZINKAN` | server | Daftar asal CORS (koma). Perlu bila klien & API beda asal. |
| `METRIK_TOKEN` | server | Opsional. Diisi → `/metrik` wajib header `X-Metrik-Token`; kosong → sesi `admin_desa`. `/metrik` mengembalikan `lingkup: "proses_ini"`: metrik & pembatas laju reset saat restart, tidak sah untuk multi-instance. |
| `VITE_API` | klien (bangun) | Kosong → path relatif (satu asal). Untuk dev: `http://127.0.0.1:3000`. |

**Mode produksi:** kosongkan `VITE_API` di `.env` sebelum `npm run bangun`
agar bundel memanggil path relatif (`/masuk`, `/sinkron`). Vite memprioritaskan
`.env` atas `.env.[mode]`, jadi nilai di `.env` yang menang. |

**Penting:** `VITE_API` **menyatu ke bundel pada waktu bangun. Bangun ulang setelah
mengubahnya. |

---

## 4. Basis data

- `database/schema.sql` sumber kebenaran; migrasi di `database/migrasi/` (`001`–`013`)
  berurutan & **idempoten** (aman dijalankan berulang).

**Menambah tabel/kolom:** ubah `schema.sql` (untuk basis data baru) **dan** buat
berkas migrasi baru (untuk basis data yang sudah ada).

Tabel & keadaan bersih (15 tabel PostgreSQL tanpa demo): tidak ada akun maupun
Posyandu bawaan (admin dibuat lewat `npm run buat-admin`, Posyandu lewat layar
Kelola Posyandu atau impor e-PPGBM); `acuan_berat_umur` berisi 122 baris (0–60
bulan L/P, wajib >0 untuk indikator persen median BB/U). Acuan LMS WHO 2006
(BB/U, TB/U, BB/TB) dimuat dari `server/src/domain/acuan/who2006.json`.

**Konvensi wajib:** nama Indonesia `snake_case` tunggal. UUID v4 dibuat di klien.
Penghapusan = isi `dihapus_pada` (tanpa `DELETE FROM`). Bentrok diselesaikan dengan
LWW berdasar `terjadi_pada` (waktu perangkat). Z-skor WHO 2006 dan status gizi
dihitung di server. Rentang wajar: berat 1–40 kg, tinggi 30–130 cm, lingkar
kepala 25–60 cm, LiLA 8–30 cm.

**Indeks sinkron** `(diperbarui_pada, id)` ada di 6 tabel sinkron
(`database/migrasi/002_indeks_sinkron.sql`). Tanpa itu, tarikan sinkron lambat.

---

## 5. Sinkronisasi (bagian paling rawan)

Endpoint: `GET /sinkron?sejak=<kursor>&batas=2000`. |

**Tiga aturan yang sudah terukur — jangan dilanggar:**

1. **Satu kueri per halaman**, bukan satu per tabel. Versi lama mengambil `batas+1`
   baris per tabel lalu menyaring kursor di Node. Saat banyak baris berbagi satu cap
   waktu (hasil `demo`, dan hasil pemulihan cadangan yang menggeser
   `diperbarui_pada`), tarikan **hanya mengirim 12.006 dari 433.134 baris lalu
   berhenti tanpa galat. Kegagalan macam ini tak terlihat di layar: tarikan tampak
   selesai. |

Bentuknya: `UNION ALL` per cabang, tiap cabang dibaca berurutan lewat indeks, tiap
cabang `LIMIT batas+1`, lalu digabung & diurutkan sekali
(`server/src/domain/halaman-sinkron.js`). |

2. **Kursor menyimpan cap waktu apa adanya** (teks ISO bermikrodetik. Bila
   dibulatkan lewat `new Date().toISOString()` (milidetik), kursor berhenti bergerak
   di dalam satu milidetik → baris terkirim ulang. |

3. **`diperbarui_pada` dan `dihapus_pada` wajib tetap ikut di muatan sinkron.**
   `penyimpanan/db.js` mengindeks `diperbarui_pada`; `terapkan` membaca
   `dihapus_pada`. Membuang `diperbarui_pada` pernah membuat tarikan berhenti di
   2.001 baris. |

**Kursor:** `<iso>|<nama_tabel>|<id>`; klien hanya meneruskan apa adanya. |

**Urutan:** (cap waktu, tabel, id. |

**Uji yang wajib ada** (`server/tests/halaman-sinkron.test.js`) mengunci bentuk
kueri: tiap cabang pakai kondisi yang bisa memakai indeks: `>=` bila nama tabel
cabang lebih besar dari tabel kursor; `>` bila lebih kecil; `(ts,id) > (…)` bila
sama. |

---

## 6. Cadangan & pemulihan

| Bagian | Berkas |
|--------|--------|
| Jadwal akhir bulan 02.00 WIB + catch up | `server/src/jobs/jadwal.js`, `pencadangan.js` |
| Buat berkas terenkripsi | `server/src/jobs/cadangan.js` |
| Verifikasi (baca ulang & bandingkan jumlah baris | `server/src/jobs/verifikasi.js` (tabel `uji_cadangan`. |
| Pemulihan (upsert, **tidak pernah menghapus baris. | `server/src/jobs/pemulihan.js` |
| Endpoint | `server/src/routes/cadangan.js` |

**Alur malam:** cadangkan → verifikasi → pangkas (retensi 7 harian / 4 mingguan / 3
bulanan; cadangan pengaman `posyandu-pengaman-` dijaga 3 terbaru. |

**Pemulihan butuh kata sandi akun** (batas 5 percobaan / 15 menit. |

**Ukuran & laju terukur:** ~39 MB untuk 433.134 baris; cadangan dari basis data
kosong hanya 8 KB. Tarikan dingin 433.134 baris ≈ 252 detik (~1.719 baris/detik).

**Drill bulanan tetap wajib dikerjakan manual** (SOP desain 8.4). `/metrik` hanya
menolong memantau kedaluwarsa lewat `uji_cadangan_usia_jam` dan hasil verifikasi
terakhir; angka itu bukan pengganti drill pemulihan sungguhan:

```bash
npm run pulih -- posyandu-2026-11-02T02-00-00-000Z.json.gz.enc --ke postgres://postgres@127.0.0.1/posyandu_drill
```

Cek `/metrik` sebelum drill: bila `uji_cadangan_usia_jam` lebih dari ~720 jam
(30 hari) atau `uji_cadangan_terakhir.cocok` bukan `true`, jadwalkan drill dan
catat hasilnya. Target pemulihan harus basis data terpisah, bukan `posyandu`
produksi.

---

## 7. Keamanan

| Lapisan | Keadaan |
|---------|---------|
| Sesi | Cookie `posyandu_sesi`: `HttpOnly`, `SameSite=Strict`, `Secure` **hanya saat `NODE_ENV=production`**. Token tak bisa dibaca JS. |
| CSRF | Header `X-Requested-With: smart-posyandu` wajib pada POST/PATCH/PUT/DELETE. Tanpa itu → **403**. |
| Batas laju | 300 permintaan/menit per IP per proses; `POST /masuk` & `POST /wali/cari` 60/menit (dua kelas kuota, dihitung sebelum CSRF sehingga `429` bisa mendahului `403`); masuk 5 gagal/15 menit; pemulihan 5 gagal/15 menit. **Berlaku per proses** (Map in-memory): reset saat restart, tidak terpakai bareng antar-instance/cluster. |
| Header | `helmet` (CSP; `connect-src 'self'`) |
| Cadangan | AES-256-GCM; `KUNCI_CADANGAN` terpisah dari berkasnya. |
| NIK | AES-256-GCM; tak pernah muncul di ekspor yang diedarkan. |
| Audit | Setiap perubahan → baris `log_audit`. |

**Catatan:** `Secure` bergantung `NODE_ENV`. Bila lupa menyetelnya di produksi,
cookie tak memakai `Secure`. Periksa lewat header `Set-Cookie` pada `POST /masuk`.

---

## 8. Menjalankan di produksi

```bash
npm run siapkan                        # pasang dependensi (sekali)
cp .env.contoh .env                    # lalu isi DATABASE_URL & KUNCI_RAHASIA
npm run migrasi                        # terapkan skema
npm run buat-admin -- admin_desa "Nama Kamu"    # akun admin pertama
npm run siap:produksi                  # bangun klien + terapkan skema
cd server && NODE_ENV=production npm start
```

**Alamat API — kesalahan yang paling sering terjadi.** Klien memanggil API di
**asal yang sama** dengan halaman. Biarkan `VITE_API` **kosong** di `.env`,
lalu sajikan `klien/dist` lewat Nginx yang juga meneruskan path API ke
`127.0.0.1:3000`. Dengan begitu tablet yang membuka `https://posyandu.desa.example`
otomatis memanggil API di host itu juga: tidak ada CORS, dan cookie
`SameSite=Strict` tetap terkirim.

`VITE_API` ditanam saat **bangun**, bukan dibaca saat aplikasi dibuka. Bila
diisi `http://127.0.0.1:3000` lalu dibangun di VPS, tablet akan memanggil
alamat itu dan **gagal tersambung**. `npm run bangun` sudah memeriksa hal ini
dan memberi peringatan (`npm run periksa` untuk memeriksa ulang kapan saja).

**Yang wajib diperiksa sebelum hari H:**

1. `NODE_ENV=production` — tanpa itu cookie tak `Secure`.
2. Klien & API satu asal lewat proksi HTTPS. Bila terpaksa beda asal, isi
   `ASAL_DIIZINKAN`.
3. `PORT` dibaca dari `.env`.
4. Ganti `KUNCI_RAHASIA`; simpan `KUNCI_CADANGAN` terpisah.
5. **Tidak ada akun bawaan.** Buat admin pertama di VPS setelah migrasi:
   `npm run buat-admin -- admin_desa "Nama Lengkap"`.
   Kata sandi ditanyakan saat itu (minimal 12 karakter) dan tidak pernah ada di kode.
   Tambahkan `--posyandu "Nama Posyandu"` hanya bila ingin sekalian membuat
   Posyandu pertama; tanpa itu tidak ada Posyandu yang dibuat, dan daftarnya
   diisi lewat layar Kelola Posyandu. Tidak ada nama contoh yang dipakai diam-diam.

### Contoh Nginx (topologi sudah teruji)

Sajikan `klien/dist`, teruskan path API ke `127.0.0.1:3000`.

Salin blok proksi di bawah ke situs Nginx dan tambahkan setiap rute baru secara
manual ke daftar `location ~`. Daftar path API ada di `JALUR_API` dalam
`klien/vite.config.js`, dan `server/tests/proksi.test.js` menjaga daftar itu
(serta daftar API service worker) tetap sama dengan rute yang didaftarkan
Express. Karena konfigurasi Nginx ditulis manual, perbarui blok proksi bila ada
rute baru.

Bentuknya sekilas seperti ini — perhatikan `location ~` yang meneruskan ke Node,
lalu `location /` yang menyerahkan sisanya ke SPA:

```nginx
  # Harus di level server/http, bukan di dalam location regex.
  client_max_body_size 260m;

  location ~ ^/(masuk|keluar|saya|akun-saya|sinkron|balita|kunjungan|validasi|pengguna|sesi|rekap|ekspor\.csv|kualitas|cadangan|posyandu|konten-publik|aktivitas|wali|sehat|metrik|waktu|impor)(/|$|\?) {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  # Aset ber-hash boleh di-cache selamanya; nama berkasnya berubah tiap bangun.
  location /assets/ {
    try_files $uri =404;
    add_header Cache-Control "public, max-age=31536000, immutable";
  }

  # Logo/manifest tidak ber-hash, tapi jarang berubah. Sehari cukup: tablet
  # tidak perlu memvalidasi ulang 48 kB ikon pada setiap kunjungan.
  location ~* ^/(logo-.*\.png|favicon\.ico|manifest\.webmanifest|og-image\.png)$ {
    try_files $uri =404;
    add_header Cache-Control "public, max-age=86400";
  }

  location / {
    try_files $uri $uri/ /index.html;
    # index.html jangan di-cache: ia yang menunjuk nama aset hasil bangun baru.
    add_header Cache-Control "no-cache";
  }
```

**Aktifkan gzip.** Tanpa itu bundel 245 kB terkirim mentah; dengan gzip 75 kB.
Di dalam blok `http { }`:

```nginx
gzip on;
gzip_vary on;
gzip_min_length 1024;
gzip_types text/css application/javascript application/manifest+json application/json image/svg+xml;
# WAJIB: bawaan `gzip_proxied` adalah `off`, jadi jawaban API (lewat proxy_pass)
# TIDAK dikompresi. Tanpa baris ini /konten-publik terkirim ~200 kB mentah
# padahal cukup ~5 kB.
gzip_proxied any;
gzip_comp_level 5;
```

Berkas `.png` tidak perlu masuk `gzip_types`; sudah terkompresi. Bila memakai
Brotli, pasang modulnya dan ulangi dengan `brotli_types` yang sama (taruh
`brotli on;` + `brotli_types ...;` di blok `http`, dan tetap setel
`gzip_proxied any;` sebagai cadangan untuk klien tanpa Brotli).

**Jangan** buka port 3000 ke publik; cukup diakses Nginx secara internal.

### Menjalankan sebagai layanan (systemd contoh)

```ini
[Unit]
Description=Smart Posyandu API
After=network.target postgresql.service

[Service]
WorkingDirectory=/var/www/posyandu/server
Environment=NODE_ENV=production
EnvironmentFile=/var/www/posyandu/.env
ExecStart=/usr/bin/node src/server.js
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

### Cadangan di VPS

Cadangan bulanan sudah berjalan di dalam proses server (hari terakhir bulan,
02.00 WIB, dengan catch-up saat server menyala lagi). Timer terpisah hanya
perlu bila kamu ingin cadangan yang tidak bergantung pada proses web.

---

## 9. Struktur kode

```
server/src/
  app.js             susunan Express (helmet, CORS, batas laju, CSRF)
  server.js          titik masuk + penjadwal cadangan & KodeNara
  env.js             konfigurasi (baca .env root)
  db/                pool, migrasi, demo (akun dibuat lewat bin/buat-admin.js)
  domain/            aturan murni: sinkron, kursor, halaman-sinkron, status_gizi,
                     status_who (+ acuan/who2006.json), eppgbm, impor, usia,
                     tabel, aktivitas, keamanan, rahasia (enkripsi),
                     sesi-cookie, sandi-pemulihan, metrik, balita,
                     repositori (audit otomatis)
  middleware/        autentikasi (cookie)
  routes/            masuk, sinkron, data, laporan, impor, pengguna, sesi,
                     cadangan, posyandu, konten, aktivitas, wali
  jobs/              cadangan, pencadangan, verifikasi, pemulihan,
                     jadwal, kodenara
  bin/               CLI: cadangan.js, pulih.js, buat-admin.js, konten-kodenara.js,
                     periksa-produksi.js, impor-eppgbm.js
klien/src/
  jaringan/api.js    satu tempat untuk panggil server
  logika/            sinkron, rentang, waktu, nama, terakhir, angka, nik,
                     rute, konten-skema, aksesibilitas (+ akses-awal pra-paint)
  penyimpanan/       db.js (Dexie), balita.js, kunjungan.js, sesi.js
  antarmuka/         layar React: Beranda, Catat, BalitaBaru, Riwayat,
                     Validasi, KelolaBalita, KelolaKonten, KelolaPosyandu,
                     Pengguna, Laporan, LogAktivitas, KanalPublik, CekAnak,
                     Masuk, Bersama, Bantuan, KepalaPublik, ToolbarAkses
```

**Aturan:** klien & server terpisah; tak ada impor silang. Keduanya hanya sepakat
pada bentuk JSON.

**Pembagian bundel.** `Aplikasi.jsx` memuat statis hanya kerangka + `Masuk`,
`KanalPublik`, `CekAnak`. Semua layar petugas, `penyimpanan/db.js` (Dexie), dan
`logika/sinkron.js` masuk lewat `import()` di dalam `lazy`/callback. Vite
memecahnya sendiri; tidak perlu `manualChunks`. Hasil terukur: bundel awal
245 kB (gzip 75 kB) versus 474 kB sebelum pemecahan.
Opsi yang sudah diukur dan **tidak** dipakai: memecah `Bantuan.jsx` lewat `lazy()` hanya menghemat 0,94 kB gzip (75,42 → 75,21 kB), sedangkan `manualChunks` React hanya membagi 245 kB menjadi 104+142 kB dengan total gzip yang sama. Keduanya menambah `Suspense`/konfigurasi tanpa manfaat yang terasa; lihat catatan keputusan di `AGENTS.md`.

### Kanal publik dan CekAnak

`KanalPublik.jsx` dan `CekAnak.jsx` memakai kelas scope `editorial kanal-publik`.
Token warna dan latar didefinisikan di `@theme` `gaya.css`
(`--color-hijau-desa`, `--color-hijau-tua`, `--color-emas`,
`--latar-topbar-desa`, `--latar-hero-desa`); override netral hijau juga hanya
berlaku di dalam `.kanal-publik`, supaya layar kader dan login tidak ikut berubah.

- Header kanal publik satu bar hijau pine berisi identitas, tautan portal utama,
  dan tombol "Masuk Petugas". Pita **Sekilas Info** memakai
  `jadwalTerdekat[0]` dan `formatJadwal(hariIni)` — jangan menambah nama desa,
  jam, atau tanggal hardcoded. Pengaman ini diuji di `kanal-publik.test.js`.
- Akses petugas selalu tepat satu tombol "Masuk Petugas": `sempit:inline-flex`
  di bar header (≥760 px), `sempit:hidden` di footer (<760 px). Breakpoint kedua
  salinan wajib sama, kalau beda tombolnya bisa hilang di rentang tertentu.
  Tombol di bar kepala minimal `min-h-11` (44 px) — dulu 32 px, terlalu kecil
  untuk jari. Tagline jangan dikembalikan ke kapital ber-tracking lebar: pada
  ukuran teks 125% baris itu melebihi lebar bar. Sekarang tagline dibiarkan
  membungkus dua baris (bukan `truncate`) supaya nama desa tidak terpotong
  jadi "Desa Ket…"; bar kepala ikut naik dan `--tinggi-lengket` mengikuti.
  Nama "Smart Posyandu" juga **tidak** ditebalkan (permintaan pemilik), jadi
  bobotnya `font-normal`; jangan kembalikan `font-extrabold`/`font-bold`.
- Kepala kanal publik (`KepalaPublik.jsx`) dipakai **Beranda dan Cek Anak**;
  jangan menyalin markanya per halaman. Halaman baru yang memakai
  `.kanal-publik` wajib memakai komponen ini, bukan `<header>` sendiri.
  Komponen ini mengukur tinggi bar kepala ke `--tinggi-lengket` lewat
  `ResizeObserver`; jangkar section (`scroll-margin-top`) dan panel jadwal
  sticky memakai nilai itu. **Jangan** ganti jadi rem tetap — bar ikut
  membesar saat pengguna memperbesar teks (53 px → 66 px pada 125%; 61 px di desktop).
- Widget aksesibilitas (`ToolbarAkses.jsx`) **bukan** bagian alur dokumen: satu
  tombol bulat `aria-expanded` + panel `hidden` di tepi kanan (kanan-bawah di
  ponsel), mengikuti pola "Accessibility Settings Bar" situs desa. Panel sengaja
  tetap ada di DOM dan ditutup lewat `hidden`, bukan dibuat/dihapus lewat
  script, supaya keyboard dan pembaca layar bisa menjangkaunya. Esc menutup
  panel dan mengembalikan fokus ke tombol pembuka. Latar aksi aktif diatur di
  `.akses-item` (CSS), bukan dua utility Tailwind yang berebut properti.
- Aksesibilitas kanal publik ada di `ToolbarAkses.jsx` + `logika/aksesibilitas.js`:
  kontras, tema gelap, ukuran teks (87,5/100/125%), stabilo, garis panduan.
  Preferensi disimpan di `localStorage` (`posyandu:akses`) dan diterapkan skrip
  pra-paint di `index.html` supaya tidak berkedip. Semua warna tema memakai
  variabel `--color-*` / `--teks-aksen*`; jangan menulis warna mentah di
  komponen, karena tema gelap dan kontras tinggi hanya menimpa variabel.
- Gerak: reveal section memakai scroll-driven CSS (`.muncul`, `animation-timeline:
  view()`), bukan JS, jadi peramban tanpa dukungan hanya menampilkan konten apa
  adanya. Jangan beri `.muncul` pada section yang sudah terlihat saat paint
  pertama — elemennya akan tampil pudar. Grafik memakai `.garis-grafik` +
  `pathLength="1"`. Semuanya dimatikan di `prefers-reduced-motion: reduce`
  (dijaga `logika/gerak.test.js`).
- Footer memuat empat tautan bagian. Judul "Navigasi Cepat" sudah dihapus atas
  permintaan, jadi daftarnya dibungkus `<nav aria-label="Navigasi cepat">` —
  jangan mengembalikan label visualnya, tapi jangan juga menghapus `<nav>`-nya.
- Tipografi bagian publik: judul section memakai `.rubrik` (serif editorial).
  Jangan menambah `.kanal-publik .rubrik` ke aturan font sans — dulu itu menimpa
  serif dan semua judul bagian jadi sans 800.
- Latar landing: jangan menumpuk glow emas di atas hijau — hasilnya zaitun
  kusam. Hero memakai `--latar-hero-desa` (satu sorot emas tipis di sudut +
  satu teal) ditambah lapisan `.latar-titik`; bagian terang cukup `bg-kartu`
  polos. Hero wajib `overflow-clip` (bukan `hidden`) supaya panel sticky tetap
  menempel sekaligus mengurung lapisan glow ber-inset negatif.
- Kontras bidang gelap: bagian jadwal memakai `bg-hijau-800` (bukan `bg-hijau-tua`
  yang hanya ~3,3:1 untuk teks putih 70%). Teks sekunder di sana `text-white/75`
  atau `text-emas-muda` penuh, jangan versi /80 dari emas.
- `CekAnak.jsx` menggabungkan tiga state (`hari`, `bulan`, `tahun`) menjadi
  `YYYY-MM-DD` sebelum memanggil `cariBalitaWali(kunci, tanggalLahir)`.
  Opsi tahun dibatasi 7 tahun terakhir (balita usia 0–6 tahun).
  Gunakan `<fieldset>/<legend>` untuk label tanggal lahir.

**Uji murni tanpa basis data** (`server/tests/`) mengunci bentuk kueri & aturan.
Tambahkan berkas uji baru ke daftar tes di `server/package.json`.

---

## 10. Jebakan yang sudah pernah terjadi

1. **Membuang `diperbarui_pada` dari muatan sinkron** demi menghemat ukuran →
   tarikan berhenti di 2.001 baris. |

2. **Membulatkan kursor** lewat `new Date()` → baris terkirim ulang. |

3. **Menyaring kursor di Node** (bukan di SQL) → kehilangan 421.128 dari 433.134
   baris tanpa galat. |

4. **`npm run dev` memanggil skrip yang tak pernah ada** → gagal. Sekarang
   jalankan `npm run dev:server` dan `npm run dev:klien` di dua terminal.

5. **Bundel produksi menanam `VITE_API=http://127.0.0.1:3000`** → browser
   memanggil `127.0.0.1:3000` & diblokir CSP. Kosongkan `VITE_API` di `.env`
   lalu bangun ulang. |

6. **Mengira `ps -W`** bekerja di sesi ini — tidak. |

7. **Lupa `bg-transparent`/`shadow-none` pada tombol di latar berwarna** → gaya
   global `button` di `gaya.css` menimpa latar menjadi navy pekat; kontras hancur. |

8. **Memberi breakpoint berbeda pada tombol masuk header dan footer** → tombol
   "Masuk Petugas" hilang atau muncul dua kali di sebagian lebar layar. Pakai
   `sempit:` (760 px) di keduanya. |

9. **Memakai satu token warna untuk dua peran** (`--color-hijau-800` sebagai
   latar section *dan* warna teks) → remap tema gelap membalik keduanya
   sekaligus; section jadi mint pucat atau teks hilang. Pisahkan jadi token
   permukaan dan `--teks-aksen*`. |

10. **Menaruh `.muncul` pada section yang sudah terlihat saat paint pertama** →
    judulnya tampil pudar karena reveal belum selesai. Hanya section yang masih
    di bawah lipatan boleh memakainya. |

11. **Memberi dua utility Tailwind pada properti yang sama** (`bg-kartu` +
    `bg-emas/15`) → yang menang ditentukan urutan hasil build, bukan urutan
    kelas; keadaan aktif tak pernah menyala. Tulis satu aturan CSS berbasis
    atribut (`[aria-pressed='true']`). |

12. **Menghapus `ToolbarAkses` dari alur dokumen tanpa mengukur ulang bar kepala**
    → `--tinggi-lengket` masih 6,4rem padahal kepala kini 53 px; jangkar
    melompat menyisakan celah kosong. Ukur ulang lewat `ResizeObserver`. |

13. **Mengimpor layar petugas secara statis di `Aplikasi.jsx`** → warga yang
    cuma membuka jadwal ikut mengunduh semua layar + Dexie (474 kB → 245 kB
    setelah dipisah). Semua layar petugas wajib `lazy(() => import(...))`;
    dijaga `logika/bundel-awal.test.js`. `KanalPublik`, `CekAnak`, dan `Masuk`
    tetap statis karena itu pintu depan.

14. **Memakai `logo-192.png` untuk lambang 32–44 px di kepala** → 61 kB untuk
    gambar yang diperkecil peramban jadi buram. Pakai `logo-96.png` (5,9 kB;
    cukup untuk 48 px @2x). `logo-192` hanya untuk `apple-touch-icon` dan
    manifest.

---

## 11. Angka terukur (untuk rujukan)

| Hal | Angka |
|-----|-------|
| Uji server / klien | 202 / 138 lulus (`0 gagal`, `0 dilewati` pada basis data uji; total 340 uji otomatis). |
| `/balita` (N+1 wali) | 51 kueri 138 ms → 2 kueri paralel 16,6 ms. |
| `/rekap` sebaran gizi | 5.331 baris → agregasi SQL paralel (`Promise.all`). |
| Tarikan sinkron per halaman | 154 ms (admin) / 236 ms (kader); 0 duplikat. |
| Tarikan dingin penuh | 433.134 baris / 252 detik. |
| Bundel awal klien | `vendor-react` 141,0 kB (45,3 kB gzip, *immutable*) + `index.js` 105,2 kB (30,6 kB gzip); Dexie 100,2 kB hanya untuk kader; `Riwayat` 17,2 kB (5,6 kB gzip, SVG murni tanpa Chart.js). |
| Halaman publik di ponsel | `vendor-react` + `index.js` + CSS 92,4 kB (18,2 kB gzip) + logo 5,9 kB; tanpa Dexie, aset `/assets/*` *Cache-First* (`posyandu-v4`). |
| Cadangan | ~39 MB untuk 433.134 baris. |

---

## 12. Hal yang belum diputuskan

| Hal | Keputusan dari |
|-----|----------------|
| Retensi `log_audit` | Admin desa / tim. |
| Pengesahan acuan pertumbuhan & z-skor WHO 2006 / batas e-PPGBM | Petugas kesehatan. |
| Batas usia balita untuk status aktif & penilaian (> 60 bulan) | Petugas kesehatan. |
| Rentang berat, tinggi, lingkar kepala, dan LiLA wajar | Petugas kesehatan. |

**Catatan:** `log_audit` saat ini **tidak dipangkas** — audit memang harus utuh.

Checklist keputusan klinis (acuan pertumbuhan, metode penilaian, batas usia, rentang ukur) ada di
`docs/VALIDASI-KLINIS.md`; statusnya masih menunggu tanda tangan nakes.

---

## 13. Catatan untuk agen AI

Pegangan aturan internal ada di `docs/AGENTS.md` — **ada di mesin, tidak ikut ke
repositori** (sudah diabaikan git). Baca sebelum menulis kode.

---

*Dokumen ini untuk pengembang. Untuk pemakai: `PANDUAN-PEMAKAI.md`.*
