// Uji pembentuk Excel (.xlsx) rekap bulanan Admin Desa.
// Memastikan 28 kolom e-PPGBM rapi, NIK 16 digit tampil sebagai teks (@),
// dan lembar Ringkasan ikut terbentuk.
const test = require('node:test')
const assert = require('node:assert/strict')
const ExcelJS = require('exceljs')
const {
  KEPALA_EKSPOR,
  KEPALA_PER_ANAK,
  nilaiBarisEkspor,
  dedupBarisPerAnak,
  buatWorkbookRekapBulanan,
  buatWorkbookRekapTahunan,
} = require('../src/domain/ekspor-excel')

const CONTOH_BARIS = [
  {
    nama_lengkap: 'BUDI SANTOSO',
    nik: '3302000105240001',
    jenis_kelamin: 'laki-laki',
    tanggal_lahir: '2024-05-01',
    berat_lahir_kg: 3.2,
    panjang_lahir_cm: 49,
    nama_ortu: 'SITI AMINAH',
    desa: 'KETENGER',
    posyandu: 'MUJI LESTARI I',
    rt_rw: '7/2',
    tanggal_kunjungan: '2026-11-11',
    berat_kg: 12.8,
    tinggi_cm: 89.5,
    cara_ukur_tinggi: 'berdiri',
    lingkar_lengan_atas_cm: 15.2,
    status_bb_u: 'normal',
    z_berat_umur: -0.45,
    status_tb_u: 'normal',
    z_tinggi_umur: -0.58,
    status_bb_tb: 'gizi_baik',
    z_berat_tinggi: 0.05,
    naik_berat_badan: 'T',
    kpsp: 'sesuai',
    kelas_ibu_balita: true,
    mbg: true,
  },
  {
    nama_lengkap: 'ANI RAHAYU',
    nik: '0002001506250099',
    jenis_kelamin: 'perempuan',
    tanggal_lahir: '2025-06-15',
    berat_lahir_kg: 2.95,
    panjang_lahir_cm: 47.5,
    nama_ortu: 'DEWI LESTARI',
    desa: 'KETENGER',
    posyandu: 'MUJI LESTARI II',
    rt_rw: '3/1',
    tanggal_kunjungan: '2026-11-12',
    berat_kg: 7.4,
    tinggi_cm: 72.0,
    cara_ukur_tinggi: 'terlentang',
    lingkar_lengan_atas_cm: 13.5,
    status_bb_u: 'kurang',
    z_berat_umur: -2.15,
    status_tb_u: 'pendek',
    z_tinggi_umur: -2.3,
    status_bb_tb: 'gizi_kurang',
    z_berat_tinggi: -2.1,
    naik_berat_badan: 'N',
    kpsp: null,
    kelas_ibu_balita: false,
    mbg: null,
  },
]

test('nilaiBarisEkspor menyertakan NIK persis 16 digit saat denganNik=true dan kosong saat false', () => {
  const dengan = nilaiBarisEkspor(CONTOH_BARIS[0], 1, true)
  assert.equal(dengan.length, 28)
  assert.equal(dengan[1], '3302000105240001')
  assert.equal(dengan[10], '7')
  assert.equal(dengan[11], '2')
  assert.equal(dengan[18], 'Normal')
  assert.equal(dengan[26], 'Ya')

  const tanpa = nilaiBarisEkspor(CONTOH_BARIS[0], 1, false)
  assert.equal(tanpa[1], '')
})

