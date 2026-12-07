// Pemetaan data e-PPGBM (KETENGER OKT/NOV 2026) ke kode internal.
//
// Berkas ini murni: dipakai skrip impor dan ekspor CSV. Tidak menyentuh
// basis data. Label sengaja sama persis dengan kepala kolom e-PPGBM supaya
// hasil ekspor bisa dibuka kembali di Excel tanpa penyesuaian.

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const LABEL_BB_U = {
  normal: 'Normal',
  kurang: 'Kurang',
  sangat_kurang: 'Sangat Kurang',
  risiko_lebih: 'Risiko Lebih',
}

const LABEL_TB_U = {
  normal: 'Normal',
  pendek: 'Pendek',
  sangat_pendek: 'Sangat Pendek',
}

const LABEL_BB_TB = {
  gizi_baik: 'Gizi Baik',
  gizi_kurang: 'Gizi Kurang',
  gizi_buruk: 'Gizi Buruk',
  gizi_lebih: 'Gizi Lebih',
  risiko_gizi_lebih: 'Risiko Gizi Lebih',
  obesitas: 'Obesitas',
  outlier: 'Outlier',
}

function petaBalik(label) {
  const keluar = {}
  for (const [kode, teks] of Object.entries(label)) keluar[teks.toUpperCase()] = kode
  return keluar
}

const KODE_BB_U = petaBalik(LABEL_BB_U)
const KODE_TB_U = petaBalik(LABEL_TB_U)
const KODE_BB_TB = petaBalik(LABEL_BB_TB)

/** 'Ya'/'Tidak'/'-' -> true/false/null. */
function yaTidak(nilai) {
  const teks = String(nilai ?? '').trim().toUpperCase()
  if (teks === 'YA') return true
  if (teks === 'TIDAK') return false
  return null
}

function labelYaTidak(nilai) {
  if (nilai === true) return 'Ya'
  if (nilai === false) return 'Tidak'
  return '-'
}

function kodeKpsp(nilai) {
  const teks = String(nilai ?? '').trim().toUpperCase()
  if (teks === 'SESUAI') return 'sesuai'
  if (teks === 'MERAGUKAN') return 'meragukan'
  if (teks === 'PENYIMPANGAN' || teks === 'MENYIMPANG') return 'penyimpangan'
  return null
}

function labelKpsp(nilai) {
  if (nilai === 'sesuai') return 'Sesuai'
  if (nilai === 'meragukan') return 'Meragukan'
  if (nilai === 'penyimpangan') return 'Penyimpangan'
  return '-'
}

/**
 * Berat dari e-PPGBM: sebagian sel ditulis dalam gram tanpa titik
 * (3245, 9915). Nilai > 100 dianggap gram.
 * Pengukuran: 1-40 kg (sesuai CHECK basis data); BB lahir: 0,3-40 kg.
 */
function beratKg(nilai, { lahir = false } = {}) {
  const teks = String(nilai ?? '').trim().replace(',', '.')
  if (!teks) return null
  let angka = Number(teks)
  if (!Number.isFinite(angka) || angka <= 0) return null
  if (angka > 100) angka /= 1000
  const min = lahir ? 0.3 : 1
  if (angka < min || angka > 40) return null
  return Math.round(angka * 100) / 100
}

/** Panjang/tinggi 30-130 cm untuk pengukuran; 25-70 untuk lahir. */
function panjangCm(nilai, { lahir = false } = {}) {
  const teks = String(nilai ?? '').trim().replace(',', '.')
  if (!teks) return null
  const angka = Number(teks)
  if (!Number.isFinite(angka)) return null
  return angka >= (lahir ? 25 : 30) && angka <= (lahir ? 70 : 130) ? angka : null
}

/** LiLA 8-30 cm; 0 dan nilai 43/48 di berkas lama adalah salah isi. */
function lilaCm(nilai) {
  const teks = String(nilai ?? '').trim().replace(',', '.')
  if (!teks) return null
  const angka = Number(teks)
  if (!Number.isFinite(angka)) return null
  return angka >= 8 && angka <= 30 ? angka : null
}

/** RT/RW: 'O2' -> '2', '2.3' bukan nomor RT -> null. */
function nomorRtRw(nilai, maks = 30) {
  const teks = String(nilai ?? '').trim().replace(/^O/i, '0').replace(',', '.')
  if (!/^\d+(\.0+)?$/.test(teks)) return null
  const angka = Number(teks)
  return Number.isInteger(angka) && angka >= 1 && angka <= maks ? String(angka) : null
}

function gabungRtRw(rt, rw) {
  return rt && rw ? `${rt}/${rw}` : null
}

/** Kebalikan gabungRtRw untuk ekspor: '7/2' -> { rt:'7', rw:'2' }. */
function pecahRtRw(teks) {
  const cocok = String(teks ?? '').match(/(\d+)\s*\/\s*(\d+)/)
  return cocok ? { rt: cocok[1], rw: cocok[2] } : { rt: '', rw: '' }
}

/** Usia bulan kalender, sama dengan `usia_bulan` di aplikasi. */
function usiaBulanKalender(lahirIso, tanggalIso) {
  const lahir = new Date(`${lahirIso}T00:00:00Z`)
  const tanggal = new Date(`${tanggalIso}T00:00:00Z`)
  if (Number.isNaN(lahir.getTime()) || Number.isNaN(tanggal.getTime()) || tanggal < lahir) {
    return null
  }
  let bulan = (tanggal.getUTCFullYear() - lahir.getUTCFullYear()) * 12
  bulan += tanggal.getUTCMonth() - lahir.getUTCMonth()
  if (tanggal.getUTCDate() < lahir.getUTCDate()) bulan -= 1
  return bulan
}

function hariBulan(tahun, bulan) {
  return new Date(Date.UTC(tahun, bulan, 0)).getUTCDate()
}

/**
 * Usia menurut kalender, sama dengan teks e-PPGBM:
 * "3 Tahun - 1 Bulan - 5 Hari".
 */
function teksUsia(lahirIso, tanggalIso) {
  const lahir = new Date(`${lahirIso}T00:00:00Z`)
  const tanggal = new Date(`${tanggalIso}T00:00:00Z`)
  if (Number.isNaN(lahir.getTime()) || Number.isNaN(tanggal.getTime()) || tanggal < lahir) return ''
  let tahun = tanggal.getUTCFullYear() - lahir.getUTCFullYear()
  let bulan = tanggal.getUTCMonth() - lahir.getUTCMonth()
  let hari = tanggal.getUTCDate() - lahir.getUTCDate()
  if (hari < 0) {
    bulan -= 1
    const bulanSebelum = tanggal.getUTCMonth() // 0-based: bulan sebelumnya
    const tahunSebelum = tanggal.getUTCFullYear()
    hari += hariBulan(tahunSebelum, bulanSebelum)
  }
  if (bulan < 0) {
    tahun -= 1
    bulan += 12
  }
  return `${tahun} Tahun - ${bulan} Bulan - ${hari} Hari`
}

/** Nama bulan Indonesia untuk kepala berkas ekspor, mis. 'November 2026'. */
function namaBulan(tahun, nomor) {
  return `${BULAN[nomor - 1] ?? nomor} ${tahun}`
}

module.exports = {
  LABEL_BB_U, LABEL_TB_U, LABEL_BB_TB,
  KODE_BB_U, KODE_TB_U, KODE_BB_TB,
  yaTidak, labelYaTidak, kodeKpsp, labelKpsp,
  beratKg, panjangCm, lilaCm, nomorRtRw, gabungRtRw, pecahRtRw,
  teksUsia, usiaBulanKalender, namaBulan,
}
