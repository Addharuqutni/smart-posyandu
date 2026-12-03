// Uji murni untuk jadwal pencadangan dan retensi berkas.
// Tidak menyentuh basis data maupun berkas: semua fungsi di sini murni.

const test = require('node:test')
const assert = require('node:assert')

process.env.KUNCI_RAHASIA = 'kunci-uji'

const { msKeBerikutnyaWib, msKeAkhirBulanWib, perluCatchUp } = require('../src/jobs/jadwal')
const { berkasDisimpan, namaSah, AWALAN_PENGAMAN } = require('../src/jobs/cadangan')

const HARI = 24 * 3600 * 1000
const WIB = 7 * 3600 * 1000

/** Waktu UTC untuk pukul `jam` WIB pada tanggal tertentu. */
function wib(iso, jam) {
  return Date.parse(`${iso}T00:00:00.000Z`) - WIB + jam * 3600 * 1000
}

test('jadwal menunjuk 02.00 WIB berikutnya saat masih pagi', () => {
  const sekarang = wib('2026-11-01', 1) // 01.00 WIB
  const jeda = msKeBerikutnyaWib(2, sekarang)
  assert.strictEqual(jeda, 3600 * 1000)
})

test('jadwal menunjuk hari berikutnya bila 02.00 WIB sudah lewat', () => {
  const sekarang = wib('2026-11-01', 3) // 03.00 WIB
  const jeda = msKeBerikutnyaWib(2, sekarang)
  assert.strictEqual(jeda, 23 * 3600 * 1000)
})

test('jadwal tepat pada 02.00 WIB menunggu 24 jam, bukan 0', () => {
  const sekarang = wib('2026-11-01', 2)
  assert.strictEqual(msKeBerikutnyaWib(2, sekarang), HARI)
})

test('jadwal 02.00 WIB jatuh pada 19.00 UTC hari sebelumnya', () => {
  const sekarang = wib('2026-11-01', 1)
  const target = sekarang + msKeBerikutnyaWib(2, sekarang)
  const d = new Date(target)
  assert.strictEqual(d.getUTCHours(), 19)
  assert.strictEqual(d.getUTCDate(), 31)
})

test('jadwal bulanan menunjuk akhir bulan berjalan pukul 02.00 WIB', () => {
  const sekarang = wib('2026-11-10', 12) // 10 Nov 12.00 WIB
  const jeda = msKeAkhirBulanWib(2, sekarang)
  const target = new Date(sekarang + jeda)
  // 30 Nov 2026 02.00 WIB = 29 Nov 19.00 UTC
  assert.strictEqual(target.toISOString(), '2026-11-29T19:00:00.000Z')
})

test('jadwal bulanan menunjuk akhir bulan pendek (Februari kabisat)', () => {
  const sekarang = wib('2028-02-01', 0)
  const target = new Date(sekarang + msKeAkhirBulanWib(2, sekarang))
  assert.strictEqual(target.toISOString(), '2028-02-28T19:00:00.000Z') // 29 Feb 02.00 WIB
})

test('jadwal bulanan melompat ke bulan berikutnya bila sudah lewat', () => {
  const sekarang = wib('2026-11-30', 3) // 30 Nov 03.00 WIB, sudah lewat 02.00
  const target = new Date(sekarang + msKeAkhirBulanWib(2, sekarang))
  assert.strictEqual(target.toISOString(), '2026-12-30T19:00:00.000Z') // 31 Des 02.00 WIB
})

test('jadwal bulanan tepat pada 02.00 akhir bulan menunggu bulan berikutnya', () => {
  const sekarang = wib('2026-11-30', 2)
  const target = new Date(sekarang + msKeAkhirBulanWib(2, sekarang))
  assert.strictEqual(target.getUTCMonth(), 11) // Desember
})

test('jadwal bulanan melewati pergantian tahun', () => {
  const sekarang = wib('2026-12-31', 5)
  const target = new Date(sekarang + msKeAkhirBulanWib(2, sekarang))
  assert.strictEqual(target.toISOString(), '2027-01-30T19:00:00.000Z') // 31 Jan 2027 02.00 WIB
})

test('catch up bila belum ada cadangan sama sekali', () => {
  assert.strictEqual(perluCatchUp(null), true)
})

