// Z-skor WHO 2006 (BB/U, TB/U, BB/TB), dihitung hanya di server.
//
// Tabel LMS ada di acuan/who2006.json:
//   wfa/lfa : 0-60 bulan, [L, M, S] per bulan
//   wfl     : 45-110 cm, langkah 0,1 cm
//   wfh     : 65-120 cm, langkah 0,1 cm
//
// Rumus dan batas kelas disamakan dengan e-PPGBM/WHO yang dipakai di berkas
// KETENGER OKT/NOV (lihat docs/VALIDASI-KLINIS.md):
//   BB/U  : < -3 sangat kurang, < -2 kurang, <= +1 normal, > +1 risiko lebih
//   TB/U  : < -3 sangat pendek, < -2 pendek, selain itu normal
//   BB/TB : > +3 obesitas, > +2 gizi lebih, > +1 risiko gizi lebih,
//           >= -2 gizi baik, >= -3 gizi kurang, selain itu gizi buruk
//
// Usia memakai bulan desimal (hari / 30,4375) supaya interpolasi antar-baris
// bulanan sama dengan e-PPGBM. Panjang badan dikoreksi 0,7 cm bila posisi
// ukur tidak sesuai usia (berdiri < 24 bulan / terlentang >= 24 bulan).

const acuan = require('./acuan/who2006.json')

const ACUAN_MAKS_BULAN = 60
const HARI_PER_BULAN = 30.4375
const KOREKSI_PANJANG_CM = 0.7

const SUMBER = 'WHO 2006'

function keSex(jenisKelamin) {
  return jenisKelamin === 'L' || jenisKelamin === 'laki-laki' ? 'L' : 'P'
}

function bulat2(nilai) {
  return Math.round(nilai * 100) / 100
}

function keIsoTanggal(nilai) {
  if (nilai == null) return ''
  return nilai instanceof Date ? nilai.toISOString().slice(0, 10) : String(nilai).slice(0, 10)
}

/** Usia dalam bulan desimal; null bila tanggal tidak sah. */
function usiaBulanDesimal(lahirIso, tanggalIso) {
  const lahir = new Date(`${keIsoTanggal(lahirIso)}T00:00:00Z`)
  const tanggal = new Date(`${keIsoTanggal(tanggalIso)}T00:00:00Z`)
  if (Number.isNaN(lahir.getTime()) || Number.isNaN(tanggal.getTime()) || tanggal < lahir) {
    return null
  }
  return (tanggal.getTime() - lahir.getTime()) / 86400000 / HARI_PER_BULAN
}

function lmsBulanan(indikator, sex, usiaBulan) {
  if (!(usiaBulan >= 0 && usiaBulan <= ACUAN_MAKS_BULAN)) return null
  const tabel = acuan[indikator]?.[keSex(sex)]
  if (!tabel) return null
  const i = Math.floor(usiaBulan)
  const f = usiaBulan - i
  const a = tabel[i]
  const b = tabel[Math.min(i + 1, tabel.length - 1)]
  if (!a || !b) return null
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}

function lmsUkuran(indikator, sex, ukuran) {
  const tabel = acuan[indikator]?.[keSex(sex)]
  if (!tabel) return null
  const posisi = (ukuran - tabel.start) / tabel.step
  const i = Math.floor(posisi)
  const f = posisi - i
  if (i < 0 || i + 1 >= tabel.lms.length) return null
  const a = tabel.lms[i]
  const b = tabel.lms[i + 1]
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}

function zDariLms(nilai, lms) {
  if (!lms || !(nilai > 0)) return null
  const [L, M, S] = lms
  if (!(M > 0) || !(S > 0)) return null
  const z = L === 0 ? Math.log(nilai / M) / S : ((nilai / M) ** L - 1) / (L * S)
  return Number.isFinite(z) ? bulat2(z) : null
}

/** +0,7 cm bila berdiri di bawah 24 bulan; -0,7 cm bila terlentang >= 24 bulan. */
function tinggiTerkoreksi(tinggiCm, usiaBulan, caraUkur) {
  const tinggi = Number(tinggiCm)
  if (!Number.isFinite(tinggi) || tinggi <= 0) return null
  if (usiaBulan < 24 && caraUkur === 'berdiri') return tinggi + KOREKSI_PANJANG_CM
  if (usiaBulan >= 24 && caraUkur === 'terlentang') return tinggi - KOREKSI_PANJANG_CM
  return tinggi
}

function statusBBU(z) {
  if (z == null) return null
  if (z < -3) return 'sangat_kurang'
  if (z < -2) return 'kurang'
  if (z <= 1) return 'normal'
  return 'risiko_lebih'
}

function statusTBU(z) {
  if (z == null) return null
  if (z < -3) return 'sangat_pendek'
  if (z < -2) return 'pendek'
  return 'normal'
}

function statusBBTB(z) {
  if (z == null) return null
  if (z > 3) return 'obesitas'
  if (z > 2) return 'gizi_lebih'
  if (z > 1) return 'risiko_gizi_lebih'
  if (z >= -2) return 'gizi_baik'
  if (z >= -3) return 'gizi_kurang'
  return 'gizi_buruk'
}

/**
 * Hitung ketiga z-skor + statusnya. Nilai yang tak bisa dinilai tetap null;
 * tidak pernah dianggap "normal".
 */
function hitungStatusWho({
  jenisKelamin, tanggalLahir, tanggalKunjungan, beratKg, tinggiCm, caraUkur,
}) {
  const usia = usiaBulanDesimal(tanggalLahir, tanggalKunjungan)
  const berat = Number(beratKg)
  const tinggi = Number(tinggiCm)
  const keluar = {
    usia_bulan_desimal: usia == null ? null : Math.round(usia * 10) / 10,
    z_berat_umur: null,
    z_tinggi_umur: null,
    z_berat_tinggi: null,
    status_bb_u: null,
    status_tb_u: null,
    status_bb_tb: null,
    sumber_z: SUMBER,
  }
  if (usia == null) return keluar

  const zbbu = zDariLms(berat, lmsBulanan('wfa', jenisKelamin, usia))
  keluar.z_berat_umur = zbbu
  keluar.status_bb_u = statusBBU(zbbu)

  const tinggiKoreksi = tinggiTerkoreksi(tinggi, usia, caraUkur)
  const ztbu = zDariLms(tinggiKoreksi, lmsBulanan('lfa', jenisKelamin, usia))
  keluar.z_tinggi_umur = ztbu
  keluar.status_tb_u = statusTBU(ztbu)

  if (berat > 0 && tinggiKoreksi > 0) {
    const jenis = usia < 24 ? 'wfl' : 'wfh'
    const zbbtb = zDariLms(berat, lmsUkuran(jenis, jenisKelamin, tinggiKoreksi))
    keluar.z_berat_tinggi = zbbtb
    keluar.status_bb_tb = statusBBTB(zbbtb)
  }
  return keluar
}

/** T = naik, N = tidak naik, B = baru (belum ada pembanding). */
function naikBeratBadan(beratSekarang, beratSebelumnya) {
  if (beratSekarang == null) return null
  if (beratSebelumnya == null) return 'B'
  return Number(beratSekarang) > Number(beratSebelumnya) ? 'T' : 'N'
}

module.exports = {
  SUMBER, ACUAN_MAKS_BULAN, HARI_PER_BULAN,
  usiaBulanDesimal, tinggiTerkoreksi, zDariLms,
  statusBBU, statusTBU, statusBBTB, hitungStatusWho, naikBeratBadan,
}
