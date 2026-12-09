// Unduh berkas panduan PDF per peran (Kader, Nakes, Admin) dari `docs/panduan/`.
//
// Menggunakan daftar putih (whitelist) statis agar tidak mungkin terjadi
// path traversal dari parameter URL. Berkas tetap tinggal di `docs/panduan/`
// sebagai sumber tunggal tanpa perlu diduplikasi ke `klien/public/`.

const fs = require('node:fs')
const path = require('node:path')
const express = require('express')

const router = express.Router()

const FOLDER_PANDUAN = path.resolve(__dirname, '..', '..', '..', 'docs', 'panduan')

const DAFTAR_PANDUAN = [
  {
    kode: 'kader',
    peran: 'Kader Posyandu',
    judul: 'Panduan Kader Posyandu',
    deskripsi: 'Langkah mendaftar balita baru, mencatat penimbangan luring di tablet, melihat riwayat anak, dan sinkronisasi data.',
    nama_berkas: 'Panduan-Smart-Posyandu-Kader.pdf',
  },
  {
    kode: 'nakes',
    peran: 'Tenaga Kesehatan',
    judul: 'Panduan Tenaga Kesehatan (Nakes)',
    deskripsi: 'Tata cara memvalidasi kunjungan posyandu, memantau status gizi WHO, menyetujui jadwal publik, dan mencatat tindak lanjut.',
    nama_berkas: 'Panduan-Smart-Posyandu-Nakes.pdf',
  },
  {
    kode: 'admin',
    peran: 'Admin Desa',
    judul: 'Panduan Admin Desa',
    deskripsi: 'Panduan kelola data balita & impor e-PPGBM, akun petugas, posyandu, konten kanal publik, rekap bulanan, dan cadangan data.',
    nama_berkas: 'Panduan-Smart-Posyandu-Admin.pdf',
  },
]

const PETA_PANDUAN = new Map(DAFTAR_PANDUAN.map((item) => [item.kode, item]))

function jalurBerkas(item) {
  return path.join(FOLDER_PANDUAN, item.nama_berkas)
}

function ringkasanPanduan() {
  return DAFTAR_PANDUAN.map((item) => {
    let ukuran = null
    let tersedia = false
    try {
      const stat = fs.statSync(jalurBerkas(item))
      if (stat.isFile()) {
        ukuran = stat.size
        tersedia = true
      }
    } catch {
      tersedia = false
    }
    return {
      kode: item.kode,
      peran: item.peran,
      judul: item.judul,
      deskripsi: item.deskripsi,
      nama_berkas: item.nama_berkas,
      format: 'PDF',
      ukuran_byte: ukuran,
      tersedia,
    }
  })
}

router.get('/panduan', (_minta, balas) => {
  balas.setHeader('Cache-Control', 'public, max-age=300')
  balas.json({ panduan: ringkasanPanduan() })
})

router.get('/panduan/:kode', (minta, balas) => {
  const kode = String(minta.params.kode || '').toLowerCase()
  const item = PETA_PANDUAN.get(kode)
  if (!item) {
    return balas.status(404).json({ detail: 'panduan_tidak_ditemukan' })
  }
  const berkas = jalurBerkas(item)
  if (!fs.existsSync(berkas)) {
    return balas.status(404).json({ detail: 'berkas_panduan_tidak_tersedia' })
  }
  const disposisi = minta.query.lihat === '1' ? 'inline' : 'attachment'
  balas.setHeader('Content-Type', 'application/pdf')
  balas.setHeader('Content-Disposition', `${disposisi}; filename="${item.nama_berkas}"`)
  balas.setHeader('Cache-Control', 'public, max-age=3600')
  balas.sendFile(berkas)
})

module.exports = router
module.exports.DAFTAR_PANDUAN = DAFTAR_PANDUAN
module.exports.ringkasanPanduan = ringkasanPanduan