test('catch up bila cadangan terakhir sebelum akhir bulan terakhir', () => {
  const sekarang = wib('2026-12-15', 12)
  // Cadangan 30 Nov 02.00 WIB; jadwal terakhir 30 Nov 02.00 WIB -> tidak perlu.
  assert.strictEqual(perluCatchUp(wib('2026-11-30', 2) + 1000, sekarang), false)
  // Cadangan 31 Okt 02.00 WIB -> jadwal 30 Nov terlewat -> perlu.
  assert.strictEqual(perluCatchUp(wib('2026-10-31', 2), sekarang), true)
})

test('catch up hanya sekali per bulan, berapa pun kali server restart', () => {
  const sekarang = wib('2026-12-15', 12)
  const setelahCadanganSusulan = wib('2026-12-15', 12)
  assert.strictEqual(perluCatchUp(setelahCadanganSusulan, sekarang), false)
  assert.strictEqual(perluCatchUp(setelahCadanganSusulan, sekarang + 6 * HARI), false)
})

test('catch up pada hari terakhir bulan setelah jam 02.00', () => {
  const sekarang = wib('2026-11-30', 7)
  // Cadangan terakhir 31 Okt 02.00 WIB; 30 Nov 02.00 sudah lewat -> perlu.
  assert.strictEqual(perluCatchUp(wib('2026-10-31', 2), sekarang), true)
  // Cadangan terakhir 30 Nov 02.00 WIB -> sudah memenuhi jadwal bulan ini.
  assert.strictEqual(perluCatchUp(wib('2026-11-30', 2), sekarang), false)
})

test('nama cadangan pengaman diterima sebagai nama yang sah', () => {
  assert.strictEqual(namaSah(`${AWALAN_PENGAMAN}-2026-11-30T02-00-00-000Z.json.gz.enc`), true)
  assert.strictEqual(namaSah('posyandu-2026-11-30T02-00-00-000Z.json.gz.enc'), true)
})

test('retensi menyimpan 7 harian, 4 mingguan, 3 bulanan', () => {
  const sekarang = Date.parse('2026-11-30T10:00:00.000Z')
  const daftar = []
  // 40 hari berurutan, satu berkas per hari.
  for (let i = 0; i < 40; i += 1) {
    const ms = sekarang - i * HARI
    daftar.push({
      nama: `posyandu-${new Date(ms).toISOString().replace(/[:.]/g, '-')}.json.gz.enc`,
      dibuat_pada_ms: ms,
    })
  }
  const disimpan = berkasDisimpan(daftar, sekarang)
  // 7 hari terakhir + sisanya dari aturan mingguan/bulanan, jauh lebih sedikit
  // dari 40 berkas.
  assert.ok(disimpan.length >= 7)
  assert.ok(disimpan.length <= 14, `disimpan ${disimpan.length}`)
  // Berkas terbaru selalu disimpan.
  assert.ok(disimpan.includes(daftar[0].nama))
  // Berkas paling tua tidak disimpan.
  assert.ok(!disimpan.includes(daftar[39].nama))
})

test('retensi menyimpan hanya 3 cadangan pengaman terbaru', () => {
  const sekarang = Date.parse('2026-11-30T10:00:00.000Z')
  const daftar = []
  for (let i = 0; i < 10; i += 1) {
    daftar.push({
      nama: `${AWALAN_PENGAMAN}-${new Date(sekarang - i * HARI).toISOString().replace(/[:.]/g, '-')}.json.gz.enc`,
      dibuat_pada_ms: sekarang - i * HARI,
    })
  }
  const disimpan = berkasDisimpan(daftar, sekarang)
  const pengaman = disimpan.filter((n) => n.startsWith(`${AWALAN_PENGAMAN}-`))
  assert.strictEqual(pengaman.length, 3)
  assert.ok(disimpan.includes(daftar[0].nama))
  assert.ok(!disimpan.includes(daftar[3].nama))
})

test('cadangan pengaman yang masih baru tidak pernah dihapus', () => {
  const sekarang = Date.parse('2026-11-30T10:00:00.000Z')
  const daftar = []
  // 5 pengaman, semuanya masih di bawah 24 jam.
  for (let i = 0; i < 5; i += 1) {
    daftar.push({
      nama: `${AWALAN_PENGAMAN}-${new Date(sekarang - i * 3600_000).toISOString().replace(/[:.]/g, '-')}.json.gz.enc`,
      dibuat_pada_ms: sekarang - i * 3600_000,
    })
  }
  const disimpan = berkasDisimpan(daftar, sekarang)
  assert.strictEqual(disimpan.filter((n) => n.startsWith(`${AWALAN_PENGAMAN}-`)).length, 5)
})

test('daftar kosong tidak menghapus apa pun', () => {
  assert.deepStrictEqual(berkasDisimpan([], Date.now()), [])
})