test('buatWorkbookRekapBulanan menghasilkan .xlsx 2 lembar dengan NIK teks (@) dan format rapi', async () => {
  const buf = await buatWorkbookRekapBulanan({
    bulan: '2026-11',
    pengekspor: 'Admin Ketenger',
    waktuEkspor: new Date('2026-11-30T03:00:00Z'),
    baris: CONTOH_BARIS,
    denganNik: true,
    ringkasan: {
      posyandu: { nama: null },
      jumlah_kunjungan: 2,
      jumlah_balita_tercatat: 2,
      balita_terdaftar: 10,
      balita_tidak_berkunjung: 8,
      sebaran_bb_u: { normal: 1, kurang: 1, sangat_kurang: 0, risiko_lebih: 0, belum_dinilai: 0 },
      sebaran_tb_u: { normal: 1, pendek: 1, sangat_pendek: 0, belum_dinilai: 0 },
      sebaran_bb_tb: { gizi_baik: 1, gizi_kurang: 1, gizi_buruk: 0, belum_dinilai: 0 },
    },
  })
  assert.ok(Buffer.isBuffer(buf) && buf.length > 2000)

  const buku = new ExcelJS.Workbook()
  await buku.xlsx.load(buf)
  assert.deepEqual(buku.worksheets.map((w) => w.name), ['Rekap Bulanan', 'Ringkasan'])

  const lembar = buku.getWorksheet('Rekap Bulanan')
  assert.match(String(lembar.getCell('A1').value), /NOVEMBER 2026/)
  assert.match(String(lembar.getCell('A2').value), /Admin Ketenger/)

  // Baris 4 = 28 header e-PPGBM
  const kepala = []
  for (let c = 1; c <= 28; c += 1) kepala.push(lembar.getRow(4).getCell(c).value)
  assert.deepEqual(kepala, KEPALA_EKSPOR)

  // NIK baris 5 & 6 harus bertipe string persis (termasuk nol di depan!) dengan numFmt '@'
  const nik1 = lembar.getCell('B5')
  const nik2 = lembar.getCell('B6')
  assert.equal(nik1.value, '3302000105240001')
  assert.equal(typeof nik1.value, 'string')
  assert.equal(nik1.numFmt, '@')
  assert.equal(nik2.value, '0002001506250099')
  assert.equal(nik2.numFmt, '@')

  // Berat tetap numerik dengan format desimal
  assert.equal(lembar.getCell('O5').value, 12.8)
  assert.equal(lembar.getCell('O5').numFmt, '0.00')

  // Freeze pane & AutoFilter aktif
  assert.equal(lembar.views[0].state, 'frozen')
  assert.equal(lembar.views[0].ySplit, 4)
  assert.ok(lembar.autoFilter)

  // Sheet Ringkasan terisi
  const ringkas = buku.getWorksheet('Ringkasan')
  assert.match(String(ringkas.getCell('A1').value), /NOVEMBER 2026/)
  assert.equal(ringkas.getCell('B7').value, 2)
})

test('buatWorkbookRekapBulanan menangani bulan kosong tanpa galat', async () => {
  const buf = await buatWorkbookRekapBulanan({
    bulan: '2026-01',
    pengekspor: 'Admin Ketenger',
    baris: [],
    ringkasan: null,
  })
  const buku = new ExcelJS.Workbook()
  await buku.xlsx.load(buf)
  const lembar = buku.getWorksheet('Rekap Bulanan')
  assert.match(String(lembar.getCell('A5').value), /Belum ada data pengukuran/)
})

