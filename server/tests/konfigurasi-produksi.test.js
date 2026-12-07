// Regresi dua temuan yang diperbaiki 2026-11-28:
//   F-X17 — CORS produksi tidak boleh mewarisi origin pengembangan.
//   F-X18 — galat parser JSON tidak boleh meneruskan teks internal Node.
// Uji ini membaca kontrak sumber, pola yang sama dengan keamanan-regresi.test.js:
// menjalankan buatAplikasi() butuh DATABASE_URL dan PostgreSQL yang hidup.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const AKAR = path.join(__dirname, '..', '..')
const baca = (p) => fs.readFileSync(path.join(AKAR, p), 'utf8')
const app = baca('server/src/app.js')

test('CORS produksi tidak memakai bawaan origin pengembangan', () => {
  assert.match(app, /process\.env\.NODE_ENV === 'production' \? '' : BAWAAN_DEV/)
  // Bawaan dev hanya boleh muncul di cabang non-produksi.
  const ekspresi = app.slice(
    app.indexOf('const asalDiizinkan'),
    app.indexOf('aplikasi.use', app.indexOf('const asalDiizinkan')),
  )
  assert.ok(!/ASAL_DIIZINKAN \|\|/.test(ekspresi), 'masih memakai || sehingga produksi jatuh ke dev')
})

test('galat parser body tidak diteruskan apa adanya', () => {
  assert.match(app, /entity\.parse\.failed/)
  assert.match(app, /entity\.too\.large/)
  assert.match(app, /muatan_tidak_sah/)
})

test('periksa-produksi menolak kunci lemah, DATABASE_URL kosong, dan loopback di dist', () => {
  const preflight = baca('server/src/bin/periksa-produksi.js')
  assert.match(preflight, /kunciRahasia\.length < 32/)
  assert.match(preflight, /!nilai\('DATABASE_URL'\)/)
  assert.match(preflight, /http:\/\/127\.0\.0\.1:3000/)
  assert.match(preflight, /http:\/\/localhost:3000/)
})
