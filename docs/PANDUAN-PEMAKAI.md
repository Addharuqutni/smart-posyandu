# Panduan Pemakai — Smart Posyandu

Dokumen ini untuk **kader, petugas kesehatan, dan admin desa.** Tidak perlu bisa
membaca kode.

---

## 1. Sebelum mulai

Yang perlu disiapkan di tablet:

- Tablet Android yang sudah diisi daya penuh. Bawa charger cadangan saat hari
  layanan.

- **Aktifkan jam otomatis**: Pengaturan → Tanggal dan waktu → aktifkan
  "Tanggal dan waktu otomatis". Jam yang meleset membuat data ditolak server bila
  selisihnya lebih dari 24 jam.

- **Pasang aplikasi**: buka alamat aplikasi di Chrome → menu ⋮ (kanan atas) →
  "Tambahkan ke layar utama". Ikon Smart Posyandu muncul di layar utama. **Selalu
  buka dari ikon itu, bukan dari riwayat Chrome.

- **Pasang pengaman**: aktifkan PIN layar, atur layar mati otomatis ≤ 5 menit.

---

## 2. Masuk

Ketik **username** (nama pengguna) dan kata sandi dari admin desa. Bila kata sandi
masih bawaan, minta admin menggantinya setelah pelatihan.

Setelah masuk, aplikasi ingat siapa kamu. Menutup aplikasi tidak membuatmu keluar —
sesi tetap tersimpan selama 7 hari (tablet kader) atau 8 jam (admin).

---

## 3. Yang bisa dilakukan tiap peran

| Peran | Layar Utama | Kegunaan |
|-------|-------------|----------|
| **Kader** | Balita, Tambah, Jadwal | Mencatat pengukuran balita (termasuk LiLA, KPSP, Kelas Ibu Balita, MBG), mendaftarkan balita baru, melihat riwayat & grafik, serta mengusulkan jadwal Posyandu. |
| **Petugas Kesehatan (Nakes)** | Validasi, Jadwal, Rekap | Memeriksa dan memvalidasi hasil ukur dari kader (BB, TB, LiLA, status BB/U, TB/U, BB/TB), memberi catatan tindak lanjut gizi, serta menyetujui jadwal Posyandu. |
| **Admin Desa** | Rekap, Balita, Posyandu, Akun, Konten, Log | Mengelola data balita (termasuk impor e-PPGBM), akun, Posyandu, konten kanal publik, rekap bulanan & ekspor CSV 28 kolom, cadangan/pemulihan, dan log aktivitas. |
| **Wali / Orang Tua** | Cek Perkembangan Anak (tanpa akun) | Melihat riwayat pengukuran anaknya sendiri dengan nama + NIK anak + tanggal lahir. |

### Kader — alur harian

1. **Balita**: daftar balita seluruh Posyandu desa (dapat disaring per Posyandu). Ketik nama di kotak pencarian untuk mencari. Balita yang sudah/belum diukur bulan ini ditandai dengan jelas.

2. **Catat kunjungan**: pilih balita → **Catat** → isi timbang BB, TB, lingkar kepala, LiLA (8–30 cm), cara ukur, dan status kehadiran. Bila sudah diperiksa, isi juga **KPSP** (Sesuai/Meragukan/Penyimpangan), **Kelas Ibu Balita** (Ya/Tidak), dan **MBG** (Ya/Tidak). Formulir otomatis menyimpan draf lokal saat mengetik.

3. **Tambah balita baru**: buka tab **Tambah** bila ada balita baru yang belum terdata di sistem. Isi identitas balita (termasuk berat lahir & panjang lahir bila ada) serta data wali/orang tua (termasuk RT/RW).

4. **Riwayat & Grafik Pertumbuhan**: buka **Riwayat** pada balita (dapat dibuka langsung lewat alamat `/app/riwayat/<id-balita>`, termasuk oleh admin desa) untuk melihat grafik pertumbuhan KMS (berat/umur), riwayat kunjungan (termasuk LiLA dan status BB/U), serta tabel **Pemeriksaan & program** berisi KPSP, Kelas Ibu Balita, dan MBG per kunjungan.

### Nakes — memvalidasi pengukuran

