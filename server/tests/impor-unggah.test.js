// Uji parser unggahan e-PPGBM (XLSX/CSV) dan pencocokan balita lama.
// Murni: tidak butuh basis data.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const XLSX = require('xlsx')
const {
  bacaBerkas, siapkanSemua, indeksBalita, cocokkan, tanggalNilai, jenisKelamin,
  angkaZ, buatContohWorkbook, buatContohCsv, KOLOM_DIKENAL,
} = require('../src/domain/impor')

const AKAR = path.join(__dirname, '..', '..')

test('tanggal serial, ISO, dan gaya Indonesia', () => {
  assert.equal(tanggalNilai(46337), '2026-11-11')
  assert.equal(tanggalNilai('2026-11-11'), '2026-11-11')
  assert.equal(tanggalNilai('11/11/2026'), '2026-11-11')
  assert.equal(tanggalNilai('31/02/2026'), null)
  assert.equal(tanggalNilai(''), null)
})

test('jenis kelamin menerima singkatan dan kata', () => {
  assert.equal(jenisKelamin('L'), 'laki-laki')
  assert.equal(jenisKelamin('Perempuan'), 'perempuan')
  assert.equal(jenisKelamin('X'), null)
})

test('berkas NOV asli: 139 baris, 139 kunjungan, status terbaca', () => {
  const berkas = path.join(AKAR, 'KETENGER NOV.xlsx')
  if (!fs.existsSync(berkas)) return
  const rows = bacaBerkas(berkas)
  assert.equal(rows.length, 139)
  const { anak, peringatan } = siapkanSemua(rows)
  assert.equal(anak.length, 139)
  assert.equal(anak.reduce((n, b) => n + b.kunjungan.length, 0), 139)
  const abian = anak.find((b) => b.nama_lengkap === 'ABIAN SAKA S')
  const k = abian.kunjungan[0]
  assert.equal(k.kunjungan.tanggal_kunjungan, '2026-11-11')
  assert.equal(k.pengukuran.berat_kg, 20)
  assert.equal(k.pengukuran.status_bb_u, 'risiko_lebih')
  assert.equal(k.pengukuran.z_berat_umur, 2.59)
  assert.equal(k.pengukuran.sumber_z, 'e-PPGBM')
  // LiLA 0 dikosongkan, bukan disimpan sebagai 0.
  const delia = anak.find((b) => b.nama_lengkap === 'DELIA NUR FAZRIANA')
  assert.equal(delia.kunjungan[0].pengukuran.lingkar_lengan_atas_cm, null)
  assert.ok(peringatan.some((p) => p.includes('DELIA NUR FAZRIANA')))
})

test('pencocokan nama + tanggal lahir menerima DATE dari pg', () => {
  const { anak } = siapkanSemua(bacaBerkas(Buffer.from([
    'Nama,JK,Tgl Lahir,Posyandu,Tanggal Pengukuran,Berat',
    'SITI AMINAH,P,2024-02-02,MUJI LESTARI I,2026-11-11,10',
  ].join('\n')), 'uji.csv'))
  const indeks = indeksBalita([{
    id: 'id-lama', nama_lengkap: 'SITI AMINAH', tanggal_lahir: new Date('2024-02-02T00:00:00Z'),
  }])
  const hasil = cocokkan(anak[0], indeks)
  assert.equal(hasil.id, 'id-lama')
  assert.equal(hasil.alasan, 'nama')
})

test('CSV sederhana tanpa kolom status dihitung WHO (bukan 0 palsu)', () => {
  const csv = [
    'Nama,JK,Tgl Lahir,Posyandu,Nama Ortu,RT,RW,Tanggal Pengukuran,Berat,Tinggi,Cara Ukur',
    'BUDI SANTOSO,L,2024-01-05,POSYANDU UJI,BAPAK BUDI,3,2,2026-11-11,12.5,80,Terlentang',
  ].join('\n')
  const rows = bacaBerkas(Buffer.from(csv), 'uji.csv')
  assert.equal(rows.length, 1)
  const { anak } = siapkanSemua(rows)
  const k = anak[0].kunjungan[0]
  assert.equal(k.kunjungan.usia_bulan, 34)
  assert.equal(k.pengukuran.status_bb_u, 'normal')
  // Z-skor BB/U nyata WHO 2006 (bukan 0 akibat Number(null) === 0).
  assert.ok(k.pengukuran.z_berat_umur < -0.5 && k.pengukuran.z_berat_umur > -1.5, `z_bbu=${k.pengukuran.z_berat_umur}`)
  assert.ok(k.pengukuran.z_tinggi_umur < -3, `z_tbu=${k.pengukuran.z_tinggi_umur}`)
  assert.equal(k.pengukuran.status_tb_u, 'sangat_pendek')
  assert.equal(k.pengukuran.sumber_z, 'WHO 2006')
})

