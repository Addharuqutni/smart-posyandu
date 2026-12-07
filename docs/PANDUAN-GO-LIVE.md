# Panduan Eksekusi Go-Live Produksi (Desa Ketenger)

Dokumen ini adalah panduan operasional langkah demi langkah (*runbook*) untuk
memasang, memverifikasi, dan membuka **Smart Posyandu Desa Ketenger** ke warga
dan petugas pada server VPS produksi (Ubuntu/Debian + PostgreSQL 14+ + Node.js
20+ + Nginx + TLS).

---

## 1. Prasyarat Sebelum Deploy

- Domain desa (`posyandudesaketenger.my.id`) sudah memiliki record DNS A/AAAA ke IP VPS.
- Port `80` dan `443` terbuka di firewall; port `3000` **tertutup** dari internet.
- PostgreSQL 14+ berjalan dengan basis data produksi dan pengguna DB ber-sandi kuat (bukan `postgres:postgres`).
- Node.js versi 20+ terpasang (`node -v`).
- Pastikan tidak ada berkas e-PPGBM nyata (`KETENGER*.xls*`) atau `.env` yang ikut masuk ke Git.

---

## 2. Pengambilan Kode & Penyusunan `.env` Produksi

Jalankan di direktori proyek VPS (mis. `/var/www/posyandu`):

```bash
git pull origin main
cp -n .env.contoh .env
chmod 600 .env
```

Buat tiga kunci acak 48-byte terpisah (simpan salinan `KUNCI_CADANGAN` dan `KUNCI_ENKRIPSI` secara luring di tempat aman terpisah dari VPS):

```bash
node -e "for (const k of ['KUNCI_RAHASIA','KUNCI_ENKRIPSI','KUNCI_CADANGAN']) console.log(k + '=' + require('crypto').randomBytes(48).toString('base64url'))"
```

Pastikan isi `.env` produksi memenuhi seluruh nilai berikut:

| Variabel | Nilai Wajib di Produksi |
|---|---|
| `NODE_ENV` | `production` |
| `VITE_API` | *(kosong — sama asal di balik Nginx)* |
| `DATABASE_URL` | `postgresql://<user>:<sandi_kuat>@localhost:5432/posyandu` |
| `KUNCI_RAHASIA` | Acak ≥ 48 karakter (bukan nilai contoh) |
| `KUNCI_ENKRIPSI` | Acak ≥ 48 karakter terpisah (untuk enkripsi NIK) |
| `KUNCI_CADANGAN` | Acak ≥ 48 karakter terpisah (untuk enkripsi berkas cadangan) |
| `HOST` | `127.0.0.1` |
| `PORT` | `3000` |
| `TRUST_PROXY` | `loopback` |
| `COOKIE_SECURE` | *(kosong atau `true` — JANGAN `false`)* |
| `CADANGAN_BULANAN` | `true` |
| `KODENARA_HARIAN` | `true` (atau `false` bila VPS tanpa akses keluar) |
| `FOLDER_CADANGAN` | `cadangan` (pastikan direktori ada & dimiliki user layanan) |

---

## 3. Pasang Dependensi, Migrasi Basis Data, Bangun Klien & Preflight

```bash
mkdir -p cadangan
npm run siapkan
npm run migrasi          # Menjalankan schema.sql + migrasi 001 s.d. 014_indeks_performa.sql
npm run bangun           # Membangun klien/dist dengan VITE_API kosong
npm run periksa:produksi # Wajib keluar dengan pesan: "Pemeriksaan produksi lulus."
```

> Bila `npm run periksa:produksi` melaporkan `GAGAL`, **jangan** lanjutkan
> menyalakan layanan sebelum semua temuan diperbaiki.

---

## 4. Konfigurasi Layanan `systemd` & Nginx HTTPS

### A. Unit `systemd` (`/etc/systemd/system/smart-posyandu.service`)

```ini
[Unit]
Description=Smart Posyandu Desa Ketenger API
After=network.target postgresql.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/posyandu/server
Environment=NODE_ENV=production
ExecStart=/usr/bin/node src/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/www/posyandu/cadangan

[Install]
WantedBy=multi-user.target
```

Aktifkan dan jalankan layanan:

```bash
sudo chown -R www-data:www-data /var/www/posyandu/cadangan
sudo systemctl daemon-reload
sudo systemctl enable --now smart-posyandu
sudo systemctl status smart-posyandu --no-pager
```

### B. Nginx + TLS + Firewall