1. Buka layar **Validasi**: berisi daftar pengukuran balita yang masuk dari kader (menampilkan Berat, Tinggi, LiLA, serta lencana BB/U, TB/U, BB/TB).
2. Periksa angka hasil pengukuran. Bila valid, tekan **Validasi** (atau **Validasi semua** untuk menyetujui seluruh daftar yang tersaring sekaligus). Validasi otomatis menghitung z-skor WHO 2006 (BB/U, TB/U, BB/TB) dan status naik berat badan (`T`/`N`/`B`) di server.
3. Beri catatan **Tindak Lanjut** jika balita memerlukan penanganan khusus (misal: rujukan puskesmas atau PMT).

### Wali / Orang Tua — Cek Perkembangan Anak (tanpa akun)

1. Buka aplikasi → pilih menu **Cek Perkembangan Anak** (tidak perlu login).
2. Ketik **nama lengkap anak** atau **NIK anak** (16 digit).
3. Pilih **tanggal lahir anak** dari tiga kolom: **Hari** (1–31), **Bulan** (Januari–Desember), lalu **Tahun**. Tidak perlu mengetik format tanggal manual. Bila ragu, lihat Buku KIA atau Kartu Keluarga.
4. Bila cocok, tampil riwayat kunjungan yang **sudah divalidasi nakes**: empat
   angka ringkasan (jumlah kunjungan, berat, tinggi, status gizi), perubahan
   berat sejak kunjungan sebelumnya, grafik berat badan, dan tabel riwayat. Di
   ponsel tabel itu berubah jadi kartu bertumpuk — tidak perlu menggeser ke
   samping.
5. Sesi berlaku **30 menit** lalu berakhir sendiri; tekan **Cari anak lain** bila
   selesai lebih awal.

**Catatan:** hanya pengukuran yang sudah divalidasi nakes yang tampil. Salah
nama/NIK/tanggal lahir 5 kali → terkunci 15 menit. Wali hanya bisa melihat **anak yang
dicarikan sendiri** — tidak bisa membuka anak lain lewat alamat.

### Admin Desa — pengelolaan & pengawasan

1. **Balita**: Menambah, mengubah identitas (termasuk berat/panjang lahir dan RT/RW wali), atau menonaktifkan data balita se-desa. Daftar seluruh balita langsung tampil otomatis tanpa perlu memilih Posyandu dulu (saringan Posyandu bersifat opsional). Admin juga dapat membuka halaman **Riwayat** tiap balita.
2. **Rekap**: Melihat ringkasan kehadiran bulanan, sebaran status gizi tiga indikator WHO 2006 (**BB/U**, **TB/U**, **BB/TB**) serta indikator persen median lama, dan tombol **Unduh CSV** format e-PPGBM (28 kolom) untuk laporan.
3. **Akun**: Membuat dan mengelola akun kader/nakes, mengatur kata sandi, serta menonaktifkan akun yang tidak dipakai lagi.
4. **Konten**: Menulis jadwal, informasi layanan, pengumuman, dan materi edukasi yang tayang di kanal publik (lihat bagian 3a).
5. **Impor**: Memasukkan data e-PPGBM dari Excel/CSV (lihat bagian 3b).
6. **Log Aktivitas**: Melihat catatan siapa masuk, kapan, dan perubahan data apa yang terjadi. Hanya admin desa yang bisa membuka layar ini.

#### 3a. Kanal publik dan konten warga

Kanal publik adalah halaman yang dibuka warga **tanpa perlu masuk**. Isinya
hanya konten yang sudah disetujui, jadi tidak ada draf yang bocor ke warga.

Cara kerjanya per jenis:

| Jenis konten | Siapa yang membuat | Langsung tayang? |
|---|---|---|
| Jadwal Posyandu | Kader atau admin | Kader: **menunggu persetujuan nakes**. Admin: langsung. |
| Informasi Layanan | Admin desa | Langsung. |
| Pengumuman Desa | Admin desa | Langsung. |
| Edukasi & Pencegahan | Admin desa | Langsung. |

Petugas kesehatan (nakes) membuka layar **Validasi** untuk memeriksa jadwal yang
diajukan kader: **Setujui dan tayangkan**, atau **Tolak** dengan catatan wajib
supaya kader tahu apa yang perlu diperbaiki. Jadwal yang ditolak tidak pernah
tampil ke warga.

