// Penjaga widget aksesibilitas. Bentuknya mudah rusak tanpa terasa: panel yang
// dibuat lewat script tidak bisa dijangkau keyboard, tombol tanpa aria-expanded
// tidak mengumumkan keadaannya, dan aksi yang hilang berarti janji "semua
// pengaturan" di situs desa tidak ditepati.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sumber = readFileSync(new URL('../antarmuka/ToolbarAkses.jsx', import.meta.url), 'utf8')

/** Label aksi yang wajib ada, urut seperti panel referensi desa. */
const AKSI = [
  'Kontras', 'Mode Gelap', 'Perbesar Font', 'Font Standar', 'Perkecil Font',
  'Stabilo', 'Garis Panduan', 'Reset',
]

describe('widget aksesibilitas', () => {
  it('tombol pembuka mengumumkan keadaan panel', () => {
    expect(sumber).toMatch(/aria-expanded=\{buka\}/)
    expect(sumber).toMatch(/aria-controls=\{idPanel\}/)
    expect(sumber).toMatch(/aria-label="Pengaturan aksesibilitas"/)
  })

  it('panel tetap di DOM dan disembunyikan lewat hidden', () => {
    expect(sumber).toMatch(/hidden=\{!buka\}/)
    // Dibuat lewat createElement berarti tidak ada di pohon React saat SSR.
    expect(sumber).not.toMatch(/createElement\(['"]section/)
  })

  it('kedelapan aksi tersedia', () => {
    for (const teks of AKSI) expect(sumber).toContain(`teks="${teks}"`)
  })

  it('Escape menutup panel dan mengembalikan fokus', () => {
    expect(sumber).toMatch(/e\.key !== 'Escape'/)
    expect(sumber).toMatch(/tombolUtama\.current\?\.focus\(\)/)
  })

  it('perubahan diumumkan ke pembaca layar', () => {
    expect(sumber).toMatch(/aria-live="polite"/)
    expect(sumber).toMatch(/role="status"/)
  })
})