test('angkaZ mengembalikan null untuk kosong/strip dan menerima desimal koma', () => {
  assert.equal(angkaZ(null), null)
  assert.equal(angkaZ(undefined), null)
  assert.equal(angkaZ(''), null)
  assert.equal(angkaZ('-'), null)
  assert.equal(angkaZ('0'), 0)
  assert.equal(angkaZ(0), 0)
  assert.equal(angkaZ('-3,17'), -3.17)
  assert.equal(angkaZ('2.59'), 2.59)
})

test('CSV pemisah titik koma (;), koma desimal, alias kolom, dan cara ukur tak peka huruf', () => {
  const csv = [
    'Nama Balita;Jenis Kelamin;Tanggal Lahir;Nama Posyandu;Tgl Ukur;Berat Badan;Tinggi Badan;Posisi Ukur;ZS BB/U',
    'SARI DEWI;Perempuan;15/06/2025;MUJI LESTARI I;11/11/2026;9,6;77,4;terlentang;-0,35',
  ].join('\n')
  const rows = bacaBerkas(Buffer.from(csv), 'indo.csv')
  assert.equal(rows.length, 1)
  const { anak } = siapkanSemua(rows)
  assert.equal(anak.length, 1)
  const k = anak[0].kunjungan[0]
  assert.equal(anak[0].jenis_kelamin, 'perempuan')
  assert.equal(anak[0].tanggal_lahir, '2025-06-15')
  assert.equal(k.kunjungan.tanggal_kunjungan, '2026-11-11')
  assert.equal(k.pengukuran.berat_kg, 9.6)
  assert.equal(k.pengukuran.tinggi_cm, 77.4)
  assert.equal(k.pengukuran.cara_ukur_tinggi, 'terlentang')
  assert.equal(k.pengukuran.z_berat_umur, -0.35)
})

test('baris cacat (Posyandu kosong / berat < 1 kg) dilewati dengan peringatan, tidak crash', () => {
  const csv = [
    'Nama,JK,Tgl Lahir,Posyandu,Tanggal Pengukuran,Berat',
    'ANAK TANPA POS,L,2024-01-05,,2026-11-11,12',
    'ANAK BERAT SALAH,P,2024-01-05,MUJI LESTARI I,2026-11-11,0.4',
    'ANAK SAH,P,2024-01-05,MUJI LESTARI I,2026-11-11,11.2',
  ].join('\n')
  const { anak, peringatan, barisDilewati } = siapkanSemua(bacaBerkas(Buffer.from(csv), 'uji.csv'))
  assert.equal(anak.length, 1)
  assert.equal(anak[0].nama_lengkap, 'ANAK SAH')
  assert.equal(barisDilewati, 2)
  assert.equal(peringatan.length, 2)
})

test('berkas contoh Excel (.xlsx) dan CSV (.csv) sesuai format 28 kolom dan terbaca bersih', () => {
  const bufXlsx = buatContohWorkbook()
  const wb = XLSX.read(bufXlsx, { type: 'buffer' })
  assert.deepEqual(wb.SheetNames, ['Application List', 'Panduan Pengisian'])
  const rowsXlsx = bacaBerkas(bufXlsx, 'contoh-impor-eppgbm.xlsx')
  assert.equal(rowsXlsx.length, 3)
  assert.deepEqual(rowsXlsx.kolom, KOLOM_DIKENAL)
  const resXlsx = siapkanSemua(rowsXlsx)
  assert.equal(resXlsx.anak.length, 3)
  assert.equal(resXlsx.peringatan.length, 0)
  // Baris 1 membawa status e-PPGBM; baris 2 tanpa status -> otomatis dihitung WHO 2006.
  assert.equal(resXlsx.anak[0].kunjungan[0].pengukuran.sumber_z, 'e-PPGBM')
  assert.equal(resXlsx.anak[1].kunjungan[0].pengukuran.sumber_z, 'WHO 2006')
  assert.ok(resXlsx.anak[1].kunjungan[0].pengukuran.z_berat_umur !== null)

  const bufCsv = Buffer.from(buatContohCsv(), 'utf8')
  const rowsCsv = bacaBerkas(bufCsv, 'contoh-impor-eppgbm.csv')
  assert.equal(rowsCsv.length, 3)
  const resCsv = siapkanSemua(rowsCsv)
  assert.equal(resCsv.anak.length, 3)
  assert.equal(resCsv.peringatan.length, 0)
})