**Tampilan di peramban.** Kanal publik memakai identitas resmi Desa Ketenger
(hijau pine dan emas): satu bar kepala berisi identitas desa, pita **Sekilas
Info** yang menampilkan jadwal terdekat dari data tervalidasi, serta tombol
"Masuk Petugas / Kader" di footer saat halaman dibuka di ponsel (lebar di bawah
760 px). Warga tidak perlu mencari tombol login di bagian atas halaman.

**Tombol aksesibilitas.** Di tepi kanan layar (kanan-bawah di ponsel) ada tombol
bulat merah. Tekan untuk membuka pengaturan:

| Tombol | Kegunaan |
|--------|----------|
| **Kontras** | Huruf hitam di latar putih dengan garis tebal. |
| **Mode Gelap** | Latar gelap, nyaman di ruangan remang. |
| **Perbesar / Perkecil Font** | Tiga ukuran teks: 87,5 %, 100 %, 125 %. **Font Standar** mengembalikan ke 100 %. |
| **Stabilo** | Judul dan tautan diberi garis sorot. |
| **Garis Panduan** | Dua garis bantu mengikuti kursor (hanya di komputer, tidak di ponsel). |
| **Reset** | Semua pengaturan kembali ke bawaan. |

Pilihan **tersimpan di perangkat itu**, jadi tetap berlaku saat halaman dibuka
lagi. Tekan tombol × atau Esc untuk menutup panel. Untuk pengguna ponsel,
pengaturan ini juga berguna saat mengecek riwayat anak di halaman **Cek
Perkembangan Anak**.

**Masa berlaku pengumuman.** Isi kolom "Masa berlaku" dengan rentang tanggal.
Kosongkan tanggal akhir bila pengumuman berlaku sampai dicabut.

**Tanggal & jam jadwal.** Diisi lewat pemilih tanggal dan jam, bukan teks bebas.
Jam boleh dikosongkan bila belum pasti.

**Artikel dari KodeNara.** Bagian Edukasi & Pencegahan juga menarik artikel dari
situs KodeNara secara otomatis setiap hari. Artikel itu muncul sebagai cuplikan
dengan tautan "Baca selengkapnya" ke situs aslinya. Admin tidak perlu mengurusnya;
kalau ingin membersihkan seluruh artikel tarikan, jalankan
`npm run konten:kodenara:bersih` di server.
**Cara kerja sinkronisasi (penting dipahami):** data yang kamu catat disimpan dulu
di tablet, lalu dikirim otomatis saat ada sinyal. Jika tidak ada sinyal, aplikasi
tetap menyimpan; kiriman akan terkirim otomatis saat sinyal kembali. Jangan tutup
aplikasi dengan paksa; biarkan aplikasi terbuka agar antrean terkirim.

**Cara membaca indikator:** bila ada tulisan "N catatan menunggu dikirim" → cari
sinyal, lalu tekan **Kirim sekarang**.

**Aturan emas:**

- **Jangan menghapus data Chrome**, jangan "hapus aplikasi", dan jangan memasang
  ulang tanpa menghubungi admin: data yang belum terkirim hanya ada di tablet.

- **Sinkronkan minimal sekali sehari** saat ada sinyal.

- **Jangan mencatat balita baru berulang untuk nama yang sama. Bila ragu, gunakan
  pencarian nama lebih dulu.

- **Tablet mati total sebelum antrean terkirim**: data tetap ada di tablet setelah
  diisi daya. Jangan mengatur ulang perangkat.

- **Tablet hilang atau rusak sebelum antrean terkirim**: data yang belum terkirim
  tidak bisa dipulihkan. Hubungi admin untuk menonaktifkan akun dan mencatat
  kejadian di buku Posyandu.

- **Ganti tablet**: admin menonaktifkan akun lama lebih dulu. Data yang belum
  terkirim di tablet lama tidak bisa diselamatkan.

- Simpan nomor admin desa dan petugas kesehatan di kartu yang ditempel di dinding
  Posyandu.

---

#### 3b. Impor data dari Excel/CSV (admin desa)

Di layar **Balita**, tepat di bawah form **Balita baru**, ada kartu **Impor dari
Excel/CSV**. Fitur ini untuk memasukkan data balita dan kunjungan bulanan
berformat **e-PPGBM (28 kolom)** tanpa mengetik ulang.

