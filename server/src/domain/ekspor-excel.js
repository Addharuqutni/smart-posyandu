// Pembentuk berkas Excel (.xlsx) rekap bulanan Smart Posyandu (28 kolom e-PPGBM + lembar Ringkasan).
//
// Murni: tidak menyentuh basis data sehingga mudah diuji unit. Kolom NIK
// dipaksa bertipe teks (`@`) agar 16 digit tidak diubah Excel menjadi notasi
// ilmiah (3.302E+15) maupun terpotong digit akhirnya.

const ExcelJS = require('exceljs')
const {
  LABEL_BB_U,
  LABEL_TB_U,
  LABEL_BB_TB,
  labelYaTidak,
  labelKpsp,
  pecahRtRw,
  teksUsia,
  namaBulan,
} = require('./eppgbm')

/** Kolom sama dengan berkas e-PPGBM KETENGER (28 kolom). */
const KEPALA_EKSPOR = [
  'No', 'NIK', 'Nama', 'JK', 'Tgl Lahir', 'BB Lahir', 'TB Lahir', 'Nama Ortu',
  'Desa/Kel', 'Posyandu', 'RT', 'RW', 'Usia Saat Ukur', 'Tanggal Pengukuran',
  'Berat', 'Tinggi', 'Cara Ukur', 'LiLA', 'BB/U', 'ZS BB/U', 'TB/U', 'ZS TB/U',
  'BB/TB', 'ZS BB/TB', 'Naik Berat Badan', 'KPSP', 'Kelas Ibu Balita', 'MBG',
]

const LABEL_SEBARAN = {
  ...LABEL_BB_U,
  ...LABEL_TB_U,
  ...LABEL_BB_TB,
  belum_dinilai: 'Belum Dinilai',
}

const WARNA_MERAH = new Set(['Sangat Kurang', 'Sangat Pendek', 'Gizi Buruk', 'Obesitas'])
const WARNA_KUNING = new Set(['Kurang', 'Pendek', 'Gizi Kurang', 'Risiko Lebih', 'Gizi Lebih', 'Risiko Gizi Lebih'])

function angkaAtauNull(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return null
  const n = Number(nilai)
  return Number.isFinite(n) ? n : null
}

function tanggalIso(nilai) {
  if (!nilai) return ''
  if (nilai instanceof Date) return nilai.toISOString().slice(0, 10)
  return String(nilai).slice(0, 10)
}

function formatWaktuWib(tanggal = new Date()) {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(tanggal) + ' WIB'
  } catch {
    return tanggal.toISOString()
  }
}

function judulBulanDari(bulan) {
  const [tahun, nomor] = String(bulan || '').split('-').map(Number)
  if (!tahun || !nomor) return String(bulan || '')
  return namaBulan(tahun, nomor)
}

/**
 * Susun satu baris data ekspor 28 kolom dengan tipe yang tepat
 * (NIK tetap string teks; angka pengukuran/z-skor tetap Number).
 */
function nilaiBarisEkspor(b, nomor, denganNik = true) {
  const rtRw = pecahRtRw(b.rt_rw)
  const tglLahir = tanggalIso(b.tanggal_lahir)
  const tglUkur = tanggalIso(b.tanggal_kunjungan)
  const usia = teksUsia(tglLahir, tglUkur)
  const nikTeks = denganNik && b.nik != null ? String(b.nik).trim() : ''

  return [
    nomor,
    nikTeks,
    String(b.nama_lengkap ?? '').trim().replace(/\s+/g, ' ').toUpperCase(),
    b.jenis_kelamin === 'laki-laki' ? 'L' : 'P',
    tglLahir,
    angkaAtauNull(b.berat_lahir_kg),
    angkaAtauNull(b.panjang_lahir_cm),
    String(b.nama_ortu ?? '').trim().replace(/\s+/g, ' ').toUpperCase(),
    String(b.desa ?? ''),
    String(b.posyandu ?? ''),
    rtRw.rt,
    rtRw.rw,
    usia,
    tglUkur,
    angkaAtauNull(b.berat_kg),
    angkaAtauNull(b.tinggi_cm),
    b.cara_ukur_tinggi === 'berdiri'
      ? 'Berdiri'
      : b.cara_ukur_tinggi === 'terlentang'
        ? 'Terlentang'
        : '',
    angkaAtauNull(b.lingkar_lengan_atas_cm),
    LABEL_BB_U[b.status_bb_u] ?? '',
    angkaAtauNull(b.z_berat_umur),
    LABEL_TB_U[b.status_tb_u] ?? '',
    angkaAtauNull(b.z_tinggi_umur),
    LABEL_BB_TB[b.status_bb_tb] ?? '',
    angkaAtauNull(b.z_berat_tinggi),
    String(b.naik_berat_badan ?? ''),
    labelKpsp(b.kpsp),
    labelYaTidak(b.kelas_ibu_balita),
    labelYaTidak(b.mbg),
  ]
}

const GARIS_TIPIS = {
  top: { style: 'thin', color: { argb: 'FFD1DCE6' } },
  left: { style: 'thin', color: { argb: 'FFD1DCE6' } },
  bottom: { style: 'thin', color: { argb: 'FFD1DCE6' } },
  right: { style: 'thin', color: { argb: 'FFD1DCE6' } },
}

