// Validasi murni untuk penyuntingan catatan kunjungan + pengukuran oleh Admin Desa.
// Tidak menyentuh basis data sehingga mudah diuji unit.

const { kunjunganDiterima, hariIniWib, tanggalSah } = require('./usia')
const { usiaBulanKalender } = require('./eppgbm')

const RENTANG_UKUR = {
  berat_kg: [1, 40],
  tinggi_cm: [30, 130],
  lingkar_kepala_cm: [25, 60],
  lingkar_lengan_atas_cm: [8, 30],
}

const LABEL_UKUR = {
  berat_kg: 'Berat (kg)',
  tinggi_cm: 'Tinggi (cm)',
  lingkar_kepala_cm: 'Lingkar kepala (cm)',
  lingkar_lengan_atas_cm: 'LiLA (cm)',
}

const KPSP_SAH = new Set(['sesuai', 'meragukan', 'penyimpangan'])
const CARA_UKUR_SAH = new Set(['terlentang', 'berdiri'])
const STATUS_HADIR_SAH = new Set(['hadir', 'tidak_hadir'])

function angkaOpsional(nilai) {
  if (nilai === undefined || nilai === null || nilai === '') return { ok: true, nilai: null }
  const teks = String(nilai).trim().replace(',', '.')
  if (!teks) return { ok: true, nilai: null }
  const angka = Number(teks)
  if (!Number.isFinite(angka)) return { ok: false }
  return { ok: true, nilai: angka }
}

function booleanOpsional(nilai) {
  if (nilai === undefined || nilai === null || nilai === '') return { ok: true, nilai: null }
  if (nilai === true || nilai === 'true') return { ok: true, nilai: true }
  if (nilai === false || nilai === 'false') return { ok: true, nilai: false }
  return { ok: false }
}

/**
 * Validasi muatan PATCH `/kunjungan/:id` dari Admin Desa.
 *
 * @param {object} body Muatan JSON dari klien
 * @param {object} konteks
 * @param {string} konteks.tanggalLahir Tanggal lahir balita ('YYYY-MM-DD')
 * @param {string} konteks.tanggalLama Tanggal kunjungan tersimpan ('YYYY-MM-DD')
 * @param {string} [konteks.statusLama='hadir'] Status kehadiran tersimpan
 * @param {string} [konteks.hariIni] Tanggal hari ini WIB ('YYYY-MM-DD')
 */
