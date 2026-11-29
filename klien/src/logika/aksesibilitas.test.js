import { describe, expect, it } from 'vitest'
import {
  BAWAAN,
  UKURAN,
  bacaPreferensi,
  langkahUkuran,
  terapkanPreferensi,
} from './aksesibilitas.js'

/** Pengganti localStorage sederhana, tanpa DOM. */
function simpanPalsu(isi = null) {
  let nilai = isi
  return {
    getItem: () => nilai,
    setItem: (_k, v) => {
      nilai = v
    },
  }
}

/** Pengganti documentElement: cukup dataset + style.fontSize. */
function akarPalsu() {
  return { dataset: {}, style: { fontSize: '' } }
}

describe('preferensi aksesibilitas', () => {
  it('nilai rusak atau kosong jatuh ke bawaan', () => {
    expect(bacaPreferensi(simpanPalsu(null))).toEqual(BAWAAN)
    expect(bacaPreferensi(simpanPalsu('bukan json'))).toEqual(BAWAAN)
    expect(bacaPreferensi(simpanPalsu('{"ukuran":999}')).ukuran).toBe(BAWAAN.ukuran)
  })

  it('membaca nilai tersimpan dengan tipe yang benar', () => {
    const p = bacaPreferensi(simpanPalsu(JSON.stringify({ kontras: true, gelap: true, ukuran: 125, stabilo: true })))
    expect(p).toMatchObject({ kontras: true, gelap: true, ukuran: 125, stabilo: true, panduan: false })
  })

  it('menerapkan atribut dan ukuran font ke akar', () => {
    const akar = akarPalsu()
    terapkanPreferensi({ ...BAWAAN, gelap: true, kontras: true, ukuran: 125, stabilo: true }, akar)
    expect(akar.dataset).toMatchObject({ tema: 'gelap', kontras: 'tinggi', stabilo: 'aktif', panduan: 'mati' })
    expect(akar.style.fontSize).toBe('125%')
  })

  it('mematikan preferensi menghapus atributnya', () => {
    const akar = akarPalsu()
    terapkanPreferensi({ ...BAWAAN, gelap: true }, akar)
    terapkanPreferensi({ ...BAWAAN, gelap: false }, akar)
    expect(akar.dataset.tema).toBeUndefined()
    expect(akar.style.fontSize).toBe('100%')
  })

  it('A+ / A− berhenti di ujung, tidak berputar', () => {
    expect(langkahUkuran(87.5, -1)).toBe(UKURAN[0])
    expect(langkahUkuran(87.5, 1)).toBe(100)
    expect(langkahUkuran(100, 1)).toBe(125)
    expect(langkahUkuran(125, 1)).toBe(125)
    expect(langkahUkuran(100, -1)).toBe(87.5)
  })
})
