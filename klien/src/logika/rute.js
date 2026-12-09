// Rute berbasis path (History API): memetakan pathname URL ke layar.
//
// Struktur URL:
// - /              -> Kanal informasi publik desa (tanpa login)
// - /app/login     -> Layar masuk petugas (atau dialihkan bila sudah login)
// - /app/<nama>    -> Layar kerja petugas (beranda, catat, validasi, dsb.)
//
// Kenapa /app/ untuk layar kerja: di Nginx produksi, path root seperti
// /masuk, /validasi, /balita, /posyandu, dan /pengguna diteruskan langsung
// ke API server (Node.js). Awalan /app/ memisahkan antarmuka dari API
// tanpa bentrok namespace dan tanpa perlu konfigurasi Nginx baru.
// ponytail: bila ingin path root untuk semua layar (/beranda, /validasi),
// pindahkan rute API ke awalan /api di server/src/app.js dan Nginx.

export const LAYAR_SAH = [
  'masuk',
  'publik', 'cek-anak',
  'beranda',
  'baru',
  'catat',
  'riwayat',
  'validasi',
  'balita',
  'posyandu',
  'konten',
  'laporan',
  'pengguna',
  'log',
]

// Riwayat bergantung pada satu balita, jadi id-nya ikut di URL agar tautan
// bisa dibuka langsung dan bertahan setelah muat ulang.
const AWALAN_RIWAYAT = '/app/riwayat/'

/** Path URL untuk sebuah layar, mis. '/app/catat' atau '/app/login'. */
export function jalurDari(layar) {
  if (layar.nama === 'publik') return '/'
  if (layar.nama === 'cek-anak') return '/cek-anak'
  if (layar.nama === 'masuk') return '/app/login'
  if (layar.nama === 'riwayat') {
    return layar.balita?.id ? `${AWALAN_RIWAYAT}${layar.balita.id}` : '/app/beranda'
  }
  return `/app/${layar.nama}`
}

/** Kompatibilitas mundur dengan nama lama. */
export const hashDari = jalurDari

/**
 * Layar dari URL (pathname atau hash warisan).
 * `bawaan` dipakai bila path kosong, tidak dikenal, atau milik peran lain.
 */
export function layarDari(lokasi, peran, bawaan, muatan) {
  const teks = String(lokasi || '').trim()
  let nama = ''
  let balitaDariUrl = null

  if (teks.includes('#')) {
    // Dukung tautan hash warisan: #/konten, #/publik, atau #publik
    const bagianHash = teks.slice(teks.indexOf('#') + 1)
    nama = bagianHash.replace(/^\/?/, '').trim()
  } else {
    // Path bersih: / (publik), /app/login (masuk), /publik (warisan), /app/<nama>
    const jalur = teks.split('?')[0].replace(/\/+$/, '') || '/'
    if (jalur === '/' || jalur === '/publik') nama = 'publik'
    else if (jalur === '/cek-anak') nama = 'cek-anak'
    else if (jalur === '/app/login' || jalur === '/masuk' || jalur === '/login') nama = 'masuk'
    // /app/riwayat/<id>: id balita dibawa di URL, bukan hanya di history.state.
    else if (jalur.startsWith(AWALAN_RIWAYAT)) {
      const id = jalur.slice(AWALAN_RIWAYAT.length)
      // Peran tetap diperiksa di bawah; id hanya memilih balita.
      nama = 'riwayat'
      if (id) balitaDariUrl = { ...(muatan?.balita ?? {}), id }
    }
    else if (jalur.startsWith('/app/')) nama = jalur.slice(5)
    else if (jalur.startsWith('/')) nama = jalur.slice(1)
  }

  if (!nama || !LAYAR_SAH.includes(nama)) return bawaan
  if (!bolehDibuka(nama, peran)) return bawaan
  return balitaDariUrl ? { nama, balita: balitaDariUrl } : { nama }
}

/** Apakah peran ini boleh membuka layar tersebut (cermin navigasi). */
export function bolehDibuka(nama, peran) {
  if (!peran) return ['masuk', 'publik', 'cek-anak'].includes(nama)
  if (peran === 'kader') return ['beranda', 'baru', 'catat', 'riwayat', 'konten'].includes(nama)
  if (peran === 'nakes') return ['validasi', 'balita', 'riwayat', 'konten'].includes(nama)
  if (peran === 'admin_desa') return ['balita', 'riwayat', 'laporan', 'posyandu', 'pengguna', 'konten', 'log'].includes(nama)
  return false
}