const GARIS_KEPALA = {
  top: { style: 'thin', color: { argb: 'FF0F3D68' } },
  left: { style: 'thin', color: { argb: 'FF2B6CB0' } },
  bottom: { style: 'medium', color: { argb: 'FF0F3D68' } },
  right: { style: 'thin', color: { argb: 'FF2B6CB0' } },
}

const KOLOM_TENGAH = new Set([1, 4, 5, 11, 12, 14, 17, 19, 21, 23, 25, 26, 27, 28])
const KOLOM_DESIMAL_2 = new Set([6, 15, 20, 22, 24])
const KOLOM_DESIMAL_1 = new Set([7, 16, 18])
const KOLOM_STATUS = new Set([19, 21, 23])

const LEBAR_MIN = [
  5, 20, 24, 6, 13, 10, 10, 22,
  13, 18, 6, 6, 26, 17, 9, 9,
  12, 8, 15, 10, 15, 10, 18, 10,
  16, 14, 16, 8,
]

const LEBAR_MAKS = [
  7, 22, 34, 7, 14, 12, 12, 30,
  20, 26, 7, 7, 30, 19, 11, 11,
  14, 10, 18, 12, 18, 12, 22, 12,
  18, 16, 18, 10,
]

function tambahTabelSebaran(lembar, barisMulai, judul, data) {
  const total = Object.values(data ?? {}).reduce((a, n) => a + Number(n || 0), 0)
  const rowJudul = lembar.getRow(barisMulai)
  rowJudul.getCell(1).value = judul
  lembar.mergeCells(barisMulai, 1, barisMulai, 3)
  rowJudul.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F3D68' } }
  rowJudul.height = 22

  const header = lembar.getRow(barisMulai + 1)
  header.values = ['Kategori Status', 'Jumlah', 'Persentase']
  header.height = 22
  for (let c = 1; c <= 3; c += 1) {
    const sel = header.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12538A' } }
    sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
    sel.border = GARIS_KEPALA
  }

  let r = barisMulai + 2
  const entri = Object.entries(data ?? {})
  for (let i = 0; i < entri.length; i += 1) {
    const [kode, cacah] = entri[i]
    const n = Number(cacah || 0)
    const row = lembar.getRow(r)
    row.values = [LABEL_SEBARAN[kode] ?? kode, n, total > 0 ? n / total : 0]
    row.height = 19
    const latar = i % 2 === 1 ? 'FFF7FAFC' : 'FFFFFFFF'
    for (let c = 1; c <= 3; c += 1) {
      const sel = row.getCell(c)
      sel.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } }
      sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: latar } }
      sel.border = GARIS_TIPIS
      sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
    }
    row.getCell(2).numFmt = '#,##0'
    row.getCell(3).numFmt = '0.0%'
    r += 1
  }

  const rowTotal = lembar.getRow(r)
  rowTotal.values = ['Total Pengukuran', total, total > 0 ? 1 : 0]
  rowTotal.height = 21
  for (let c = 1; c <= 3; c += 1) {
    const sel = rowTotal.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F3D68' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF2F8' } }
    sel.border = GARIS_TIPIS
    sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
  }
  rowTotal.getCell(2).numFmt = '#,##0'
  rowTotal.getCell(3).numFmt = '0.0%'

  return r + 2
}

/**
 * Bangun Buffer berkas `.xlsx` rekap bulanan siap buka di Microsoft Excel.
 *
 * @param {object} opsi
 * @param {string} opsi.bulan Format 'YYYY-MM'
 * @param {string} [opsi.judulBulan] Mis. 'November 2026'
 * @param {string} opsi.pengekspor Nama admin yang mengekspor
 * @param {Date} [opsi.waktuEkspor] Cap waktu ekspor
 * @param {Array<object>} opsi.baris Baris pengukuran (NIK sudah didekripsi bila `denganNik`)
 * @param {object|null} [opsi.ringkasan] Agregat bulanan untuk sheet Ringkasan
 * @param {boolean} [opsi.denganNik=true]
 * @returns {Promise<Buffer>}
 */
