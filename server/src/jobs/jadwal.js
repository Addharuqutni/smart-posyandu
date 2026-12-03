// Jadwal pencadangan: pukul 02.00 WIB (UTC+7) pada HARI TERAKHIR setiap
// bulan, bukan "24 jam sejak proses hidup". Versi sebelumnya harian dan
// memakai setInterval; restart server menunda cadangan berikutnya satu putaran
// penuh. Fungsi di sini murni supaya bisa diuji tanpa menunggu jam nyata.

const WIB_MS = 7 * 3600_000
const HARI_MS = 24 * 3600_000

/** Milidetik sampai pukul `jamWib` berikutnya. Dipakai penarikan konten harian. */
function msKeBerikutnyaWib(jamWib = 2, sekarang = Date.now()) {
  const lokal = sekarang + WIB_MS
  const awalHariIni = Math.floor(lokal / HARI_MS) * HARI_MS
  let target = awalHariIni + jamWib * 3600_000
  if (target <= lokal) target += HARI_MS
  return target - lokal
}

/** Epoch ms pukul `jamWib` WIB pada hari terakhir bulan `bulan` (0-11). */
function akhirBulanWib(tahun, bulan, jamWib) {
  // Date.UTC(y, m + 1, 0) = hari terakhir bulan m; bulan di luar 0-11 ikut
  // bergulir, jadi bulan -1 / 12 tetap benar.
  return Date.UTC(tahun, bulan + 1, 0, jamWib) - WIB_MS
}

/** Milidetik sampai akhir bulan berikutnya pukul `jamWib` WIB. */
function msKeAkhirBulanWib(jamWib = 2, sekarang = Date.now()) {
  const l = new Date(sekarang + WIB_MS)
  let target = akhirBulanWib(l.getUTCFullYear(), l.getUTCMonth(), jamWib)
  if (target <= sekarang) target = akhirBulanWib(l.getUTCFullYear(), l.getUTCMonth() + 1, jamWib)
  return target - sekarang
}

/** Epoch ms jadwal akhir bulan terakhir yang sudah lewat. */
function akhirBulanTerakhirWib(jamWib = 2, sekarang = Date.now()) {
  const l = new Date(sekarang + WIB_MS)
  const target = akhirBulanWib(l.getUTCFullYear(), l.getUTCMonth(), jamWib)
  return target <= sekarang ? target : akhirBulanWib(l.getUTCFullYear(), l.getUTCMonth() - 1, jamWib)
}

/**
 * Cadangan terakhir lebih tua dari jadwal akhir bulan terakhir (atau belum
 * ada sama sekali)? Hanya satu putaran susulan per jadwal yang terlewat,
 * jadi restart berkali-kali dalam bulan yang sama tidak mencadangkan ulang.
 */
function perluCatchUp(cadanganTerakhirMs, sekarang = Date.now()) {
  if (!cadanganTerakhirMs) return true
  return cadanganTerakhirMs < akhirBulanTerakhirWib(2, sekarang)
}

module.exports = {
  msKeBerikutnyaWib,
  msKeAkhirBulanWib,
  akhirBulanTerakhirWib,
  perluCatchUp,
  HARI_MS,
  WIB_MS,
}