1. Bila belum memiliki berkas, tekan **Unduh contoh Excel (.xlsx)** (sudah dilengkapi
   lembar *Application List* + lembar *Panduan Pengisian*) atau **Unduh contoh CSV (.csv)**,
   atau buka **Lihat rincian 28 kolom & aturan pengisian berkas** langsung di kartu tersebut.
2. Tekan **Pilih berkas**, pilih satu berkas `.xlsx`, `.xls`, atau `.csv` (ekspor langsung
   dari e-PPGBM seperti `KETENGER NOV.xlsx` bisa diunggah tanpa diedit).
3. Tunggu pratinjau: jumlah baris terbaca, jumlah kolom e-PPGBM dikenali, balita baru vs
   sudah terdaftar, rincian kunjungan per Posyandu, cuplikan 5 baris pertama, dan daftar
   peringatan (mis. LiLA di luar 8–30 cm).
4. Periksa cuplikan & peringatan. Baris yang berat/tanggal/Posyandunya tidak valid dilewati
   dengan peringatan, bukan disimpan setengah.
5. Tekan **Simpan impor**. Daftar Posyandu dan daftar balita di bawahnya otomatis diperbarui.

Yang perlu diketahui:

- **Balita dicocokkan**, bukan selalu dibuat baru: lewat NIK 16 digit, lalu nama +
  tanggal lahir (toleran salah ketik kecil). Unggah berkas bulan berikutnya akan
  menambah kunjungan ke balita yang sama.
- **Tanggal yang sama diperbarui**, bukan digandakan. Unggah ulang aman.
- **28 kolom e-PPGBM** dikenali (6 kolom wajib: `Nama`, `JK`, `Tgl Lahir`, `Posyandu`,
  `Tanggal Pengukuran`, `Berat`; 22 kolom lainnya opsional). Mendukung pemisah `,` maupun `;`
  pada CSV, desimal koma/titik, serta konversi otomatis berat gram (mis. `3245` / `9915`) ke kg.
- **Status gizi otomatis**: bila kolom status (`BB/U`, `TB/U`, `BB/TB`, z-skor) kosong, server
  menghitung otomatis memakai acuan WHO 2006. `Naik Berat Badan` juga dihitung dari kunjungan
  sebelumnya bila kosong. `LiLA`, `KPSP`, `Kelas Ibu Balita`, dan `MBG` ikut tersimpan.
- **NIK dienkripsi** seperti data lain. NIK 10 digit (rekam lama) disimpan apa
  adanya dan diberi peringatan.
- **Hanya admin desa** yang bisa mengimpor. Berkas maksimal 16 MB / 5.000 baris.
- Hasil impor tercatat di **Log** sebagai satu baris `impor_unggah` (bukan ratusan).

---
## 4. Cadangan & pemulihan (admin desa)

Buka layar **Rekap** → bagian **Cadangan**.

| Tombol | Apa yang terjadi |
|--------|------------------|
| **Cadangkan sekarang** | Server membuat berkas cadangan terenkripsi. |
| **Unduh** | Mengunduh berkas cadangan ke perangkat. Simpan di tempat aman kantor desa. |
| **Pulihkan** | Memulihkan data dari berkas cadangan. Diminta kata sandi akun admin. Bila salah 5 kali, akun terkunci 15 menit. |

- **Cadangan otomatis** berjalan sebulan sekali: hari terakhir setiap bulan pukul 02.00 WIB. Bila cadangan terakhir lebih tua dari jadwal akhir bulan terakhir, server otomatis mencadangkan sekali saat hidup.
- **Cadangan pengaman**: Sebelum pemulihan berjalan, server otomatis membuat cadangan darurat (berawalan `posyandu-pengaman-`).
## 5. Rekap bulanan (admin desa)

Layar **Rekap**: pilih bulan → tampil ringkasan kunjungan, sebaran status gizi
tiga indikator WHO 2006 (**BB/U**, **TB/U**, **BB/TB**), sebaran persen median
lama bila ada, dan rata-rata persen median. Ada tombol **Unduh CSV** berisi 28
kolom berformat e-PPGBM (tanpa NIK secara bawaan) untuk diolah di Excel.

