# VALIDASI KLINIS — Lembar Keputusan Tenaga Kesehatan

**Status: menunggu keputusan/tanda tangan nakes**

Dokumen ini adalah daftar pendinginan keputusan klinis, **bukan persetujuan klinis**.
Aplikasi belum boleh dianggap telah disetujui secara medis sebelum lembar ini
ditandatangani. Tidak ada nilai median WHO/Kemenkes baru yang ditambahkan oleh
perubahan ini; angka yang disebut di bawah hanya mengutip batas yang sudah ada
di basis data dan kode.

## 1. Yang harus diputuskan nakes

| No | Keputusan | Kondisi implementasi saat ini | Pilihan / keputusan nakes | Tanda tangan & tanggal |
|----|-----------|-------------------------------|---------------------------|------------------------|
| 1 | Sumber acuan pertumbuhan | Kolom `sumber` di `acuan_berat_umur` mencatat asal nilai; aplikasi tidak memilih antara **WHO 2006** dan **Kemenkes** secara default | ☐ WHO 2006 &nbsp; ☐ Kemenkes &nbsp; ☐ lain: ______ | ________________ |
| 2 | Cara menilai gizi | Sejak migrasi e-PPGBM, implementasi menghitung **z-skor WHO 2006** BB/U, TB/U, dan BB/TB (`domain/status_who.js`). Persen median BB/U tetap disimpan sebagai indikator lama | ☐ setujui z-skor WHO 2006 &nbsp; ☐ pertahankan persen median saja &nbsp; ☐ lain: ______ | ________________ |
| 3 | Status berbasis TB-U / stunting | `z_tinggi_umur`, `status_tb_u`, `z_berat_tinggi`, dan `status_bb_tb` sudah diisi dengan acuan WHO 2006; batas kelas mengikuti e-PPGBM | ☐ setujui batas e-PPGBM &nbsp; ☐ ubah menjadi: ______ | ________________ |
| 4 | Jangkauan usia pengukuran | `kunjungan.usia_bulan` dibatasi **0–84 bulan** oleh skema basis data | ☐ setujui 0–84 bulan &nbsp; ☐ ubah menjadi: ______ | ________________ |
| 5 | Jangkauan usia acuan BB/U | Tabel `acuan_berat_umur` mengizinkan 0–84 bulan, tetapi baris yang terisi saat ini hanya **0–60 bulan** (`ACUAN_MAKS_BULAN = 60`) | ☐ isi acuan 61–84 bulan dulu &nbsp; ☐ batasi penilaian sampai 60 bulan &nbsp; ☐ lain: ______ | ________________ |
| 6 | Rentang nilai wajar | Batas basis data saat ini: berat **1–40 kg**, panjang/tinggi **30–130 cm**, lingkar kepala **25–60 cm**, LiLA **8–30 cm** | ☐ setujui batas tersebut &nbsp; ☐ ubah menjadi: ______ | ________________ |

## 2. Perilaku sementara yang perlu diketahui nakes

- Untuk usia **0–60 bulan** dengan data lengkap, validasi mengisi penilaian **z-skor WHO 2006**
  (`z_berat_umur`, `z_tinggi_umur`, `z_berat_tinggi`, `status_bb_u`, `status_tb_u`,
  `status_bb_tb`) beserta status naik berat badan (`T` = naik, `N` = tidak naik, `B` = baru)
  dan mengoreksi panjang badan ±0,7 cm bila cara ukur tidak sesuai usia (berdiri < 24 bulan
  atau terlentang ≥ 24 bulan). Indikator lama persen median BB/U (`status_gizi`, `persen_median`)
  tetap dihitung dan disimpan agar riwayat lama tetap utuh.
- Baris hasil impor **e-PPGBM** membawa status gizi bawaan berkas dan **tidak dihitung ulang**
  saat validasi.
- Untuk usia **61–84 bulan**, acuan WHO 2006 dan `acuan_berat_umur` belum tersedia
  (`ACUAN_MAKS_BULAN = 60`). Setelah validasi, `status_gizi` serta status WHO sengaja tetap
  `NULL` dan `sumber_status` diisi `acuan_tidak_tersedia`. Ini **bukan** status gizi, dan tidak
  boleh dibaca sebagai "gizi baik" maupun "tidak ada masalah".
- Hal yang sama berlaku bila baris acuan untuk usia ≤60 bulan hilang atau
  mediannya tidak dapat dipakai: status tetap `NULL` dengan penanda yang sama.
- Setiap validasi tetap tercatat di `log_audit`, termasuk hasil z-skor maupun penanda acuan yang
  tidak tersedia, agar keputusan dapat ditelusuri.
- Penanda ini adalah solusi sementara sampai nakes memutuskan sumber acuan,
  metode penilaian, dan jangkauan usia di atas.

## 3. Pernyataan penutup

☐ Saya telah menelaah pilihan di atas dan memahami bahwa "acuan_tidak_tersedia"
bukan hasil penilaian gizi.

Nama nakes: ____________________ &nbsp;&nbsp; Jabatan: ____________________

Tanda tangan: ____________________ &nbsp;&nbsp; Tanggal: ____________________

**Status akhir: menunggu keputusan/tanda tangan nakes.**
