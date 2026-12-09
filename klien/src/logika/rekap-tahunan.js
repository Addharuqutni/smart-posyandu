// Logika murni pengelompokan dan ringkasan kunjungan per tahun untuk rekap PDF
// (dipakai bersama layar Riwayat kader dan Cek Perkembangan Anak).

import { usiaBulan } from './waktu.js'

/** Normalisasi satu baris kunjungan (bentuk bersarang Riwayat maupun datar CekAnak). */
export function normalisasiKunjungan(k, tanggalLahir = null) {
  const ukur = k.pengukuran !== undefined ? k.pengukuran : k
  const tgl = String(k.tanggal_kunjungan ?? '').slice(0, 10)
  const adaUkur = ukur != null && (
    ukur.berat_kg != null ||
    ukur.tinggi_cm != null ||
    ukur.lingkar_kepala_cm != null ||
    ukur.lingkar_lengan_atas_cm != null
  )
  const usia = k.usia_bulan != null
    ? Number(k.usia_bulan)
    : (tanggalLahir && tgl ? usiaBulan(tanggalLahir, tgl) : null)

  return {
    tanggal_kunjungan: tgl,
    usia_bulan: Number.isFinite(usia) && usia >= 0 ? usia : null,
    ada_pengukuran: adaUkur,
    berat_kg: adaUkur && ukur.berat_kg != null ? Number(ukur.berat_kg) : null,
    tinggi_cm: adaUkur && ukur.tinggi_cm != null ? Number(ukur.tinggi_cm) : null,
    lingkar_kepala_cm: adaUkur && ukur.lingkar_kepala_cm != null ? Number(ukur.lingkar_kepala_cm) : null,
    lingkar_lengan_atas_cm: adaUkur && ukur.lingkar_lengan_atas_cm != null ? Number(ukur.lingkar_lengan_atas_cm) : null,
    status_bb_u: adaUkur ? (ukur.status_bb_u ?? null) : null,
    status_tb_u: adaUkur ? (ukur.status_tb_u ?? null) : null,
    status_bb_tb: adaUkur ? (ukur.status_bb_tb ?? null) : null,
    status_gizi: adaUkur ? (ukur.status_gizi ?? null) : null,
    sumber_status: adaUkur ? (ukur.sumber_status ?? null) : null,
    naik_berat_badan: adaUkur ? (ukur.naik_berat_badan ?? null) : null,
    divalidasi_oleh: k.divalidasi_oleh ?? null,
    kpsp: k.kpsp ?? null,
    kelas_ibu_balita: k.kelas_ibu_balita ?? null,
    mbg: k.mbg ?? null,
  }
}

/** Daftar tahun unik (terbaru → terlama) dari kumpulan kunjungan. */
export function daftarTahunKunjungan(kunjungan = []) {
  const tahunSet = new Set()
  for (const k of kunjungan) {
    const tgl = String(k?.tanggal_kunjungan ?? '').slice(0, 4)
    if (/^\d{4}$/.test(tgl)) tahunSet.add(tgl)
  }
  return [...tahunSet].sort((a, b) => b.localeCompare(a))
}

/** Saring dan urutkan kunjungan (lama → baru) pada satu tahun kalender tertentu. */
export function saringKunjunganTahun(kunjungan = [], tahun, tanggalLahir = null) {
  const awalan = `${String(tahun)}-`
  return kunjungan
    .map((k) => normalisasiKunjungan(k, tanggalLahir))
    .filter((k) => k.tanggal_kunjungan.startsWith(awalan))
    .sort((a, b) => a.tanggal_kunjungan.localeCompare(b.tanggal_kunjungan))
}

/** Hitung ringkasan pertumbuhan dalam satu tahun kalender. */
export function ringkasTahunan(kunjunganTahun = []) {
  const denganBerat = kunjunganTahun.filter((k) => k.berat_kg != null && Number.isFinite(k.berat_kg))
  const denganTinggi = kunjunganTahun.filter((k) => k.tinggi_cm != null && Number.isFinite(k.tinggi_cm))
  const awalBerat = denganBerat[0]?.berat_kg ?? null
  const akhirBerat = denganBerat.at(-1)?.berat_kg ?? null
  const awalTinggi = denganTinggi[0]?.tinggi_cm ?? null
  const akhirTinggi = denganTinggi.at(-1)?.tinggi_cm ?? null
  const selisihBerat = awalBerat != null && akhirBerat != null && denganBerat.length >= 2
    ? Number((akhirBerat - awalBerat).toFixed(2))
    : null
  const selisihTinggi = awalTinggi != null && akhirTinggi != null && denganTinggi.length >= 2
    ? Number((akhirTinggi - awalTinggi).toFixed(1))
    : null
  const mundur = [...kunjunganTahun].reverse()
  const ukurTerakhir = mundur.find((k) => k.ada_pengukuran) ?? null

  return {
    jumlahKunjungan: kunjunganTahun.length,
    jumlahDiukur: denganBerat.length,
    beratAwal: awalBerat,
    beratAkhir: akhirBerat,
    selisihBerat,
    tinggiAwal: awalTinggi,
    tinggiAkhir: akhirTinggi,
    selisihTinggi,
    ukurTerakhir,
    titikGrafik: denganBerat.map((k) => ({
      tanggal: k.tanggal_kunjungan,
      berat: k.berat_kg,
      tinggi: k.tinggi_cm,
    })),
  }
}

/** Nama berkas PDF yang bersih dan aman di seluruh OS. */
export function namaBerkasPdf({ awalan = 'rekap-tahunan', namaBalita = 'balita', tahun }) {
  const slug = String(namaBalita || 'balita')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'balita'
  return `${awalan}-${slug}-${String(tahun)}.pdf`
}
