// Regresi: seeder demo pernah membuat NIK 15 digit ("33" + 13 digit) sehingga
// API menyembunyikan NIK walau kolomnya terisi. Aturan aplikasi: 16 digit.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const sumber = fs.readFileSync(
  path.join(__dirname, '..', 'src', 'db', 'demo.js'),
  'utf8',
)

test('setiap NIK demo dibentuk 16 digit', () => {
  const baris = sumber.split('\n').filter((b) => b.includes("`33${String("))
  assert.ok(baris.length >= 2, 'pembangkit NIK demo tidak ditemukan')
  for (const b of baris) {
    assert.match(b, /padStart\(14, '0'\)/, `NIK demo bisa < 16 digit: ${b.trim()}`)
  }
})