test('berat gram dan baris ganda tanggal ditangani', () => {
  const csv = [
    'Nama,NIK,JK,Tgl Lahir,Posyandu,Tanggal Pengukuran,Berat,Tinggi',
    'ANAK UJI,3302000101010001,L,2024-01-05,POSYANDU UJI,2026-11-11,9915,80',
    'ANAK UJI,3302000101010001,L,2024-01-05,POSYANDU UJI,2026-11-11,9.95,80.5',
  ].join('\n')
  const { anak, peringatan } = siapkanSemua(bacaBerkas(Buffer.from(csv), 'uji.csv'))
  assert.equal(anak.length, 1)
  assert.equal(anak[0].kunjungan.length, 1)
  assert.equal(anak[0].kunjungan[0].pengukuran.berat_kg, 9.95)
  assert.ok(peringatan.some((p) => p.includes('ganda')))
})

test('kolom wajib yang hilang ditolak dengan kode', () => {
  const csv = 'Nama,JK\nANAK,L'
  assert.throws(() => bacaBerkas(Buffer.from(csv), 'kurang.csv'), (salah) => {
    assert.equal(salah.kode, 'kolom_tidak_lengkap')
    assert.deepEqual(salah.kurang, ['Tgl Lahir', 'Posyandu', 'Tanggal Pengukuran', 'Berat'])
    return true
  })
})

test('unggahan bulan berikutnya mencocokkan balita lama, bukan menduplikasi', () => {
  const csv = [
    'Nama,NIK,JK,Tgl Lahir,Posyandu,Tanggal Pengukuran,Berat,Tinggi',
    'ABIAN SAKA S,3302000610232369,L,2023-10-06,MUJI LESTARI I,2026-12-10,20.4,97.5',
  ].join('\n')
  const { anak } = siapkanSemua(bacaBerkas(Buffer.from(csv), 'des.csv'))
  const indeks = indeksBalita([{
    id: 'uuid-lama', nama_lengkap: 'ABIAN SAKA S', tanggal_lahir: '2023-10-06',
    nik: '3302000610232369',
  }])
  assert.equal(cocokkan(anak[0], indeks).alasan, 'nik')
  assert.equal(cocokkan(anak[0], indeks).id, 'uuid-lama')

  const tanpaNik = indeksBalita([{
    id: 'uuid-nama', nama_lengkap: 'ABIAN SAKA S', tanggal_lahir: '2023-10-06', nik: null,
  }])
  assert.equal(cocokkan(anak[0], tanpaNik).alasan, 'nama')

  const ejaanBeda = indeksBalita([{
    id: 'uuid-mirip', nama_lengkap: 'ABIAN SAKA', tanggal_lahir: '2023-10-06', nik: null,
  }])
  assert.equal(cocokkan(anak[0], ejaanBeda).alasan, 'mirip')

  const orangLain = indeksBalita([{
    id: 'uuid-lain', nama_lengkap: 'BUDI SANTOSO', tanggal_lahir: '2023-10-06', nik: null,
  }])
  assert.equal(cocokkan(anak[0], orangLain).alasan, 'baru')
})

test('XLSX dan CSV menghasilkan bentuk baris yang sama', () => {
  const csv = [
    'Nama,JK,Tgl Lahir,Posyandu,Tanggal Pengukuran,Berat,Tinggi,Cara Ukur,LiLA,KPSP,Kelas Ibu Balita,MBG',
    'ANAK UJI,P,2024-01-05,POSYANDU UJI,2026-11-11,9,75,Terlentang,13,Sesuai,Ya,Tidak',
  ].join('\n')
  const rowsCsv = bacaBerkas(Buffer.from(csv), 'uji.csv')
  const lembar = XLSX.utils.json_to_sheet([
    {
      Nama: 'ANAK UJI', JK: 'P', 'Tgl Lahir': '2024-01-05', Posyandu: 'POSYANDU UJI',
      'Tanggal Pengukuran': '2026-11-11', Berat: 9, Tinggi: 75, 'Cara Ukur': 'Terlentang',
      LiLA: 13, KPSP: 'Sesuai', 'Kelas Ibu Balita': 'Ya', MBG: 'Tidak',
    },
  ])
  const buku = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(buku, lembar, 'Sheet1')
  const buf = XLSX.write(buku, { type: 'buffer', bookType: 'xlsx' })
  const rowsXlsx = bacaBerkas(buf, 'uji.xlsx')
  assert.equal(rowsCsv.length, 1)
  assert.equal(rowsXlsx.length, 1)
  for (const k of ['nama', 'jk', 'lahir', 'posyandu', 'tanggal', 'bb', 'tb', 'lila', 'kpsp', 'kelas', 'mbg']) {
    assert.equal(String(rowsXlsx[0][k]), String(rowsCsv[0][k]), k)
  }
})
