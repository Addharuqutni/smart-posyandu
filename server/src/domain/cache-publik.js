// Cache ringan di memori untuk endpoint baca publik (/konten-publik dan
// /posyandu/publik). Membebaskan PostgreSQL dari kueri berulang setiap warga
// membuka beranda, sekaligus langsung dibersihkan begitu admin/nakes mengubah
// konten atau Posyandu.

const TTL_BAWAAN_MS = 60_000
const penyimpanan = new Map()

/**
 * Ambil nilai dari cache bila belum kedaluwarsa; bila tidak ada, jalankan
 * `pemuat()` dan simpan hasilnya. Mengembalikan nilai dan status hit.
 */
async function ambil(kunci, pemuat, ttlMs = TTL_BAWAAN_MS) {
  const kini = Date.now()
  const ada = penyimpanan.get(kunci)
  if (ada && ada.kadaluarsa > kini) {
    return ada.nilai
  }
  const nilai = await pemuat()
  penyimpanan.set(kunci, { nilai, kadaluarsa: kini + ttlMs })
  return nilai
}

/** Hapus semua entri cache yang kuncinya diawali `awalan` (kosong = semua). */
function kosongkan(awalan = '') {
  if (!awalan) {
    penyimpanan.clear()
    return
  }
  for (const kunci of penyimpanan.keys()) {
    if (kunci.startsWith(awalan)) penyimpanan.delete(kunci)
  }
}

module.exports = { ambil, kosongkan, TTL_BAWAAN_MS }
