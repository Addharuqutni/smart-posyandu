// Penjaga bundel awal: warga yang hanya membuka kanal publik tidak boleh
// mengunduh layar kader, Dexie, atau Chart.js. Dulu semuanya diimpor statis,
// jadi halaman jadwal ikut membawa ±216 KB; setelah dipisah ±114 KB.
//
// Uji ini membaca sumber, bukan hasil bangun, supaya gagal cepat saat seseorang
// mengembalikan `import Beranda from ...` yang terlihat tidak berbahaya.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const sumber = readFileSync(
  fileURLToPath(new URL('../Aplikasi.jsx', import.meta.url)),
  'utf8',
)
const kode = sumber
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

describe('bundel awal kanal publik tetap ringan', () => {
  it('layar petugas tidak diimpor statis', () => {
    for (const layar of [
      'Beranda',
      'Catat',
      'BalitaBaru',
      'Validasi',
      'Pengguna',
      'LogAktivitas',
      'KelolaBalita',
      'KelolaPosyandu',
      'KelolaKonten',
      'Riwayat',
      'Laporan',
    ]) {
      expect(kode).not.toMatch(new RegExp(`import\\s+${layar}\\s+from`))
      expect(kode).toMatch(new RegExp(`lazy\\(\\(\\)\\s*=>\\s*import\\('\\./antarmuka/${layar}\\.jsx'\\)\\)`))
    }
  })

  it('Dexie dan mesin sinkron hanya lewat impor dinamis', () => {
    expect(kode).not.toMatch(/from '\.\/penyimpanan\/db\.js'/)
    expect(kode).not.toMatch(/from '\.\/logika\/sinkron\.js'/)
    expect(kode).toMatch(/import\('\.\/penyimpanan\/db\.js'\)/)
    expect(kode).toMatch(/import\('\.\/logika\/sinkron\.js'\)/)
  })

  it('pintu depan warga tetap dimuat langsung', () => {
    for (const layar of ['Masuk', 'KanalPublik', 'CekAnak']) {
      expect(kode).toMatch(new RegExp(`import\\s+${layar}\\s+from`))
    }
  })
})