async function buatWorkbookRekapBulanan({
  bulan,
  judulBulan,
  pengekspor = 'Admin Desa',
  waktuEkspor = new Date(),
  baris = [],
  ringkasan = null,
  denganNik = true,
}) {
  const labelBulan = judulBulan || judulBulanDari(bulan)
  const buku = new ExcelJS.Workbook()
  buku.creator = 'Smart Posyandu'
  buku.lastModifiedBy = pengekspor
  buku.created = waktuEkspor
  buku.modified = waktuEkspor

  // --- Sheet 1: Rekap Bulanan (28 kolom e-PPGBM) ----------------------------
  const lembar = buku.addWorksheet('Rekap Bulanan', {
    views: [{ state: 'frozen', ySplit: 4, xSplit: 3 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  })

  // Baris 1: Judul Utama
  lembar.mergeCells(1, 1, 1, KEPALA_EKSPOR.length)
  const selJudul = lembar.getCell(1, 1)
  selJudul.value = `REKAP BULANAN SMART POSYANDU — ${labelBulan.toUpperCase()}`
  selJudul.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
  selJudul.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D68' } }
  selJudul.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  lembar.getRow(1).height = 28

  // Baris 2: Metadata Ekspor
  lembar.mergeCells(2, 1, 2, KEPALA_EKSPOR.length)
  const selMeta = lembar.getCell(2, 1)
  selMeta.value =
    `Diekspor oleh: ${pengekspor}  |  Waktu: ${formatWaktuWib(waktuEkspor)}` +
    `  |  Jumlah Data: ${baris.length} baris  |  NIK: ${denganNik ? 'Disertakan' : 'Disembunyikan'}`
  selMeta.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF1E3A5F' } }
  selMeta.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF2F8' } }
  selMeta.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  lembar.getRow(2).height = 20

  // Baris 3: Pemisah kosong
  lembar.getRow(3).height = 8

  // Baris 4: Header 28 kolom
  const barisKepala = lembar.getRow(4)
  barisKepala.values = KEPALA_EKSPOR
  barisKepala.height = 28
  for (let c = 1; c <= KEPALA_EKSPOR.length; c += 1) {
    const sel = barisKepala.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12538A' } }
    sel.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    sel.border = GARIS_KEPALA
  }

  // Lacak lebar maksimum tiap kolom agar otomatis rapi
  const lebar = KEPALA_EKSPOR.map((h, i) => Math.max(LEBAR_MIN[i], h.length + 3))

  // Baris 5 dst.: Data pengukuran
  for (let idx = 0; idx < baris.length; idx += 1) {
    const nilai = nilaiBarisEkspor(baris[idx], idx + 1, denganNik)
    const row = lembar.getRow(5 + idx)
    row.values = nilai
    row.height = 20
    const latar = idx % 2 === 1 ? 'FFF7FAFC' : 'FFFFFFFF'

    for (let c = 1; c <= KEPALA_EKSPOR.length; c += 1) {
      const sel = row.getCell(c)
      const isi = nilai[c - 1]
      const teksUkur = isi === null || isi === undefined ? '' : String(isi)
      if (teksUkur.length + 3 > lebar[c - 1]) {
        lebar[c - 1] = Math.min(LEBAR_MAKS[c - 1], teksUkur.length + 3)
      }

      let warnaTeks = 'FF1E293B'
      let tebal = false
      if (KOLOM_STATUS.has(c) && typeof isi === 'string') {
        if (WARNA_MERAH.has(isi)) {
          warnaTeks = 'FFB91C1C'
          tebal = true
        } else if (WARNA_KUNING.has(isi)) {
          warnaTeks = 'FFB45309'
          tebal = true
        }
      }

      sel.font = { name: 'Calibri', size: 10, bold: tebal, color: { argb: warnaTeks } }
      sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: latar } }
      sel.border = GARIS_TIPIS

      if (c === 2) {
        // NIK wajib bertipe teks (@) agar 16 digit tidak rusak di Excel
        sel.value = teksUkur
        sel.numFmt = '@'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (c === 1) {
        sel.numFmt = '0'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (KOLOM_DESIMAL_2.has(c)) {
        sel.numFmt = '0.00'
        sel.alignment = { vertical: 'middle', horizontal: 'right' }
      } else if (KOLOM_DESIMAL_1.has(c)) {
        sel.numFmt = '0.0'
        sel.alignment = { vertical: 'middle', horizontal: 'right' }
      } else if (KOLOM_TENGAH.has(c)) {
        if (c === 5 || c === 14) sel.numFmt = '@'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else {
        sel.alignment = { vertical: 'middle', horizontal: 'left' }
      }
    }
  }

  if (baris.length === 0) {
    lembar.mergeCells(5, 1, 5, KEPALA_EKSPOR.length)
    const selKosong = lembar.getCell(5, 1)
    selKosong.value = `Belum ada data pengukuran yang tercatat pada bulan ${labelBulan}.`
    selKosong.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } }
    selKosong.alignment = { vertical: 'middle', horizontal: 'center' }
    lembar.getRow(5).height = 24
  }

  lembar.columns = lebar.map((w) => ({ width: w }))
  lembar.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: KEPALA_EKSPOR.length },
  }

  // --- Sheet 2: Ringkasan Bulanan -------------------------------------------
  const sheetRingkas = buku.addWorksheet('Ringkasan', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  sheetRingkas.columns = [{ width: 32 }, { width: 16 }, { width: 16 }]

  sheetRingkas.mergeCells('A1:C1')
  const judulRingkas = sheetRingkas.getCell('A1')
  judulRingkas.value = `RINGKASAN REKAP — ${labelBulan.toUpperCase()}`
  judulRingkas.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
  judulRingkas.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D68' } }
  judulRingkas.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  sheetRingkas.getRow(1).height = 28

  sheetRingkas.mergeCells('A2:C2')
  const metaRingkas = sheetRingkas.getCell('A2')
  metaRingkas.value = `Diekspor oleh ${pengekspor} · ${formatWaktuWib(waktuEkspor)}`
  metaRingkas.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } }
  metaRingkas.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF2F8' } }
  metaRingkas.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  sheetRingkas.getRow(2).height = 20

  const indikator = [
    ['Periode Laporan', labelBulan],
    ['Cakupan Wilayah', ringkasan?.posyandu?.nama || 'Semua Posyandu'],
    ['Total Kunjungan', ringkasan?.jumlah_kunjungan ?? baris.length],
    ['Balita yang Datang', ringkasan?.jumlah_balita_tercatat ?? '-'],
    ['Balita Aktif Terdaftar', ringkasan?.balita_terdaftar ?? '-'],
    ['Balita Tidak Datang', ringkasan?.balita_tidak_berkunjung ?? '-'],
    ['Baris Pengukuran Diekspor', baris.length],
  ]

  const kepalaIndikator = sheetRingkas.getRow(4)
  kepalaIndikator.values = ['Indikator', 'Nilai']
  sheetRingkas.mergeCells('B4:C4')
  kepalaIndikator.height = 22
  for (const c of [1, 2, 3]) {
    const sel = kepalaIndikator.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12538A' } }
    sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
    sel.border = GARIS_KEPALA
  }

  let barisBerikut = 5
  indikator.forEach(([kunci, nilai], i) => {
    const row = sheetRingkas.getRow(barisBerikut)
    row.getCell(1).value = kunci
    row.getCell(2).value = nilai
    sheetRingkas.mergeCells(barisBerikut, 2, barisBerikut, 3)
    row.height = 20
    const latar = i % 2 === 1 ? 'FFF7FAFC' : 'FFFFFFFF'
    for (const c of [1, 2, 3]) {
      const sel = row.getCell(c)
      sel.font = { name: 'Calibri', size: 10, bold: c === 2, color: { argb: 'FF1E293B' } }
      sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: latar } }
      sel.border = GARIS_TIPIS
      sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
    }
    if (typeof nilai === 'number') row.getCell(2).numFmt = '#,##0'
    barisBerikut += 1
  })

  if (ringkasan) {
    barisBerikut += 1
    barisBerikut = tambahTabelSebaran(
      sheetRingkas,
      barisBerikut,
      'Sebaran Status BB/U (Berat Menurut Umur)',
      ringkasan.sebaran_bb_u,
    )
    barisBerikut = tambahTabelSebaran(
      sheetRingkas,
      barisBerikut,
      'Sebaran Status TB/U (Tinggi Menurut Umur)',
      ringkasan.sebaran_tb_u,
    )
    tambahTabelSebaran(
      sheetRingkas,
      barisBerikut,
      'Sebaran Status BB/TB (Berat Menurut Tinggi)',
      ringkasan.sebaran_bb_tb,
    )
  }

  const keluaran = await buku.xlsx.writeBuffer()
  return Buffer.from(keluaran)
}

