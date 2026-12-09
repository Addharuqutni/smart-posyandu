// Uji validasi penyuntingan catatan kunjungan + pengukuran oleh Admin Desa (PATCH /kunjungan/:id).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { validasiUbahKunjungan } = require('../src/domain/kunjungan-admin')

const KONTEKS = {
  tanggalLahir: '2024-05-10',
  tanggalLama: '2026-11-11',
  statusLama: 'hadir',
  hariIni: '2026-12-09',
}

test('validasiUbahKunjungan menerima muatan kunjungan hadir lengkap beserta koma desimal', () => {
  const hasil = validasiUbahKunjungan(
    {
      tanggal_kunjungan: '2026-11-15',
      status_kehadiran: 'hadir',
      berat_kg: '12,45',
      tinggi_cm: '88,5',
      lingkar_kepala_cm: '47,2',
      lingkar_lengan_atas_cm: '15,1',
      cara_ukur_tinggi: 'berdiri',
      kpsp: 'sesuai',
      kelas_ibu_balita: true,
      mbg: false,
      catatan: '  Anak sehat dan aktif  ',
    },
    KONTEKS,
  )
  assert.equal(hasil.salah, undefined)
  assert.deepEqual(hasil.kunjungan, {
    tanggal_kunjungan: '2026-11-15',
    usia_bulan: 30,
    status_kehadiran: 'hadir',
    kpsp: 'sesuai',
    kelas_ibu_balita: true,
    mbg: false,
    catatan: 'Anak sehat dan aktif',
  })
  assert.deepEqual(hasil.pengukuran, {
    berat_kg: 12.45,
    tinggi_cm: 88.5,
    lingkar_kepala_cm: 47.2,
    lingkar_lengan_atas_cm: 15.1,
    cara_ukur_tinggi: 'berdiri',
  })
})

test('validasiUbahKunjungan menerima status tidak_hadir tanpa berat badan', () => {
  const hasil = validasiUbahKunjungan(
    {
      tanggal_kunjungan: '2026-11-12',
      status_kehadiran: 'tidak_hadir',
      catatan: 'Sedang keluar kota',
      kpsp: '',
      kelas_ibu_balita: null,
      mbg: null,
    },
    KONTEKS,
  )
  assert.equal(hasil.salah, undefined)
  assert.equal(hasil.kunjungan.status_kehadiran, 'tidak_hadir')
  assert.equal(hasil.kunjungan.kpsp, null)
  assert.equal(hasil.pengukuran, null)
})

test('validasiUbahKunjungan menolak tanggal masa depan, sebelum lahir, berat kosong, dan nilai di luar rentang', () => {
  assert.equal(
    validasiUbahKunjungan({ tanggal_kunjungan: '2026-12-10', berat_kg: 10 }, KONTEKS).salah,
    'tanggal_masa_depan',
  )
  assert.equal(
    validasiUbahKunjungan({ tanggal_kunjungan: '2024-05-01', berat_kg: 10 }, KONTEKS).salah,
    'usia_di_luar_rentang',
  )
  assert.equal(
    validasiUbahKunjungan({ status_kehadiran: 'hadir', berat_kg: '' }, KONTEKS).salah,
    'berat_wajib',
  )
  assert.equal(
    validasiUbahKunjungan({ status_kehadiran: 'hadir', berat_kg: 55 }, KONTEKS).salah,
    'pengukuran_di_luar_rentang',
  )
  assert.equal(
    validasiUbahKunjungan({ status_kehadiran: 'hadir', berat_kg: 10, lingkar_lengan_atas_cm: 45 }, KONTEKS).salah,
    'pengukuran_di_luar_rentang',
  )
  assert.equal(
    validasiUbahKunjungan({ status_kehadiran: 'hadir', berat_kg: 10, kpsp: 'lain' }, KONTEKS).salah,
    'kpsp_tidak_sah',
  )
})

test('PATCH /kunjungan/:id hanya dibuka untuk admin_desa dan menulis audit', () => {
  const sumber = fs.readFileSync(path.join(__dirname, '../src/routes/data.js'), 'utf8')
  assert.match(sumber, /router\.patch\('\/kunjungan\/:id',\s*Admin,/)
  assert.match(sumber, /tulisTerotorisasi\(\s*'pengukuran'/)
})
