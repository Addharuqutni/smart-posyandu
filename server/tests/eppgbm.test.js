// Uji pemetaan e-PPGBM (KETENGER OKT/NOV) dan rumus z-skor WHO.
// Murni: tidak butuh basis data.
const test = require('node:test')
const assert = require('node:assert/strict')

const {
  KODE_BB_U, KODE_TB_U, KODE_BB_TB, yaTidak, labelYaTidak, kodeKpsp, labelKpsp,
  beratKg, panjangCm, lilaCm, nomorRtRw, gabungRtRw, pecahRtRw, teksUsia,
  usiaBulanKalender,
} = require('../src/domain/eppgbm')
const {
  hitungStatusWho, naikBeratBadan, usiaBulanDesimal, tinggiTerkoreksi,
  statusBBU, statusTBU, statusBBTB,
} = require('../src/domain/status_who')

test('label e-PPGBM bolak-balik', () => {
  assert.equal(KODE_BB_U['SANGAT KURANG'], 'sangat_kurang')
  assert.equal(KODE_BB_U['RISIKO LEBIH'], 'risiko_lebih')
  assert.equal(KODE_TB_U['SANGAT PENDEK'], 'sangat_pendek')
  assert.equal(KODE_BB_TB['RISIKO GIZI LEBIH'], 'risiko_gizi_lebih')
  assert.equal(KODE_BB_TB.OBESITAS, 'obesitas')
  assert.equal(KODE_BB_TB.OUTLIER, 'outlier')
})

test('ya/tidak dan KPSP menyimpan null untuk yang tidak diperiksa', () => {
  assert.equal(yaTidak('Ya'), true)
  assert.equal(yaTidak('Tidak'), false)
  assert.equal(yaTidak('-'), null)
  assert.equal(labelYaTidak(null), '-')
  assert.equal(kodeKpsp('Sesuai'), 'sesuai')
  assert.equal(kodeKpsp('-'), null)
  assert.equal(labelKpsp(null), '-')
})

test('berat gram tanpa titik dinormalkan', () => {
  // Data asli: 3245 gram, 9915 gram, 1305 gram.
  assert.equal(beratKg('3245'), 3.25)
  assert.equal(beratKg('9915'), 9.91)
  assert.equal(beratKg('1305'), 1.31)
  assert.equal(beratKg('7.6'), 7.6)
  assert.equal(beratKg('0'), null)
  assert.equal(beratKg(99999), null)
})

test('LiLA dan RT/RW menolak salah isi berkas', () => {
  assert.equal(lilaCm(14.5), 14.5)
  assert.equal(lilaCm(0), null)
  assert.equal(lilaCm(43), null)
  assert.equal(lilaCm(50), null)
  assert.equal(nomorRtRw('O2'), '2')
  assert.equal(nomorRtRw('2.3'), null) // kolom bergeser: ini BB lahir
  assert.equal(gabungRtRw('7', '2'), '7/2')
  assert.deepEqual(pecahRtRw('7/2'), { rt: '7', rw: '2' })
  assert.deepEqual(pecahRtRw(null), { rt: '', rw: '' })
})

test('usia bulan kalender dan teks usia sama dengan e-PPGBM', () => {
  assert.equal(teksUsia('2023-10-06', '2026-11-11'), '3 Tahun - 1 Bulan - 5 Hari')
  assert.equal(usiaBulanKalender('2023-10-06', '2026-11-11'), 37)
  assert.equal(usiaBulanKalender('2021-11-03', '2026-11-02'), 59)
  assert.equal(usiaBulanKalender('2026-05-16', '2026-11-11'), 5)
})

test('z-skor WHO cocok dengan berkas e-PPGBM', () => {
  // Dua baris asli dari KETENGER NOV 2026.
  const adam = hitungStatusWho({
    jenisKelamin: 'L', tanggalLahir: '2025-05-28', tanggalKunjungan: '2026-11-11',
    beratKg: 7.6, tinggiCm: 73.2, caraUkur: 'terlentang',
  })
  // e-PPGBM menulis -3,17; selisih 0,01 berasal dari pembulatan/usia hari.
  assert.ok(Math.abs(adam.z_berat_umur - -3.17) <= 0.02)
  assert.ok(Math.abs(adam.z_tinggi_umur - -3.2) <= 0.02)
  assert.equal(adam.z_berat_tinggi, -2.29)
  assert.equal(adam.status_bb_u, 'sangat_kurang')
  assert.equal(adam.status_tb_u, 'sangat_pendek')
  assert.equal(adam.status_bb_tb, 'gizi_kurang')

  const abian = hitungStatusWho({
    jenisKelamin: 'L', tanggalLahir: '2023-10-06', tanggalKunjungan: '2026-11-11',
    beratKg: 20, tinggiCm: 97, caraUkur: 'berdiri',
  })
  assert.equal(abian.z_berat_umur, 2.59)
  assert.equal(abian.z_tinggi_umur, 0.04)
  assert.equal(abian.status_bb_u, 'risiko_lebih')
  assert.equal(abian.status_bb_tb, 'obesitas')
})

test('koreksi posisi ukur 0,7 cm hanya bila tidak sesuai usia', () => {
  assert.equal(tinggiTerkoreksi(80, 18, 'berdiri'), 80.7)
  assert.equal(tinggiTerkoreksi(80, 18, 'terlentang'), 80)
  assert.equal(tinggiTerkoreksi(100, 30, 'terlentang'), 99.3)
  assert.equal(tinggiTerkoreksi(100, 30, 'berdiri'), 100)
})

test('batas kelas z sama dengan label e-PPGBM', () => {
  assert.equal(statusBBU(1.01), 'risiko_lebih')
  assert.equal(statusBBU(1), 'normal')
  assert.equal(statusBBU(-2), 'normal') // tepat -2 masih normal (e-PPGBM)
  assert.equal(statusBBU(-2.01), 'kurang')
  assert.equal(statusBBU(-3.01), 'sangat_kurang')
  assert.equal(statusTBU(-2), 'normal')
  assert.equal(statusTBU(-2.01), 'pendek')
  assert.equal(statusTBU(-3), 'pendek')
  assert.equal(statusTBU(-3.01), 'sangat_pendek')
  assert.equal(statusBBTB(3.01), 'obesitas')
  assert.equal(statusBBTB(2), 'risiko_gizi_lebih')
  assert.equal(statusBBTB(2.01), 'gizi_lebih')
  assert.equal(statusBBTB(1.5), 'risiko_gizi_lebih')
  assert.equal(statusBBTB(-2), 'gizi_baik')
  assert.equal(statusBBTB(-3), 'gizi_kurang')
  assert.equal(statusBBTB(-3.1), 'gizi_buruk')
})

test('tanpa acuan atau tanggal tidak sah, status tetap null', () => {
  const hasil = hitungStatusWho({
    jenisKelamin: 'L', tanggalLahir: '2020-01-01', tanggalKunjungan: '2026-11-11',
    beratKg: 15, tinggiCm: 100, caraUkur: 'berdiri',
  })
  assert.equal(hasil.status_bb_u, null)
  assert.equal(hasil.sumber_z, 'WHO 2006')
  assert.equal(usiaBulanDesimal('2026-11-11', '2026-11-01'), null)
})

test('naik berat badan T/N/B', () => {
  assert.equal(naikBeratBadan(9.2, 9.0), 'T')
  assert.equal(naikBeratBadan(9.0, 9.2), 'N')
  assert.equal(naikBeratBadan(9.0, 9.0), 'N')
  assert.equal(naikBeratBadan(9.0, null), 'B')
  assert.equal(naikBeratBadan(null, 9.0), null)
})