const NAMA_BULAN_PENUH = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

/** Kunci identitas unik satu balita untuk mencegah baris ganda. */
function kunciAnak(b) {
  if (b.balita_id) return `id:${b.balita_id}`
  const nik = String(b.nik ?? '').trim()
  if (nik) return `nik:${nik}`
  return `nama:${String(b.nama_lengkap ?? '').trim().toUpperCase()}|${tanggalIso(b.tanggal_lahir)}`
}

/**
 * Deduplikasi baris dalam satu bulan: bila seorang anak terukur lebih dari
 * sekali pada bulan yang sama, ambil pengukuran tanggal terbaru.
 */
function dedupBarisPerAnak(daftar = []) {
  const peta = new Map()
  for (const b of daftar) {
    const k = kunciAnak(b)
    const lama = peta.get(k)
    if (!lama || tanggalIso(b.tanggal_kunjungan) >= tanggalIso(lama.tanggal_kunjungan)) {
      peta.set(k, b)
    }
  }
  return [...peta.values()].sort((a, c) => {
    const pos = String(a.posyandu ?? '').localeCompare(String(c.posyandu ?? ''))
    if (pos !== 0) return pos
    return String(a.nama_lengkap ?? '').localeCompare(String(c.nama_lengkap ?? ''))
  })
}

/** Kelompokkan seluruh baris tahunan per anak (1 baris unik per anak sepanjang tahun). */
function ringkasPerAnakTahunan(baris = []) {
  const peta = new Map()
  for (const b of baris) {
    const k = kunciAnak(b)
    if (!peta.has(k)) peta.set(k, [])
    peta.get(k).push(b)
  }
  const hasil = []
  for (const daftar of peta.values()) {
    const urut = [...daftar].sort((a, c) =>
      tanggalIso(a.tanggal_kunjungan).localeCompare(tanggalIso(c.tanggal_kunjungan)),
    )
    const awal = urut[0]
    const akhir = urut[urut.length - 1]
    const bulanUnik = new Set(urut.map((r) => tanggalIso(r.tanggal_kunjungan).slice(0, 7)))
    const bbAwal = angkaAtauNull(awal.berat_kg)
    const bbAkhir = angkaAtauNull(akhir.berat_kg)
    const selisihBb = urut.length >= 2 && bbAwal != null && bbAkhir != null
      ? Number((bbAkhir - bbAwal).toFixed(2))
      : null
    const rtRw = pecahRtRw(akhir.rt_rw)
    hasil.push({
      balita_id: akhir.balita_id ?? null,
      nik: akhir.nik ?? '',
      nama_lengkap: String(akhir.nama_lengkap ?? '').trim().replace(/\s+/g, ' ').toUpperCase(),
      jk: akhir.jenis_kelamin === 'laki-laki' ? 'L' : 'P',
      tanggal_lahir: tanggalIso(akhir.tanggal_lahir),
      nama_ortu: String(akhir.nama_ortu ?? '').trim().replace(/\s+/g, ' ').toUpperCase(),
      posyandu: String(akhir.posyandu ?? ''),
      rt: rtRw.rt,
      rw: rtRw.rw,
      bulan_hadir: bulanUnik.size,
      tanggal_awal: tanggalIso(awal.tanggal_kunjungan),
      berat_awal: bbAwal,
      tanggal_akhir: tanggalIso(akhir.tanggal_kunjungan),
      berat_akhir: bbAkhir,
      selisih_berat: selisihBb,
      tinggi_akhir: angkaAtauNull(akhir.tinggi_cm),
      lila_akhir: angkaAtauNull(akhir.lingkar_lengan_atas_cm),
      status_bb_u: LABEL_BB_U[akhir.status_bb_u] ?? '',
      status_tb_u: LABEL_TB_U[akhir.status_tb_u] ?? '',
      status_bb_tb: LABEL_BB_TB[akhir.status_bb_tb] ?? '',
    })
  }
  return hasil.sort((a, c) => {
    const pos = a.posyandu.localeCompare(c.posyandu)
    if (pos !== 0) return pos
    return a.nama_lengkap.localeCompare(c.nama_lengkap)
  })
}