Ikuti konfigurasi lengkap di [PANDUAN-TLS.md](PANDUAN-TLS.md) (termasuk `client_max_body_size 260m;`, `gzip_proxied any;`, header `Cache-Control` untuk `/assets/` dan `/sw.js`, blok `location ~` yang memuat `impor` & `metrik`, serta `CF-Connecting-IP` bila menggunakan Cloudflare). Lalu verifikasi:

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo ss -lntp | grep ':3000'   # Wajib 127.0.0.1:3000, BUKAN 0.0.0.0:3000
sudo ufw status                # Port 3000/tcp ditolak; 80 & 443 diizinkan
```

---

## 5. Penyiapan Data Awal Desa Ketenger

1. **Pastikan tidak ada data/akun demo:**
   ```bash
   # Hanya bila sebelumnya pernah menjalankan data demo:
   npm run demo:hapus
   ```
2. **Buat akun Admin Desa pertama:**
   ```bash
   npm run buat-admin -- admin_desa "Admin Desa Ketenger" "<sandi_kuat_min_12_karakter>"
   ```
3. **Buat akun petugas lapangan** lewat menu **Akun** setelah login sebagai Admin Desa:
   - Akun **Tenaga Kesehatan (Bidan Desa)** — peran `nakes`.
   - Akun **Kader** untuk masing-masing unit Posyandu (Muji Lestari I, II, III, dst.) — setiap akun kader wajib terikat pada Posyandunya.
4. **Impor data balita & kunjungan e-PPGBM bulanan:**
   - **Cara Web (disarankan):** Login Admin Desa → menu **Data balita** → kartu **Impor dari Excel/CSV** → unggah berkas `.xlsx`/`.xls`/`.csv` e-PPGBM → periksa ringkasan pratinjau → klik **Simpan ke basis data**.
   - **Cara CLI (alternatif di VPS):**
     ```bash
     npm run impor:eppgbm -- /jalur/berkas/KETENGER_NOV.xlsx
     ```
5. **Validasi massal hasil impor oleh Nakes:**
   - Login sebagai **Nakes** → menu **Validasi** → klik **Validasi semua**.
   - Langkah ini menandai kunjungan impor tervalidasi (tanpa menimpa status e-PPGBM `BB/U`, `TB/U`, `BB/TB`) sehingga riwayat anak langsung tampil bagi orang tua di halaman **Cek Perkembangan Anak** (`/cek-anak`).
6. **Isi konten publik awal** lewat menu **Konten**:
   - Jadwal Posyandu bulan berjalan per dusun (terbit langsung bila dibuat Admin, atau melalui persetujuan Nakes bila diajukan Kader).
   - Layanan rutin dan pengumuman desa.

---

## 6. Smoke Test Pasca-Deploy (Wajib 5 Menit Sebelum Diumumkan)

Jalankan pemeriksaan cepat dari terminal & perangkat nyata (ponsel warga + tablet kader):

```bash
curl -s https://posyandudesaketenger.my.id/sehat
# Harapan: {"status":"sehat","db":"ok"}

curl -sI https://posyandudesaketenger.my.id/ | grep -iE 'HTTP/|strict-transport|cache-control'
# Harapan: HTTP/2 200, Strict-Transport-Security aktif
```

Periksa lewat peramban:
- [ ] **Kanal Publik (`/`):** jadwal, daftar Posyandu, layanan, dan edukasi tampil cepat tanpa galat konsol (`0` permintaan `401`).
- [ ] **Login Admin / Nakes / Kader (`/app/login`):** berhasil masuk; DevTools → Network → cookie `posyandu_sesi` memuat `HttpOnly`, `SameSite=Strict`, `Secure`.
- [ ] **Kader luring:** masuk di tablet kader, biarkan penyiapan awal selesai, matikan sinyal (mode pesawat), catat 1 uji lalu nyalakan sinyal — pastikan tersinkron otomatis. *(Gunakan balita uji lalu hapus lunak sesudahnya bila perlu).*
- [ ] **Cek Perkembangan Anak (`/cek-anak`):** cari 1 balita dengan Nama/NIK + Tanggal lahir → grafik & riwayat tampil tanpa menampilkan NIK/z-skor.
- [ ] **Cadangan & Integritas:** di menu **Rekap (Laporan)** klik **Cadangkan sekarang**, lalu klik **Pulihkan → Pratinjau** (jangan dieksekusi) untuk memastikan enkripsi & checksum SHA-256 lolos.
- [ ] **Pengesahan Klinis:** pastikan [VALIDASI-KLINIS.md](VALIDASI-KLINIS.md) ditandatangani Bidan Desa / tenaga kesehatan setempat sebagai arsip desa.

---

## 7. Perawatan Rutin & Prosedur Darurat

- **Cadangan bulanan otomatis:** berjalan otomatis tiap akhir bulan pukul 02.00 WIB bila `CADANGAN_BULANAN=true`, dan dapat dipicu manual kapan saja dari menu **Laporan**. Unduh salinan berkas `.json.gz.enc` secara berkala ke media penyimpanan luring kantor desa.
- **Pembaruan aplikasi:**
  ```bash
  cd /var/www/posyandu
  git pull origin main
  npm run siapkan && npm run migrasi && npm run bangun && npm run periksa:produksi
  sudo systemctl restart smart-posyandu
  ```
- **Pemantauan kesehatan:** pantau `GET /sehat`, `GET /metrik` (dengan sesi admin atau `X-Metrik-Token`), log layanan (`sudo journalctl -u smart-posyandu -n 100`), serta perpanjangan sertifikat (`sudo certbot certificates`).