function validasiUbahKunjungan(body, {
  tanggalLahir,
  tanggalLama,
  statusLama = 'hadir',
  hariIni = hariIniWib(),
}) {
  const b = body && typeof body === 'object' ? body : {}

  const tanggal = b.tanggal_kunjungan !== undefined
    ? String(b.tanggal_kunjungan ?? '').trim()
    : tanggalLama
  if (!tanggalSah(tanggal)) {
    return { salah: 'tanggal_tidak_sah', pesan: 'Format tanggal kunjungan tidak sah.' }
  }
  if (tanggal > hariIni) {
    return { salah: 'tanggal_masa_depan', pesan: 'Tanggal kunjungan tidak boleh melewati hari ini.' }
  }
  if (!kunjunganDiterima(tanggalLahir, tanggal)) {
    return {
      salah: 'usia_di_luar_rentang',
      pesan: 'Tanggal kunjungan harus sejak tanggal lahir dan maksimal usia 84 bulan (7 tahun).',
    }
  }
  const usiaBulan = usiaBulanKalender(tanggalLahir, tanggal)
  if (usiaBulan == null || usiaBulan < 0) {
    return { salah: 'usia_di_luar_rentang', pesan: 'Tanggal kunjungan sebelum tanggal lahir balita.' }
  }

  const statusKehadiran = b.status_kehadiran !== undefined
    ? String(b.status_kehadiran ?? '').trim()
    : statusLama
  if (!STATUS_HADIR_SAH.has(statusKehadiran)) {
    return { salah: 'status_kehadiran_tidak_sah', pesan: 'Status kehadiran harus hadir atau tidak_hadir.' }
  }

  let kpsp
  if (b.kpsp !== undefined) {
    const teksKpsp = b.kpsp === null ? '' : String(b.kpsp).trim()
    if (!teksKpsp) {
      kpsp = null
    } else if (!KPSP_SAH.has(teksKpsp)) {
      return { salah: 'kpsp_tidak_sah', pesan: 'Nilai KPSP harus sesuai, meragukan, atau penyimpangan.' }
    } else {
      kpsp = teksKpsp
    }
  }

  let kelasIbu
  if (b.kelas_ibu_balita !== undefined) {
    const cek = booleanOpsional(b.kelas_ibu_balita)
    if (!cek.ok) return { salah: 'muatan_tidak_sah', pesan: 'Nilai Kelas Ibu Balita tidak sah.' }
    kelasIbu = cek.nilai
  }

  let mbg
  if (b.mbg !== undefined) {
    const cek = booleanOpsional(b.mbg)
    if (!cek.ok) return { salah: 'muatan_tidak_sah', pesan: 'Nilai MBG tidak sah.' }
    mbg = cek.nilai
  }

  let catatan
  if (b.catatan !== undefined) {
    if (b.catatan === null || b.catatan === '') {
      catatan = null
    } else if (typeof b.catatan !== 'string' || b.catatan.trim().length > 500) {
      return { salah: 'catatan_terlalu_panjang', pesan: 'Catatan maksimal 500 karakter.' }
    } else {
      catatan = b.catatan.trim() || null
    }
  }

  const kunjungan = {
    tanggal_kunjungan: tanggal,
    usia_bulan: usiaBulan,
    status_kehadiran: statusKehadiran,
    ...(kpsp !== undefined ? { kpsp } : {}),
    ...(kelasIbu !== undefined ? { kelas_ibu_balita: kelasIbu } : {}),
    ...(mbg !== undefined ? { mbg } : {}),
    ...(catatan !== undefined ? { catatan } : {}),
  }

  if (statusKehadiran === 'tidak_hadir') {
    return { kunjungan, pengukuran: null }
  }

  const sumberUkur = b.pengukuran && typeof b.pengukuran === 'object' ? b.pengukuran : b
  const ukur = {}
  const salahRentang = []
  for (const [kolom, [min, maks]] of Object.entries(RENTANG_UKUR)) {
    const hasil = angkaOpsional(sumberUkur[kolom])
    if (!hasil.ok) {
      return { salah: 'pengukuran_tidak_sah', pesan: `${LABEL_UKUR[kolom]} harus berupa angka.` }
    }
    if (hasil.nilai !== null && (hasil.nilai < min || hasil.nilai > maks)) {
      salahRentang.push(`${LABEL_UKUR[kolom]} (${min}–${maks})`)
    }
    ukur[kolom] = hasil.nilai
  }

  if (ukur.berat_kg === null) {
    return { salah: 'berat_wajib', pesan: 'Berat badan wajib diisi untuk kunjungan hadir.' }
  }
  if (salahRentang.length > 0) {
    return {
      salah: 'pengukuran_di_luar_rentang',
      pesan: `${salahRentang.join(', ')} di luar rentang wajar.`,
    }
  }

  let caraUkur = null
  if (sumberUkur.cara_ukur_tinggi !== undefined && sumberUkur.cara_ukur_tinggi !== null && sumberUkur.cara_ukur_tinggi !== '') {
    const teksCara = String(sumberUkur.cara_ukur_tinggi).trim()
    if (!CARA_UKUR_SAH.has(teksCara)) {
      return { salah: 'cara_ukur_tidak_sah', pesan: 'Cara ukur tinggi harus terlentang atau berdiri.' }
    }
    caraUkur = teksCara
  }
  ukur.cara_ukur_tinggi = caraUkur

  return { kunjungan, pengukuran: ukur }
}

module.exports = {
  RENTANG_UKUR,
  validasiUbahKunjungan,
}