/** Isi satu lembar bulanan 28 kolom e-PPGBM di dalam workbook. */
function isiLembarDataBulan(buku, {
  namaSheet,
  judulUtama,
  metaBaris,
  pesanKosong,
  baris,
  denganNik,
  warnaTab,
}) {
  const lembar = buku.addWorksheet(namaSheet, {
    properties: warnaTab ? { tabColor: { argb: warnaTab } } : undefined,
    views: [{ state: 'frozen', ySplit: 4, xSplit: 3 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  })

  lembar.mergeCells(1, 1, 1, KEPALA_EKSPOR.length)
  const selJudul = lembar.getCell(1, 1)
  selJudul.value = judulUtama
  selJudul.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
  selJudul.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D68' } }
  selJudul.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  lembar.getRow(1).height = 28

  lembar.mergeCells(2, 1, 2, KEPALA_EKSPOR.length)
  const selMeta = lembar.getCell(2, 1)
  selMeta.value = metaBaris
  selMeta.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF1E3A5F' } }
  selMeta.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF2F8' } }
  selMeta.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  lembar.getRow(2).height = 20

  lembar.getRow(3).height = 8

  const barisKepala = lembar.getRow(4)
  barisKepala.values = KEPALA_EKSPOR
  barisKepala.height = 28
  for (let c = 1; c <= KEPALA_EKSPOR.length; c += 1) {
    const sel = barisKepala.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12538A' } }
    sel.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    sel.border = GARIS_KEPALA
  }

  const lebar = KEPALA_EKSPOR.map((h, i) => Math.max(LEBAR_MIN[i], h.length + 3))

  for (let idx = 0; idx < baris.length; idx += 1) {
    const nilai = nilaiBarisEkspor(baris[idx], idx + 1, denganNik)
    const row = lembar.getRow(5 + idx)
    row.values = nilai
    row.height = 20
    const latar = idx % 2 === 1 ? 'FFF7FAFC' : 'FFFFFFFF'

    for (let c = 1; c <= KEPALA_EKSPOR.length; c += 1) {
      const sel = row.getCell(c)
      const isi = nilai[c - 1]
      const teksUkur = isi === null || isi === undefined ? '' : String(isi)
      if (teksUkur.length + 3 > lebar[c - 1]) {
        lebar[c - 1] = Math.min(LEBAR_MAKS[c - 1], teksUkur.length + 3)
      }

      let warnaTeks = 'FF1E293B'
      let tebal = false
      if (KOLOM_STATUS.has(c) && typeof isi === 'string') {
        if (WARNA_MERAH.has(isi)) {
          warnaTeks = 'FFB91C1C'
          tebal = true
        } else if (WARNA_KUNING.has(isi)) {
          warnaTeks = 'FFB45309'
          tebal = true
        }
      }

      sel.font = { name: 'Calibri', size: 10, bold: tebal, color: { argb: warnaTeks } }
      sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: latar } }
      sel.border = GARIS_TIPIS

      if (c === 2) {
        sel.value = teksUkur
        sel.numFmt = '@'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (c === 1) {
        sel.numFmt = '0'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (KOLOM_DESIMAL_2.has(c)) {
        sel.numFmt = '0.00'
        sel.alignment = { vertical: 'middle', horizontal: 'right' }
      } else if (KOLOM_DESIMAL_1.has(c)) {
        sel.numFmt = '0.0'
        sel.alignment = { vertical: 'middle', horizontal: 'right' }
      } else if (KOLOM_TENGAH.has(c)) {
        if (c === 5 || c === 14) sel.numFmt = '@'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else {
        sel.alignment = { vertical: 'middle', horizontal: 'left' }
      }
    }
  }

  if (baris.length === 0) {
    lembar.mergeCells(5, 1, 5, KEPALA_EKSPOR.length)
    const selKosong = lembar.getCell(5, 1)
    selKosong.value = pesanKosong
    selKosong.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } }
    selKosong.alignment = { vertical: 'middle', horizontal: 'center' }
    lembar.getRow(5).height = 24
  }

  lembar.columns = lebar.map((w) => ({ width: w }))
  lembar.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: KEPALA_EKSPOR.length },
  }
}

