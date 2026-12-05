// Regresi: kunjungan publik tanpa jejak sesi tidak boleh memanggil GET /saya.
// Sebelumnya setiap pembukaan beranda memicu 401 di konsol peramban.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const kode = readFileSync(fileURLToPath(new URL('../Aplikasi.jsx', import.meta.url)), 'utf8')

describe('pemeriksaan sesi awal', () => {
  it('melewati /saya bila tidak ada pengguna tersimpan', () => {
    const blok = kode.slice(kode.indexOf('async function periksa()'))
    expect(blok.slice(0, 400)).toContain('bacaPengguna()')
    expect(blok.indexOf('bacaPengguna()')).toBeLessThan(blok.indexOf('await saya()'))
  })
})
