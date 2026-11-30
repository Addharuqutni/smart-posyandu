// Penjaga SEO: halaman yang sengaja noindex tidak boleh masuk sitemap.
// /cek-anak memuat data balita lewat nama/NIK + tanggal lahir; Nginx sudah
// mengirim X-Robots-Tag noindex, jadi mendaftarkannya ke sitemap hanya
// mengundang Googlebot merayapi halaman yang kita minta jangan diindeks.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const sitemap = readFileSync(
  fileURLToPath(new URL('../../public/sitemap.xml', import.meta.url)),
  'utf8',
)

describe('sitemap hanya berisi halaman yang boleh diindeks', () => {
  it('tidak memuat /cek-anak', () => {
    expect(sitemap).not.toContain('/cek-anak')
  })

  it('memuat beranda kanonik', () => {
    expect(sitemap).toContain('<loc>https://posyandudesaketenger.my.id/</loc>')
  })
})