const KEPALA_PER_ANAK = [
  'No', 'NIK', 'Nama', 'JK', 'Tgl Lahir', 'Nama Ortu', 'Posyandu', 'RT', 'RW',
  'Bulan Hadir', 'Tgl Ukur Awal', 'BB Awal (kg)', 'Tgl Ukur Terakhir',
  'BB Terakhir (kg)', 'Perubahan BB (kg)', 'TB Terakhir (cm)', 'LiLA Terakhir (cm)',
  'BB/U Terakhir', 'TB/U Terakhir', 'BB/TB Terakhir',
]

/**
 * Bangun Buffer berkas `.xlsx` rekap tahunan Admin Desa (bebas data ganda):
 * - Sheet 1: `Rekap Tahunan` (indikator tahunan, rekapitulasi 12 bulan Jan–Des, sebaran BB/U, TB/U, BB/TB)
 * - Sheet 2: `Rekap Per Anak` (1 baris unik per anak sepanjang tahun, tanpa duplikasi)
 * - Sheet 3–14: `Januari` s.d. `Desember` (data 28 kolom e-PPGBM per bulan, deduplikasi per anak/bulan)
 */
async function buatWorkbookRekapTahunan({
  tahun,
  pengekspor = 'Admin Desa',
  waktuEkspor = new Date(),
  baris = [],
  ringkasan = null,
  denganNik = true,
}) {
  const labelTahun = String(tahun)
  const waktuWib = formatWaktuWib(waktuEkspor)
  const buku = new ExcelJS.Workbook()
  buku.creator = 'Smart Posyandu'
  buku.lastModifiedBy = pengekspor
  buku.created = waktuEkspor
  buku.modified = waktuEkspor

  // Kelompokkan baris menurut bulan (1–12), lalu deduplikasi per anak pada tiap bulan
  const perBulanMentah = Array.from({ length: 12 }, () => [])
  for (const b of baris) {
    const tgl = tanggalIso(b.tanggal_kunjungan)
    const idxBulan = Number(tgl.slice(5, 7)) - 1
    if (idxBulan >= 0 && idxBulan < 12) perBulanMentah[idxBulan].push(b)
  }
  const perBulanBersih = perBulanMentah.map((daftar) => dedupBarisPerAnak(daftar))
  const semuaBarisBersih = perBulanBersih.flat()
  const daftarUnikAnak = ringkasPerAnakTahunan(semuaBarisBersih)

  // --- Sheet 1: Rekap Tahunan (Ringkasan Eksekutif & 12 Bulan) --------------
  const sheetRingkas = buku.addWorksheet('Rekap Tahunan', {
    properties: { tabColor: { argb: 'FF0F3D68' } },
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  sheetRingkas.columns = [
    { width: 28 },
    { width: 15 },
    { width: 15 },
    { width: 15 },
    { width: 16 },
    { width: 22 },
  ]

  sheetRingkas.mergeCells('A1:F1')
  const judulRingkas = sheetRingkas.getCell('A1')
  judulRingkas.value = `REKAP TAHUNAN SMART POSYANDU — TAHUN ${labelTahun}`
  judulRingkas.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
  judulRingkas.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D68' } }
  judulRingkas.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  sheetRingkas.getRow(1).height = 28

  sheetRingkas.mergeCells('A2:F2')
  const metaRingkas = sheetRingkas.getCell('A2')
  metaRingkas.value =
    `Diekspor oleh: ${pengekspor}  |  Waktu: ${waktuWib}  |  NIK: ${denganNik ? 'Disertakan' : 'Disembunyikan'}`
  metaRingkas.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } }
  metaRingkas.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF2F8' } }
  metaRingkas.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  sheetRingkas.getRow(2).height = 20

  const indikator = [
    ['Periode Laporan', `Januari – Desember ${labelTahun}`],
    ['Cakupan Wilayah', ringkasan?.posyandu?.nama || 'Semua Posyandu'],
    ['Total Balita Unik Berkunjung', daftarUnikAnak.length || (ringkasan?.jumlah_balita_tercatat ?? 0)],
    ['Balita Aktif Terdaftar', ringkasan?.balita_terdaftar ?? '-'],
    ['Total Pengukuran Unik (Jan–Des)', semuaBarisBersih.length],
    ['Susunan Lembar Kerja', 'Rekap Tahunan · Rekap Per Anak · Januari–Desember'],
  ]

  const kepalaIndikator = sheetRingkas.getRow(4)
  kepalaIndikator.values = ['Indikator Tahunan', 'Nilai']
  sheetRingkas.mergeCells('B4:F4')
  kepalaIndikator.height = 22
  for (let c = 1; c <= 6; c += 1) {
    const sel = kepalaIndikator.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12538A' } }
    sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
    sel.border = GARIS_KEPALA
  }

  let barisBerikut = 5
  indikator.forEach(([kunci, nilai], i) => {
    const row = sheetRingkas.getRow(barisBerikut)
    row.getCell(1).value = kunci
    row.getCell(2).value = nilai
    sheetRingkas.mergeCells(barisBerikut, 2, barisBerikut, 6)
    row.height = 20
    const latar = i % 2 === 1 ? 'FFF7FAFC' : 'FFFFFFFF'
    for (let c = 1; c <= 6; c += 1) {
      const sel = row.getCell(c)
      sel.font = { name: 'Calibri', size: 10, bold: c === 2, color: { argb: 'FF1E293B' } }
      sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: latar } }
      sel.border = GARIS_TIPIS
      sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
    }
    if (typeof nilai === 'number') row.getCell(2).numFmt = '#,##0'
    barisBerikut += 1
  })

  // Tabel Rincian per Bulan (Jan–Des)
  barisBerikut += 1
  const judulBulanan = sheetRingkas.getRow(barisBerikut)
  judulBulanan.getCell(1).value = `Rekapitulasi Per Bulan — Tahun ${labelTahun}`
  sheetRingkas.mergeCells(barisBerikut, 1, barisBerikut, 6)
  judulBulanan.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F3D68' } }
  judulBulanan.height = 22

  const headerBulanan = sheetRingkas.getRow(barisBerikut + 1)
  headerBulanan.values = [
    'Bulan', 'Balita Diukur', 'BB/U Normal', 'BB/U Kurang / Sangat', 'TB/U Pendek / Sangat', 'BB/TB Gizi Baik',
  ]
  headerBulanan.height = 24
  for (let c = 1; c <= 6; c += 1) {
    const sel = headerBulanan.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12538A' } }
    sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right', wrapText: true }
    sel.border = GARIS_KEPALA
  }

  let totDiukur = 0
  let totNormal = 0
  let totKurang = 0
  let totPendek = 0
  let totGiziBaik = 0
  barisBerikut += 2

  for (let m = 0; m < 12; m += 1) {
    const dataBulan = perBulanBersih[m]
    const nDiukur = dataBulan.length
    const nNormal = dataBulan.filter((r) => r.status_bb_u === 'normal').length
    const nKurang = dataBulan.filter((r) => r.status_bb_u === 'kurang' || r.status_bb_u === 'sangat_kurang').length
    const nPendek = dataBulan.filter((r) => r.status_tb_u === 'pendek' || r.status_tb_u === 'sangat_pendek').length
    const nGiziBaik = dataBulan.filter((r) => r.status_bb_tb === 'gizi_baik').length
    totDiukur += nDiukur
    totNormal += nNormal
    totKurang += nKurang
    totPendek += nPendek
    totGiziBaik += nGiziBaik

    const row = sheetRingkas.getRow(barisBerikut)
    row.values = [NAMA_BULAN_PENUH[m], nDiukur, nNormal, nKurang, nPendek, nGiziBaik]
    row.height = 19
    const latar = m % 2 === 1 ? 'FFF7FAFC' : 'FFFFFFFF'
    for (let c = 1; c <= 6; c += 1) {
      const sel = row.getCell(c)
      sel.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } }
      sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: latar } }
      sel.border = GARIS_TIPIS
      sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
      if (c > 1) sel.numFmt = '#,##0'
    }
    barisBerikut += 1
  }

  const rowTotalBulan = sheetRingkas.getRow(barisBerikut)
  rowTotalBulan.values = ['Total Tahun', totDiukur, totNormal, totKurang, totPendek, totGiziBaik]
  rowTotalBulan.height = 21
  for (let c = 1; c <= 6; c += 1) {
    const sel = rowTotalBulan.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F3D68' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF2F8' } }
    sel.border = GARIS_TIPIS
    sel.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' }
    if (c > 1) sel.numFmt = '#,##0'
  }
  barisBerikut += 2

  if (ringkasan) {
    barisBerikut = tambahTabelSebaran(
      sheetRingkas,
      barisBerikut,
      `Sebaran Status BB/U Tahun ${labelTahun}`,
      ringkasan.sebaran_bb_u,
    )
    barisBerikut = tambahTabelSebaran(
      sheetRingkas,
      barisBerikut,
      `Sebaran Status TB/U Tahun ${labelTahun}`,
      ringkasan.sebaran_tb_u,
    )
    tambahTabelSebaran(
      sheetRingkas,
      barisBerikut,
      `Sebaran Status BB/TB Tahun ${labelTahun}`,
      ringkasan.sebaran_bb_tb,
    )
  }

  // --- Sheet 2: Rekap Per Anak (1 baris unik per anak, bebas double) --------
  const sheetAnak = buku.addWorksheet('Rekap Per Anak', {
    properties: { tabColor: { argb: 'FF166534' } },
    views: [{ state: 'frozen', ySplit: 4, xSplit: 3 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  })

  sheetAnak.mergeCells(1, 1, 1, KEPALA_PER_ANAK.length)
  const judulAnak = sheetAnak.getCell(1, 1)
  judulAnak.value = `REKAP PER ANAK (UNIK) SMART POSYANDU — TAHUN ${labelTahun}`
  judulAnak.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
  judulAnak.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14532D' } }
  judulAnak.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  sheetAnak.getRow(1).height = 28

  sheetAnak.mergeCells(2, 1, 2, KEPALA_PER_ANAK.length)
  const metaAnak = sheetAnak.getCell(2, 1)
  metaAnak.value =
    `1 baris per balita (tanpa duplikasi)  |  Total: ${daftarUnikAnak.length} anak` +
    `  |  Diekspor oleh: ${pengekspor}  |  ${waktuWib}`
  metaAnak.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF14532D' } }
  metaAnak.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } }
  metaAnak.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  sheetAnak.getRow(2).height = 20

  sheetAnak.getRow(3).height = 8

  const kepalaAnak = sheetAnak.getRow(4)
  kepalaAnak.values = KEPALA_PER_ANAK
  kepalaAnak.height = 28
  for (let c = 1; c <= KEPALA_PER_ANAK.length; c += 1) {
    const sel = kepalaAnak.getCell(c)
    sel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF166534' } }
    sel.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    sel.border = GARIS_KEPALA
  }

  const lebarAnak = [
    5, 20, 24, 6, 13, 22, 18, 6, 6,
    12, 14, 12, 16, 14, 15, 14, 14, 15, 15, 18,
  ]
  const kolomTengahAnak = new Set([1, 4, 5, 8, 9, 10, 11, 13, 18, 19, 20])
  const kolomDesimal2Anak = new Set([12, 14, 15])
  const kolomDesimal1Anak = new Set([16, 17])
  const kolomStatusAnak = new Set([18, 19, 20])

  daftarUnikAnak.forEach((a, idx) => {
    const nikTeks = denganNik && a.nik ? String(a.nik).trim() : ''
    const nilai = [
      idx + 1,
      nikTeks,
      a.nama_lengkap,
      a.jk,
      a.tanggal_lahir,
      a.nama_ortu,
      a.posyandu,
      a.rt,
      a.rw,
      a.bulan_hadir,
      a.tanggal_awal,
      a.berat_awal,
      a.tanggal_akhir,
      a.berat_akhir,
      a.selisih_berat,
      a.tinggi_akhir,
      a.lila_akhir,
      a.status_bb_u,
      a.status_tb_u,
      a.status_bb_tb,
    ]
    const row = sheetAnak.getRow(5 + idx)
    row.values = nilai
    row.height = 20
    const latar = idx % 2 === 1 ? 'FFF7FAFC' : 'FFFFFFFF'

    for (let c = 1; c <= KEPALA_PER_ANAK.length; c += 1) {
      const sel = row.getCell(c)
      const isi = nilai[c - 1]
      const teks = isi === null || isi === undefined ? '' : String(isi)
      if (teks.length + 3 > lebarAnak[c - 1]) {
        lebarAnak[c - 1] = Math.min(34, teks.length + 3)
      }

      let warnaTeks = 'FF1E293B'
      let tebal = false
      if (kolomStatusAnak.has(c) && typeof isi === 'string') {
        if (WARNA_MERAH.has(isi)) {
          warnaTeks = 'FFB91C1C'
          tebal = true
        } else if (WARNA_KUNING.has(isi)) {
          warnaTeks = 'FFB45309'
          tebal = true
        }
      }

      sel.font = { name: 'Calibri', size: 10, bold: tebal, color: { argb: warnaTeks } }
      sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: latar } }
      sel.border = GARIS_TIPIS

      if (c === 2) {
        sel.value = teks
        sel.numFmt = '@'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (c === 1 || c === 10) {
        sel.numFmt = '0'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (kolomDesimal2Anak.has(c)) {
        sel.numFmt = c === 15 ? '+0.00;-0.00;0.00' : '0.00'
        sel.alignment = { vertical: 'middle', horizontal: 'right' }
      } else if (kolomDesimal1Anak.has(c)) {
        sel.numFmt = '0.0'
        sel.alignment = { vertical: 'middle', horizontal: 'right' }
      } else if (kolomTengahAnak.has(c)) {
        if (c === 5 || c === 11 || c === 13) sel.numFmt = '@'
        sel.alignment = { vertical: 'middle', horizontal: 'center' }
      } else {
        sel.alignment = { vertical: 'middle', horizontal: 'left' }
      }
    }
  })

  if (daftarUnikAnak.length === 0) {
    sheetAnak.mergeCells(5, 1, 5, KEPALA_PER_ANAK.length)
    const selKosong = sheetAnak.getCell(5, 1)
    selKosong.value = `Belum ada data pengukuran balita pada tahun ${labelTahun}.`
    selKosong.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } }
    selKosong.alignment = { vertical: 'middle', horizontal: 'center' }
    sheetAnak.getRow(5).height = 24
  }

  sheetAnak.columns = lebarAnak.map((w) => ({ width: w }))
  sheetAnak.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: KEPALA_PER_ANAK.length },
  }

  // --- Sheet 3–14: Satu Sheet per Bulan (Januari – Desember) ----------------
  for (let m = 0; m < 12; m += 1) {
    const namaBulanIni = NAMA_BULAN_PENUH[m]
    const dataBulan = perBulanBersih[m]
    isiLembarDataBulan(buku, {
      namaSheet: namaBulanIni,
      judulUtama: `REKAP BULAN ${namaBulanIni.toUpperCase()} ${labelTahun} — SMART POSYANDU`,
      metaBaris:
        `Diekspor oleh: ${pengekspor}  |  Waktu: ${waktuWib}  |  Jumlah Balita: ${dataBulan.length} anak` +
        `  |  NIK: ${denganNik ? 'Disertakan' : 'Disembunyikan'}`,
      pesanKosong: `Belum ada data pengukuran yang tercatat pada bulan ${namaBulanIni} ${labelTahun}.`,
      baris: dataBulan,
      denganNik,
      warnaTab: dataBulan.length > 0 ? 'FF12538A' : 'FFCBD5E1',
    })
  }

  const keluaran = await buku.xlsx.writeBuffer()
  return Buffer.from(keluaran)
}

module.exports = {
  KEPALA_EKSPOR,
  KEPALA_PER_ANAK,
  nilaiBarisEkspor,
  dedupBarisPerAnak,
  ringkasPerAnakTahunan,
  buatWorkbookRekapBulanan,
  buatWorkbookRekapTahunan,
}