test('buatWorkbookRekapTahunan memisah sheet per bulan, bebas double, dan punya Rekap Tahunan + Rekap Per Anak', async () => {
  const barisDenganGanda = [
    // Anak 1 berkunjung di Oktober
    { ...CONTOH_BARIS[0], balita_id: 'b-1', tanggal_kunjungan: '2026-10-10', berat_kg: 12.2 },
    // Anak 1 berkunjung 2 kali di November (harus dideduplikasi jadi 1 baris tanggal terbaru)
    { ...CONTOH_BARIS[0], balita_id: 'b-1', tanggal_kunjungan: '2026-11-11', berat_kg: 12.8 },
    { ...CONTOH_BARIS[0], balita_id: 'b-1', tanggal_kunjungan: '2026-11-25', berat_kg: 13.0 },
    // Anak 2 berkunjung di November
    { ...CONTOH_BARIS[1], balita_id: 'b-2', tanggal_kunjungan: '2026-11-12', berat_kg: 7.4 },
  ]

  assert.equal(dedupBarisPerAnak(barisDenganGanda.slice(1, 3)).length, 1)
  assert.equal(dedupBarisPerAnak(barisDenganGanda.slice(1, 3))[0].berat_kg, 13.0)

  const buf = await buatWorkbookRekapTahunan({
    tahun: '2026',
    pengekspor: 'Admin Ketenger',
    waktuEkspor: new Date('2026-12-09T12:00:00Z'),
    baris: barisDenganGanda,
    denganNik: true,
    ringkasan: {
      posyandu: { nama: null },
      jumlah_kunjungan: 4,
      jumlah_balita_tercatat: 2,
      balita_terdaftar: 10,
      sebaran_bb_u: { normal: 3, kurang: 1, sangat_kurang: 0, risiko_lebih: 0, belum_dinilai: 0 },
      sebaran_tb_u: { normal: 3, pendek: 1, sangat_pendek: 0, belum_dinilai: 0 },
      sebaran_bb_tb: { gizi_baik: 3, gizi_kurang: 1, gizi_buruk: 0, belum_dinilai: 0 },
    },
  })
  assert.ok(Buffer.isBuffer(buf) && buf.length > 4000)

  const buku = new ExcelJS.Workbook()
  await buku.xlsx.load(buf)
  assert.deepEqual(buku.worksheets.map((w) => w.name), [
    'Rekap Tahunan',
    'Rekap Per Anak',
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ])

  // Sheet 1: Rekap Tahunan (ringkasan + tabel 12 bulan)
  const ringkas = buku.getWorksheet('Rekap Tahunan')
  assert.match(String(ringkas.getCell('A1').value), /TAHUN 2026/)
  // Baris 14 = Januari ... baris 23 = Oktober (1), baris 24 = November (2), baris 26 = Total Tahun (3)
  assert.equal(ringkas.getCell('A14').value, 'Januari')
  assert.equal(ringkas.getCell('A23').value, 'Oktober')
  assert.equal(ringkas.getCell('B23').value, 1)
  assert.equal(ringkas.getCell('A24').value, 'November')
  assert.equal(ringkas.getCell('B24').value, 2)
  assert.equal(ringkas.getCell('A26').value, 'Total Tahun')
  assert.equal(ringkas.getCell('B26').value, 3)

  // Sheet 2: Rekap Per Anak (1 baris unik per anak, bebas double!)
  const perAnak = buku.getWorksheet('Rekap Per Anak')
  assert.equal(perAnak.getRow(4).cellCount, KEPALA_PER_ANAK.length)
  assert.equal(perAnak.getCell('C5').value, 'BUDI SANTOSO')
  assert.equal(perAnak.getCell('B5').value, '3302000105240001')
  assert.equal(perAnak.getCell('B5').numFmt, '@')
  assert.equal(perAnak.getCell('J5').value, 2) // hadir di 2 bulan (Okt & Nov)
  assert.equal(perAnak.getCell('L5').value, 12.2) // BB awal
  assert.equal(perAnak.getCell('N5').value, 13.0) // BB terakhir (tgl 25 Nov)
  assert.equal(perAnak.getCell('O5').value, 0.8) // perubahan BB
  assert.equal(perAnak.getCell('C6').value, 'ANI RAHAYU')
  assert.equal(perAnak.getCell('C7').value, null) // tidak ada baris ganda!

  // Sheet Oktober: hanya 1 anak (BUDI SANTOSO)
  const okt = buku.getWorksheet('Oktober')
  assert.equal(okt.getCell('C5').value, 'BUDI SANTOSO')
  assert.equal(okt.getCell('O5').value, 12.2)
  assert.equal(okt.getCell('C6').value, null)

  // Sheet November: 2 anak unik (BUDI SANTOSO pakai data terbaru 13.0 kg + ANI RAHAYU)
  const nov = buku.getWorksheet('November')
  assert.equal(nov.getCell('C5').value, 'BUDI SANTOSO')
  assert.equal(nov.getCell('N5').value, '2026-11-25')
  assert.equal(nov.getCell('O5').value, 13.0)
  assert.equal(nov.getCell('B5').value, '3302000105240001')
  assert.equal(nov.getCell('B5').numFmt, '@')
  assert.equal(nov.getCell('C6').value, 'ANI RAHAYU')
  assert.equal(nov.getCell('B6').value, '0002001506250099')
  assert.equal(nov.getCell('C7').value, null) // tidak double!

  // Sheet bulan kosong (Januari) tetap rapi
  const jan = buku.getWorksheet('Januari')
  assert.match(String(jan.getCell('A5').value), /Belum ada data pengukuran/)
})