---

## 6. Keamanan & data pribadi

- **NIK** dienkripsi di penyimpanan; tidak muncul secara bawaan pada ekspor CSV
  yang diedarkan (bila admin desa secara eksplisit meminta ekspor dengan NIK
  untuk keperluan e-PPGBM, permintaan itu ikut dicatat di log audit).

- **Ekspor** selalu membubuhi cap waktu dan nama pemakai, dan dicatat di log audit.

- **Berkas cadangan dienkripsi**; kuncinya disimpan terpisah dari berkasnya.

- **Jangan** membagikan kata sandi. Bila tablet hilang, hubungi admin untuk
  menonaktifkan akunnya dan mengganti kata sandi (layar Akun).

- **Setelah pemasangan**, admin membuat akun admin desa pertama lewat
  `npm run buat-admin`. Tidak ada akun bawaan dan tidak ada kata sandi contoh
  yang tertulis di kode.

---

## 7. Bila ada masalah

| Gejala | Kemungkinan & tindakan |
|--------|------------------------|
| Layar kosong/putih | Pastikan alamat aplikasi benar & server menyala. Coba muat ulang peramban. |
| "Tidak bisa terhubung" | Tidak ada sinyal. Aplikasi tetap menyimpan data secara luring di perangkat. |
| Data tak kunjung terkirim | Pastikan sinyal stabil, biarkan aplikasi terbuka, lalu tekan **Kirim sekarang**. |
| Data ditolak server | Jam perangkat meleset lebih dari 24 jam. Aktifkan tanggal dan waktu otomatis di tablet. |
| Pengukuran ditolak | Angka berat (1–40 kg), tinggi (30–130 cm), lingkar kepala (25–60 cm), atau LiLA (8–30 cm) di luar batas wajar. Cek kembali angka timbangan. |
| Lupa kata sandi | Hubungi admin desa untuk reset kata sandi lewat menu **Akun**. |
| "Cek Anak" tak bisa dibuka | Nama atau NIK anak belum cocok dengan data yang tercatat. Pastikan penulisan nama sama persis; bila tetap gagal, minta kader memeriksa data balita. Salah 5 kali → tunggu 15 menit. |

---

## 8. Catatan untuk admin desa (ringkas)

- **Tambah akun**: layar **Akun** → Tambah. Pilih peran: kader / petugas kesehatan / admin desa.
- **Nonaktifkan akun**: layar **Akun** → Nonaktifkan.
- **Tablet hilang**: nonaktifkan akun kader di tablet itu, lalu buat akun pengganti.
- **Isi Posyandu**: layar **Kelola Posyandu** → Tambah. Tidak ada Posyandu bawaan;
  daftar ini kosong sampai admin mengisinya.
- **Tulis konten warga**: layar **Konten** → pilih jenis → Terbitkan.
- **Pantau aktivitas**: layar **Log Aktivitas** → menyaring menurut tanggal, aktor, atau tabel.

---

## 9. Hal yang belum tersedia

Untuk menghindari ekspektasi yang salah, ini belum ada:

- Login dua faktor (2FA).
- Ekspor PDF langsung dari aplikasi.
- Lampiran foto.
- Modul imunisasi & ibu hamil.
- Dasbor wilayah (kecamatan/kabupaten).
- Pemangkasan otomatis log audit.

Bila butuh salah satunya, catat di buku hambatan.

---

## 10. Pertanyaan yang sering muncul

**Apakah data hilang kalau tak ada sinyal?** Tidak. Aplikasi menyimpan dulu di
tablet, lalu mengirim otomatis saat sinyal kembali.

**Berapa lama data tersimpan di tablet?** Sampai terkirim. Jangan hapus data Chrome
sampai antrean kosong.

**Apakah saya harus menekan tombol sinkron?** Tidak. Sinkron berjalan otomatis.
Tombol "Kirim sekarang" hanya untuk mempercepat.

**Mengapa jam harus otomatis?** Karena server menolak data yang jamnya meleset
lebih dari 24 jam.

Nomor admin desa: ________________ (isi di buku Posyandu.)

Nomor petugas kesehatan: ________________.

---

*Dokumen ini untuk pemakai. Untuk pengembang, baca `PANDUAN-PENGEMBANG.md`.*
