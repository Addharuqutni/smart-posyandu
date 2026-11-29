// Penjaga gerak: animasi dekoratif tidak boleh membuat konten tak terbaca.
// Kegagalan nyata yang pernah terjadi: sorotan stabilo menaruh pita kuning
// menimpa huruf, dan section diberi reveal padahal sudah terlihat saat paint
// pertama sehingga judulnya tampil pudar.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../antarmuka/gaya.css', import.meta.url), 'utf8')
const kanal = readFileSync(new URL('../antarmuka/KanalPublik.jsx', import.meta.url), 'utf8')

describe('gerak menghormati reduced-motion', () => {
  it('reveal hanya aktif tanpa preferensi reduce', () => {
    const blok = css.slice(css.indexOf('.muncul {'), css.indexOf('.muncul {') + 400)
    expect(blok).toMatch(/animation-timeline: view\(\)/)
    // Aturan reveal harus berada di dalam @media no-preference.
    const sebelum = css.lastIndexOf('prefers-reduced-motion: no-preference', css.indexOf('.muncul {'))
    expect(sebelum).toBeGreaterThan(-1)
    expect(css.indexOf('.muncul {') - sebelum).toBeLessThan(400)
  })

  it('grafik langsung penuh saat reduce', () => {
    const reduce = css.slice(css.indexOf('prefers-reduced-motion: reduce'))
    expect(reduce).toContain('.garis-grafik')
    expect(reduce).toContain('stroke-dashoffset: 0')
    expect(reduce).toContain('.titik-grafik')
  })

  it('tanpa dukungan animation-timeline tidak ada opacity nol', () => {
    // Opacity awal hanya boleh datang dari keyframe (animation-fill-mode),
    // bukan deklarasi diam yang menyembunyikan konten di peramban lama.
    const deklarasi = css.match(/\.muncul\s*{[^}]*}/s)?.[0] ?? ''
    expect(deklarasi).not.toMatch(/opacity\s*:/)
  })

  it('section yang terlihat saat paint pertama tidak memakai reveal', () => {
    // Satu-satunya section yang boleh langsung terlihat adalah pengumuman
    // (tepat di bawah hero); ia harus tampil tanpa kelas `.muncul`.
    const idx = kanal.indexOf('id="pengumuman"')
    const kelas = kanal.slice(idx, idx + 400)
    expect(kelas).toContain('bg-kartu py-14')
    expect(kelas).not.toContain('muncul ')
  })
})
