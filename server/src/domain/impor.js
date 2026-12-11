// Parsing berkas e-PPGBM (XLSX/XLS/CSV) dan penyiapan baris untuk basis data.
//
// Murni: tidak menyentuh basis data. Dipakai skrip CLI (dua berkas bulanan)
// dan unggahan admin lewat `/impor` (satu berkas).
//
// Kolom wajib sengaja sedikit: Nama, JK, Tgl Lahir, Posyandu, Tanggal
// Pengukuran, Berat. Kolom status boleh kosong; server menghitung z-skor WHO
// bila nilainya tidak ada.

const path = require('node:path')
const crypto = require('node:crypto')
const XLSX = require('xlsx')
const {
  KODE_BB_U, KODE_TB_U, KODE_BB_TB, kodeKpsp, yaTidak,
  beratKg, panjangCm, lilaCm, nomorRtRw, gabungRtRw, usiaBulanKalender,
} = require('./eppgbm')
const { hitungStatusWho } = require('./status_who')

const PENANDA_CLI = 'impor-eppgbm'

const KOLOM_WAJIB = [
  'Nama', 'JK', 'Tgl Lahir', 'Posyandu', 'Tanggal Pengukuran', 'Berat',
]

const KOLOM_DIKENAL = [
  'No', 'NIK', 'Nama', 'JK', 'Tgl Lahir', 'BB Lahir', 'TB Lahir', 'Nama Ortu',
  'Desa/Kel', 'Posyandu', 'RT', 'RW', 'Usia Saat Ukur', 'Tanggal Pengukuran',
  'Berat', 'Tinggi', 'Cara Ukur', 'LiLA', 'BB/U', 'ZS BB/U', 'TB/U', 'ZS TB/U',
  'BB/TB', 'ZS BB/TB', 'Naik Berat Badan', 'KPSP', 'Kelas Ibu Balita', 'MBG',
]

/** Padanan nama kepala kolom (huruf kecil, spasi tunggal) ke nama baku e-PPGBM. */
const ALIAS_KOLOM = {
  no: 'No',
  nomor: 'No',
  nik: 'NIK',
  'nik balita': 'NIK',
  'nik anak': 'NIK',
  nama: 'Nama',
  'nama balita': 'Nama',
  'nama anak': 'Nama',
  'nama lengkap': 'Nama',
  jk: 'JK',
  'jenis kelamin': 'JK',
  kelamin: 'JK',
  'tgl lahir': 'Tgl Lahir',
  'tanggal lahir': 'Tgl Lahir',
  'bb lahir': 'BB Lahir',
  'berat lahir': 'BB Lahir',
  'tb lahir': 'TB Lahir',
  'pb lahir': 'TB Lahir',
  'panjang lahir': 'TB Lahir',
  'nama ortu': 'Nama Ortu',
  'nama orang tua': 'Nama Ortu',
  'nama wali': 'Nama Ortu',
  ortu: 'Nama Ortu',
  'desa/kel': 'Desa/Kel',
  desa: 'Desa/Kel',
  kelurahan: 'Desa/Kel',
  'desa/kelurahan': 'Desa/Kel',
  posyandu: 'Posyandu',
  'nama posyandu': 'Posyandu',
  rt: 'RT',
  rw: 'RW',
  'usia saat ukur': 'Usia Saat Ukur',
  usia: 'Usia Saat Ukur',
  'tanggal pengukuran': 'Tanggal Pengukuran',
  'tgl pengukuran': 'Tanggal Pengukuran',
  'tanggal ukur': 'Tanggal Pengukuran',
  'tgl ukur': 'Tanggal Pengukuran',
  'tanggal kunjungan': 'Tanggal Pengukuran',
  berat: 'Berat',
  'berat badan': 'Berat',
  bb: 'Berat',
  'berat (kg)': 'Berat',
  tinggi: 'Tinggi',
  'tinggi badan': 'Tinggi',
  'panjang badan': 'Tinggi',
  tb: 'Tinggi',
  'tinggi (cm)': 'Tinggi',
  'cara ukur': 'Cara Ukur',
  'posisi ukur': 'Cara Ukur',
  lila: 'LiLA',
  'lingkar lengan atas': 'LiLA',
  'bb/u': 'BB/U',
  'zs bb/u': 'ZS BB/U',
  'z-skor bb/u': 'ZS BB/U',
  'tb/u': 'TB/U',
  'zs tb/u': 'ZS TB/U',
  'z-skor tb/u': 'ZS TB/U',
  'bb/tb': 'BB/TB',
  'zs bb/tb': 'ZS BB/TB',
  'z-skor bb/tb': 'ZS BB/TB',
  'naik berat badan': 'Naik Berat Badan',
  'naik bb': 'Naik Berat Badan',
  kpsp: 'KPSP',
  'kelas ibu balita': 'Kelas Ibu Balita',
  'kelas ibu': 'Kelas Ibu Balita',
  mbg: 'MBG',
}

/** Panduan resmi 28 kolom e-PPGBM (sesuai KETENGER NOV.xlsx). */
const PANDUAN_KOLOM = [
  ['No', 'Opsional', 'Angka urut (1, 2, 3, ...)', '1', 'Nomor urut baris (boleh kosong).'],
  ['NIK', 'Opsional', '16 digit angka (tanpa spasi)', '3302000101240001', 'Kunci pencocokan utama agar balita tidak ganda. Disimpan terenkripsi.'],
  ['Nama', 'Wajib', 'Teks nama lengkap balita', 'BUDI SANTOSO', 'Wajib diisi. Baris tanpa nama dilewati.'],
  ['JK', 'Wajib', 'L / P (atau Laki-laki / Perempuan)', 'L', 'Jenis kelamin balita.'],
  ['Tgl Lahir', 'Wajib', 'Tanggal Excel, YYYY-MM-DD, atau DD/MM/YYYY', '2024-05-12', 'Usia saat ukur harus 0-84 bulan.'],
  ['BB Lahir', 'Opsional', 'kg (0,3-40) atau gram (mis. 3200)', '3.2', 'Nilai > 100 otomatis dikonversi dari gram ke kg.'],
  ['TB Lahir', 'Opsional', 'cm (25-70)', '49', 'Panjang badan saat lahir dalam cm.'],
  ['Nama Ortu', 'Opsional', 'Teks nama orang tua / wali', 'SITI AMINAH', 'Dicatat sebagai wali utama bila balita belum punya wali.'],
  ['Desa/Kel', 'Opsional', 'Nama desa/kelurahan', 'KETENGER', 'Dipakai saat membuat Posyandu baru yang belum terdaftar.'],
  ['Posyandu', 'Wajib', 'Nama unit Posyandu', 'MUJI LESTARI I', 'Posyandu baru dibuat otomatis bila belum ada di daftar.'],
  ['RT', 'Opsional', 'Angka 1-30', '7', 'Digabung bersama RW menjadi RT/RW (mis. 7/2).'],
  ['RW', 'Opsional', 'Angka 1-30', '2', 'Digabung bersama RT menjadi RT/RW.'],
  ['Usia Saat Ukur', 'Opsional', 'Teks (mis. 2 Tahun - 6 Bulan - 0 Hari)', '2 Tahun - 6 Bulan - 0 Hari', 'Informatif; sistem menghitung usia otomatis dari Tgl Lahir & Tanggal Pengukuran.'],
  ['Tanggal Pengukuran', 'Wajib', 'Tanggal Excel, YYYY-MM-DD, atau DD/MM/YYYY', '2026-11-11', 'Kunjungan pada tanggal yang sama memperbarui data lama (tidak menggandakan).'],
  ['Berat', 'Wajib', 'kg (1-40) atau gram (mis. 9915)', '12.4', 'Wajib. Nilai > 100 otomatis dikonversi dari gram ke kg.'],
  ['Tinggi', 'Opsional', 'cm (30-130)', '88.5', 'Panjang/tinggi badan dalam cm (koma atau titik diterima).'],
  ['Cara Ukur', 'Opsional', 'Berdiri atau Terlentang', 'Berdiri', 'Terlentang untuk < 24 bln, Berdiri untuk >= 24 bln (koreksi otomatis 0,7 cm bila berbeda).'],
  ['LiLA', 'Opsional', 'cm (8-30)', '15.2', 'Lingkar lengan atas; nilai 0 atau di luar 8-30 cm dikosongkan dengan peringatan.'],
  ['BB/U', 'Opsional', 'Normal / Kurang / Sangat Kurang / Risiko Lebih', 'Normal', 'Bila kosong, server menghitung otomatis memakai acuan WHO 2006.'],
  ['ZS BB/U', 'Opsional', 'Angka desimal (mis. -1.25 atau 0.42)', '-0.21', 'Z-skor BB/U; dihitung otomatis WHO 2006 bila kosong.'],
  ['TB/U', 'Opsional', 'Normal / Pendek / Sangat Pendek', 'Normal', 'Bila kosong, server menghitung otomatis memakai acuan WHO 2006.'],
  ['ZS TB/U', 'Opsional', 'Angka desimal', '-0.68', 'Z-skor TB/U; dihitung otomatis WHO 2006 bila kosong.'],
  ['BB/TB', 'Opsional', 'Gizi Baik / Gizi Kurang / Gizi Buruk / Risiko Gizi Lebih / Gizi Lebih / Obesitas / Outlier', 'Gizi Baik', 'Bila kosong, server menghitung otomatis memakai acuan WHO 2006.'],
  ['ZS BB/TB', 'Opsional', 'Angka desimal', '0.18', 'Z-skor BB/TB; dihitung otomatis WHO 2006 bila kosong.'],
  ['Naik Berat Badan', 'Opsional', 'T, N, atau B', 'T', 'Bila kosong, sistem menghitung dari perbandingan berat kunjungan sebelumnya.'],
  ['KPSP', 'Opsional', 'Sesuai / Meragukan / Penyimpangan / -', 'Sesuai', 'Hasil skrining perkembangan KPSP ("-" = belum diperiksa).'],
  ['Kelas Ibu Balita', 'Opsional', 'Ya / Tidak / -', 'Ya', 'Keikutsertaan Kelas Ibu Balita ("-" = belum dicatat).'],
  ['MBG', 'Opsional', 'Ya / Tidak / -', 'Ya', 'Penerima Makan Bergizi Gratis ("-" = belum dicatat).'],
]

function normalKepala(nilai) {
  const bersih = String(nilai ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return ALIAS_KOLOM[bersih.toLowerCase()] ?? bersih
}

function caraUkurNilai(nilai) {
  const teks = String(nilai ?? '').trim().toUpperCase()
  if (teks === 'BERDIRI' || teks === 'TB') return 'berdiri'
  if (teks === 'TERLENTANG' || teks === 'PB') return 'terlentang'
  return null
}

function uuidDari(teks) {
  const h = crypto.createHash('sha1').update(teks).digest()
  const b = Buffer.from(h.subarray(0, 16))
  b[6] = (b[6] & 0x0f) | 0x50
  b[8] = (b[8] & 0x3f) | 0x80
  const x = b.toString('hex')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`
}

/** Tanggal dari sel Excel atau teks. Serial = tengah malam waktu dinding. */
function tanggalNilai(s) {
  if (s instanceof Date && !Number.isNaN(s.getTime())) return s.toISOString().slice(0, 10)
  const teks = String(s ?? '').trim()
  if (!teks) return null
  const angka = Number(teks)
  if (Number.isFinite(angka) && angka > 20000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(angka) * 86400000)
      .toISOString()
      .slice(0, 10)
  }
  let cocok = teks.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/)
  let tahun
  let bulan
  let hari
  if (cocok) {
    [, tahun, bulan, hari] = cocok
  } else {
    // Indonesia menulis tanggal hari/bulan/tahun (/, -, atau titik).
    cocok = teks.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
    if (!cocok) return null
    hari = cocok[1]
    bulan = cocok[2]
    tahun = cocok[3]
  }
  const tanggal = new Date(Date.UTC(Number(tahun), Number(bulan) - 1, Number(hari)))
  if (
    tanggal.getUTCFullYear() !== Number(tahun) ||
    tanggal.getUTCMonth() !== Number(bulan) - 1 ||
    tanggal.getUTCDate() !== Number(hari)
  ) return null
  return tanggal.toISOString().slice(0, 10)
}

/** 'L'/'P'/'Laki-laki'/'Perempuan' -> kode internal. */
function jenisKelamin(nilai) {
  const teks = String(nilai ?? '').trim().toUpperCase()
  if (['L', 'LAKI-LAKI', 'LAKI LAKI', 'M'].includes(teks)) return 'laki-laki'
  if (['P', 'PEREMPUAN', 'F'].includes(teks)) return 'perempuan'
  return null
}

/**
 * Baca satu berkas. `sumber` boleh path atau Buffer. `nama` dipakai untuk
 * memilih parser CSV dan untuk kolom `berkas` tiap baris.
 */
function bacaBerkas(sumber, nama = '') {
  const judul = path.basename(String(nama || (Buffer.isBuffer(sumber) ? 'unggahan' : sumber)))
  let buku
  if (Buffer.isBuffer(sumber)) {
    if (/\.csv$/i.test(judul)) {
      const teksCsv = sumber.toString('utf8').replace(/^\uFEFF/, '')
      buku = XLSX.read(teksCsv, {
        type: 'string', cellDates: false, raw: true, FS: deteksiPemisahCsv(teksCsv),
      })
    } else {
      buku = XLSX.read(sumber, { type: 'buffer', cellDates: false })
    }
  } else {
    buku = XLSX.readFile(sumber, { cellDates: false })
  }
  const lembar = buku.Sheets[buku.SheetNames[0]]
  if (!lembar) throw new Error(`${judul}: lembar kerja kosong`)
  const baris = XLSX.utils.sheet_to_json(lembar, { header: 1, raw: true, defval: null })

  // Berkas e-PPGBM (KETENGER NOV.xlsx) punya baris judul "Data Tanggal : ..."
  // pada baris 1 dan 28 kepala kolom di baris 2; CSV sederhana bisa di baris 1.
  // Cari baris kepala secara dinamis dengan normalisasi nama kolom + alias.
  const kandidat = []
  baris.forEach((r, i) => {
    if (!Array.isArray(r)) return
    const teks = r.map(normalKepala)
    if (teks.includes('Nama')) {
      kandidat.push({ i, lengkap: teks.includes('Tgl Lahir') || teks.includes('NIK') || teks.includes('Berat') })
    }
  })
  const indeksKepala = (kandidat.find((k) => k.lengkap) ?? kandidat[0])?.i ?? -1
  if (indeksKepala < 0) {
    const salah = new Error(`${judul}: baris judul (Nama, Tgl Lahir, Posyandu, Tanggal Pengukuran, Berat) tidak ditemukan`)
    salah.kode = 'kolom_tidak_lengkap'
    salah.kurang = KOLOM_WAJIB
    throw salah
  }
  const kepala = baris[indeksKepala].map(normalKepala)
  const kolom = {}
  kepala.forEach((namaKolom, i) => {
    if (namaKolom && kolom[namaKolom] === undefined) kolom[namaKolom] = i
  })
  const kurang = KOLOM_WAJIB.filter((k) => kolom[k] === undefined)
  if (kurang.length) {
    const salah = new Error(`${judul}: kolom wajib tidak ditemukan: ${kurang.join(', ')}`)
    salah.kode = 'kolom_tidak_lengkap'
    salah.kurang = kurang
    throw salah
  }

  const ambil = (r, namaKolom) => (
    kolom[namaKolom] === undefined ? null : r[kolom[namaKolom]]
  )
  const hasil = []
  for (let i = indeksKepala + 1; i < baris.length; i += 1) {
    const r = baris[i]
    if (!r || !String(ambil(r, 'Nama') ?? '').trim()) continue
    hasil.push({
      berkas: judul,
      baris: i + 1,
      nik: String(ambil(r, 'NIK') ?? '').replace(/\D/g, ''),
      nama: String(ambil(r, 'Nama')).trim().replace(/\s+/g, ' ').toUpperCase(),
      jk: String(ambil(r, 'JK') ?? '').trim().toUpperCase(),
      lahir: tanggalNilai(ambil(r, 'Tgl Lahir')),
      bb_lahir: ambil(r, 'BB Lahir'),
      tb_lahir: ambil(r, 'TB Lahir'),
      ortu: String(ambil(r, 'Nama Ortu') ?? '').trim().replace(/\s+/g, ' ').toUpperCase(),
      desa: String(ambil(r, 'Desa/Kel') ?? '').trim(),
      posyandu: String(ambil(r, 'Posyandu') ?? '').trim(),
      rt: ambil(r, 'RT'),
      rw: ambil(r, 'RW'),
      tanggal: tanggalNilai(ambil(r, 'Tanggal Pengukuran')),
      bb: ambil(r, 'Berat'),
      tb: ambil(r, 'Tinggi'),
      cara: String(ambil(r, 'Cara Ukur') ?? '').trim(),
      lila: ambil(r, 'LiLA'),
      bbu: String(ambil(r, 'BB/U') ?? '').trim(),
      zbbu: ambil(r, 'ZS BB/U'),
      tbu: String(ambil(r, 'TB/U') ?? '').trim(),
      ztbu: ambil(r, 'ZS TB/U'),
      bbtb: String(ambil(r, 'BB/TB') ?? '').trim(),
      zbbtb: ambil(r, 'ZS BB/TB'),
      naik: String(ambil(r, 'Naik Berat Badan') ?? '').trim().toUpperCase(),
      kpsp: String(ambil(r, 'KPSP') ?? '').trim(),
      kelas: String(ambil(r, 'Kelas Ibu Balita') ?? '').trim(),
      mbg: String(ambil(r, 'MBG') ?? '').trim(),
    })
  }
  hasil.kolom = KOLOM_DIKENAL.filter((k) => kolom[k] !== undefined)
  return hasil
}

function normalNama(nama) {
  return String(nama).toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim()
}

function kemiripan(a, b) {
  if (a === b) return 1
  if (!a.length || !b.length) return 0
  const bigram = (s) => {
    const keluar = new Map()
    for (let i = 0; i < s.length - 1; i += 1) {
      const k = s.slice(i, i + 2)
      keluar.set(k, (keluar.get(k) ?? 0) + 1)
    }
    return keluar
  }
  const x = bigram(a)
  const y = bigram(b)
  let irisan = 0
  for (const [k, n] of x) irisan += Math.min(n, y.get(k) ?? 0)
  return (2 * irisan) / (a.length - 1 + b.length - 1)
}

/**
 * Kelompokkan baris menjadi satu balita. NIK 16 digit adalah kunci utama;
 * NIK 10 digit dicocokkan ke NIK 16 lewat tanggal lahir + nama.
 */
function kelompokkan(semua) {
  const nik16 = semua.filter((r) => r.nik.length === 16)
  const alias = new Map()
  for (const r of semua) {
    if (r.nik.length !== 10) continue
    const kandidat = nik16
      .filter((n) => n.lahir === r.lahir)
      .map((n) => ({ nik: n.nik, skor: kemiripan(normalNama(r.nama), normalNama(n.nama)) }))
      .sort((a, b) => b.skor - a.skor)
    if (kandidat.length === 1) alias.set(r.nik, kandidat[0].nik)
    else if (kandidat[0]?.skor >= 0.78) alias.set(r.nik, kandidat[0].nik)
  }
  // NIK berubah antar bulan: nama + tanggal lahir sama persis -> satu anak.
  const gantiNik = new Map()
  for (const a of nik16) {
    for (const b of nik16) {
      if (a.nik === b.nik) continue
      if (a.lahir !== b.lahir) continue
      const aBaru = a.berkas.includes('NOV')
      const bBaru = b.berkas.includes('NOV')
      if (!aBaru || bBaru) continue
      if (kemiripan(normalNama(a.nama), normalNama(b.nama)) >= 0.95) {
        gantiNik.set(b.nik, a.nik)
      }
    }
  }
  // NIK 16 digit bisa berubah antar bulan untuk anak yang sama. Nama +
  // tanggal lahir yang hampir sama lebih kuat daripada NIK yang berbeda.
  const gantiNama = new Map()
  for (const a of nik16) {
    for (const b of nik16) {
      if (a.nik === b.nik) continue
      if (a.lahir !== b.lahir) continue
      const aBaru = a.berkas.includes('NOV')
      const bBaru = b.berkas.includes('NOV')
      if (!aBaru || bBaru) continue
      if (kemiripan(normalNama(a.nama), normalNama(b.nama)) >= 0.82) {
        gantiNama.set(b.nik, gantiNik.get(a.nik) ?? a.nik)
      }
    }
  }
  const kunci = (r) => {
    if (r.nik.length === 16) return `nik:${gantiNama.get(r.nik) ?? gantiNik.get(r.nik) ?? r.nik}`
    if (alias.has(r.nik)) return `nik:${alias.get(r.nik)}`
    if (r.nik.length === 10) return `nik10:${r.nik}`
    return `nama:${normalNama(r.nama)}:${r.lahir}`
  }
  const peta = new Map()
  for (const r of semua) {
    const k = kunci(r)
    if (!peta.has(k)) peta.set(k, [])
    peta.get(k).push(r)
  }
  return { peta, alias, gantiNik }
}

function terbaru(daftar) {
  return [...daftar].sort((a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0))
}

function pilih16(daftar) {
  return daftar.find((r) => r.nik.length === 16)?.nik ?? daftar[0]?.nik ?? null
}

function siapkanBalita(kunci, daftar, peringatan) {
  const urut = terbaru(daftar)
  const akhir = urut[urut.length - 1]
  const nik = pilih16(daftar)
  if (nik && nik.length === 10) {
    peringatan.push(`${akhir.nama}: NIK hanya 10 digit (${nik}); disimpan apa adanya`)
  }
  const bbl = [...urut].reverse().map((r) => beratKg(r.bb_lahir, { lahir: true })).find((v) => v != null) ?? null
  const tbl = [...urut].reverse().map((r) => panjangCm(r.tb_lahir, { lahir: true })).find((v) => v != null) ?? null
  const rt = [...urut].reverse().map((r) => nomorRtRw(r.rt)).find((v) => v != null) ?? null
  const rw = [...urut].reverse().map((r) => nomorRtRw(r.rw)).find((v) => v != null) ?? null
  const ortu = [...urut].reverse().map((r) => r.ortu).find(Boolean) ?? null
  const posyandu = [...urut].reverse().map((r) => r.posyandu).find(Boolean) ?? null
  const desa = [...urut].reverse().map((r) => r.desa).find(Boolean) ?? null
  if (!akhir.lahir) {
    peringatan.push(`Baris ${akhir.baris} (${akhir.nama}): tanggal lahir kosong/tidak sah; dilewati`)
    return null
  }
  const jk = jenisKelamin(akhir.jk)
  if (!jk) {
    peringatan.push(`Baris ${akhir.baris} (${akhir.nama}): jenis kelamin "${akhir.jk || '-'}" tidak dikenal (pakai L/P); dilewati`)
    return null
  }
  if (!posyandu) {
    peringatan.push(`Baris ${akhir.baris} (${akhir.nama}): kolom Posyandu kosong; dilewati`)
    return null
  }
  return {
    id: uuidDari(`balita:${kunci}`),
    nama_lengkap: akhir.nama,
    nik,
    jenis_kelamin: jk,
    tanggal_lahir: akhir.lahir,
    berat_lahir_kg: bbl,
    panjang_lahir_cm: tbl,
    nama_ibu_kandung: null,
    aktif: true,
    posyandu,
    desa,
    ortu,
    rt_rw: gabungRtRw(rt, rw),
  }
}

function angkaZ(nilai) {
  if (nilai === null || nilai === undefined) return null
  const teks = String(nilai).trim().replace(',', '.')
  if (!teks || teks === '-') return null
  const n = Number(teks)
  return Number.isFinite(n) && Math.abs(n) < 99 ? Math.round(n * 100) / 100 : null
}

function siapkanKunjungan(anak, r, peringatan) {
  const bb = beratKg(r.bb)
  if (bb == null) {
    peringatan.push(`${r.nama} ${r.tanggal ?? `baris ${r.baris}`}: berat "${r.bb}" tidak masuk akal; kunjungan dilewati`)
    return null
  }
  if (!r.tanggal) {
    peringatan.push(`${r.nama} baris ${r.baris}: tanggal pengukuran tidak sah; kunjungan dilewati`)
    return null
  }
  const tinggi = panjangCm(r.tb)
  const lila = lilaCm(r.lila)
  if (r.lila != null && String(r.lila).trim() !== '' && lila == null) {
    peringatan.push(`${r.nama} ${r.tanggal}: LiLA "${r.lila}" di luar 8-30 cm; dikosongkan`)
  }
  const usiaBulan = usiaBulanKalender(anak.tanggal_lahir, r.tanggal)
  if (usiaBulan == null || usiaBulan < 0 || usiaBulan > 84) {
    peringatan.push(`${r.nama} ${r.tanggal}: usia ${usiaBulan} bulan di luar 0-84; kunjungan dilewati`)
    return null
  }
  let statusBBU = KODE_BB_U[String(r.bbu).toUpperCase()] ?? null
  let statusTBU = KODE_TB_U[String(r.tbu).toUpperCase()] ?? null
  let statusBBTB = KODE_BB_TB[String(r.bbtb).toUpperCase()] ?? null
  let zbbu = angkaZ(r.zbbu)
  let ztbu = angkaZ(r.ztbu)
  let zbbtb = angkaZ(r.zbbtb)
  const adaStatusBerkas = Boolean(statusBBU || statusTBU || statusBBTB || zbbu || ztbu || zbbtb)

  const caraUkur = caraUkurNilai(r.cara)
  // Status dari berkas menang. Yang kosong dilengkapi dari acuan WHO supaya
  // CSV sederhana (tanpa kolom status) tetap punya penilaian.
  if (!statusBBU || !statusTBU || !statusBBTB || zbbu == null || ztbu == null || zbbtb == null) {
    const who = hitungStatusWho({
      jenisKelamin: anak.jenis_kelamin,
      tanggalLahir: anak.tanggal_lahir,
      tanggalKunjungan: r.tanggal,
      beratKg: bb,
      tinggiCm: tinggi,
      caraUkur,
    })
    zbbu ??= who.z_berat_umur
    ztbu ??= who.z_tinggi_umur
    zbbtb ??= who.z_berat_tinggi
    if (!statusBBU) statusBBU = who.status_bb_u
    if (!statusTBU) statusTBU = who.status_tb_u
    if (!statusBBTB) statusBBTB = who.status_bb_tb
  }

  const idKunjungan = uuidDari(`kunjungan:${anak.id}:${r.tanggal}`)
  return {
    kunjungan: {
      id: idKunjungan,
      balita_id: anak.id,
      posyandu_id: anak.posyandu_id,
      tanggal_kunjungan: r.tanggal,
      usia_bulan: usiaBulan,
      status_kehadiran: 'hadir',
      catatan: null,
      kpsp: kodeKpsp(r.kpsp),
      kelas_ibu_balita: yaTidak(r.kelas),
      mbg: yaTidak(r.mbg),
    },
    pengukuran: {
      id: uuidDari(`pengukuran:${idKunjungan}`),
      kunjungan_id: idKunjungan,
      berat_kg: bb,
      tinggi_cm: tinggi,
      lingkar_kepala_cm: null,
      lingkar_lengan_atas_cm: lila,
      cara_ukur_tinggi: caraUkur,
      z_berat_umur: zbbu,
      z_tinggi_umur: ztbu,
      z_berat_tinggi: zbbtb,
      status_gizi: null,
      status_bb_u: statusBBU,
      status_tb_u: statusTBU,
      status_bb_tb: statusBBTB,
      naik_berat_badan: ['T', 'N', 'B'].includes(r.naik) ? r.naik : null,
      sumber_z: adaStatusBerkas ? 'e-PPGBM' : 'WHO 2006',
      sumber_status: adaStatusBerkas ? 'e-PPGBM' : 'WHO 2006',
      persen_median: null,
    },
  }
}

/** Susun anak + kunjungan dari sekumpulan baris. */
function siapkanSemua(rows) {
  const peringatan = []
  const { peta, alias, gantiNik } = kelompokkan(rows)
  const anak = []
  let barisDilewati = 0
  for (const [kunci, daftar] of peta) {
    const b = siapkanBalita(kunci, daftar, peringatan)
    if (!b) {
      barisDilewati += daftar.length
      continue
    }
    b.kunjungan = []
    const tanggalTerlihat = new Set()
    for (const r of daftar) {
      if (tanggalTerlihat.has(r.tanggal)) {
        peringatan.push(`${r.nama} ${r.tanggal}: baris ganda untuk tanggal yang sama; dipakai yang terakhir`)
      }
      tanggalTerlihat.add(r.tanggal)
      const k = siapkanKunjungan(b, r, peringatan)
      if (k) {
        const lama = b.kunjungan.findIndex((x) => x.kunjungan.tanggal_kunjungan === r.tanggal)
        if (lama >= 0) b.kunjungan[lama] = k
        else b.kunjungan.push(k)
      } else {
        barisDilewati += 1
      }
    }
    if (b.kunjungan.length > 0) anak.push(b)
  }
  return { anak, peringatan, alias, gantiNik, barisDilewati }
}

function ringkas(rows) {
  const per = new Map()
  for (const r of rows) {
    const k = r.posyandu || '(tanpa posyandu)'
    per.set(k, (per.get(k) ?? 0) + 1)
  }
  return Object.fromEntries([...per.entries()].sort())
}

/**
 * Indeks balita yang sudah ada untuk mencocokkan unggahan. Pencocokan
 * berurutan: NIK, nama+tanggal lahir persis, lalu nama mirip pada tanggal
 * lahir yang sama (NIK berubah / ejaan berubah antar bulan).
 */
function indeksBalita(daftar) {
  const nik = new Map()
  const namaTgl = new Map()
  const semua = []
  for (const b of daftar) {
    if (b.nik) nik.set(String(b.nik), b.id)
    const nama = normalNama(b.nama_lengkap)
    // pg mengembalikan DATE sebagai Date; parser berkas memakai 'YYYY-MM-DD'.
    const lahir = b.tanggal_lahir instanceof Date
      ? b.tanggal_lahir.toISOString().slice(0, 10)
      : String(b.tanggal_lahir ?? '').slice(0, 10)
    namaTgl.set(`${nama}|${lahir}`, b.id)
    semua.push({ id: b.id, nama, lahir })
  }
  return { nik, namaTgl, semua }
}

function cocokkan(anak, indeks) {
  if (anak.nik && indeks.nik.has(String(anak.nik))) {
    return { id: indeks.nik.get(String(anak.nik)), alasan: 'nik' }
  }
  const kunci = `${normalNama(anak.nama_lengkap)}|${anak.tanggal_lahir}`
  if (indeks.namaTgl.has(kunci)) {
    return { id: indeks.namaTgl.get(kunci), alasan: 'nama' }
  }
  const kandidat = indeks.semua
    .filter((b) => b.lahir === anak.tanggal_lahir)
    .map((b) => ({ ...b, skor: kemiripan(normalNama(anak.nama_lengkap), b.nama) }))
    .sort((a, b) => b.skor - a.skor)
  if (kandidat[0]?.skor >= 0.82 && (!kandidat[1] || kandidat[0].skor > kandidat[1].skor + 0.05)) {
    return { id: kandidat[0].id, alasan: 'mirip' }
  }
  return { id: anak.id, alasan: 'baru' }
}

/** Deteksi pemisah CSV: Excel Indonesia sering memakai titik koma (;). */
function deteksiPemisahCsv(teks) {
  const baris = teks.split(/\r?\n/).filter((b) => b.trim()).slice(0, 5)
  const kandidat = baris.find((b) => /nama/i.test(b)) ?? baris[0] ?? ''
  const koma = (kandidat.match(/,/g) ?? []).length
  const titikKoma = (kandidat.match(/;/g) ?? []).length
  return titikKoma > koma ? ';' : ','
}

/**
 * Tiga baris contoh fiktif (bukan data warga asli) mengikuti persis
 * 28 kolom KETENGER NOV.xlsx:
 *   1. Lengkap 28 kolom (Berdiri, status e-PPGBM terisi)
 *   2. Bayi < 24 bln (Terlentang, status kosong -> dihitung WHO 2006)
 *   3. Format minimal (hanya 6 kolom wajib + Nama Ortu, RT, RW)
 */
const BARIS_CONTOH = [
  [
    1, '3302000105240001', 'CONTOH ANAK PERTAMA', 'L', '2024-05-01', 3.2, 49,
    'CONTOH IBU PERTAMA', 'KETENGER', 'MUJI LESTARI I', 7, 2,
    '2 Tahun - 6 Bulan - 10 Hari', '2026-11-11', 12.8, 89.5, 'Berdiri', 15.2,
    'Normal', -0.45, 'Normal', -0.58, 'Gizi Baik', 0.05, 'T', 'Sesuai', 'Ya', 'Ya',
  ],
  [
    2, '3302001506250002', 'CONTOH BAYI KEDUA', 'P', '2025-06-15', 3.0, 48,
    'CONTOH IBU KEDUA', 'KETENGER', 'MUJI LESTARI II', 3, 1,
    '1 Tahun - 4 Bulan - 27 Hari', '2026-11-11', 9.6, 77.4, 'Terlentang', 14.0,
    '', '', '', '', '', '', '', '-', 'Ya', 'Tidak',
  ],
  [
    3, '', 'CONTOH FORMAT MINIMAL', 'L', '2023-08-20', '', '',
    'CONTOH WALI KETIGA', 'KETENGER', 'MUJI LESTARI III', 4, 2,
    '', '2026-11-11', 14.2, '', '', '',
    '', '', '', '', '', '', '', '', '', '',
  ],
]

/** Bangkitkan berkas Excel (.xlsx) contoh dengan lembar data + Panduan Pengisian. */
function buatContohWorkbook() {
  const cap = new Date().toISOString().replace('T', ' ').slice(0, 19)
  const judulBaris1 = [`Data Tanggal : ${cap}`, ...Array(KOLOM_DIKENAL.length - 1).fill(null)]
  const lembarData = XLSX.utils.aoa_to_sheet([
    judulBaris1,
    KOLOM_DIKENAL,
    ...BARIS_CONTOH,
  ])
  lembarData['!cols'] = [
    { wch: 5 }, { wch: 19 }, { wch: 24 }, { wch: 5 }, { wch: 13 }, { wch: 10 },
    { wch: 10 }, { wch: 22 }, { wch: 12 }, { wch: 18 }, { wch: 5 }, { wch: 5 },
    { wch: 26 }, { wch: 19 }, { wch: 8 }, { wch: 8 }, { wch: 12 }, { wch: 7 },
    { wch: 14 }, { wch: 9 }, { wch: 14 }, { wch: 9 }, { wch: 17 }, { wch: 9 },
    { wch: 17 }, { wch: 13 }, { wch: 16 }, { wch: 8 },
  ]

  const lembarPanduan = XLSX.utils.aoa_to_sheet([
    ['PANDUAN PENGISIAN BERKAS IMPOR e-PPGBM — SMART POSYANDU'],
    ['Catatan: Hapus baris contoh sebelum mengisi data balita asli. Baris 1 lembar "Application List" boleh berisi "Data Tanggal : ..." seperti ekspor e-PPGBM asli, atau langsung baris kepala kolom.'],
    [],
    ['Nama Kolom', 'Sifat', 'Format / Nilai Diterima', 'Contoh', 'Keterangan'],
    ...PANDUAN_KOLOM,
  ])
  lembarPanduan['!cols'] = [
    { wch: 20 }, { wch: 10 }, { wch: 42 }, { wch: 26 }, { wch: 58 },
  ]

  const buku = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(buku, lembarData, 'Application List')
  XLSX.utils.book_append_sheet(buku, lembarPanduan, 'Panduan Pengisian')
  return XLSX.write(buku, { type: 'buffer', bookType: 'xlsx' })
}

/** Bangkitkan berkas CSV contoh (28 kolom sesuai KETENGER NOV.xlsx). */
function buatContohCsv() {
  const selCsv = (v) => {
    if (v === null || v === undefined) return ''
    const teks = String(v)
    return /[",\n\r]/.test(teks) ? `"${teks.replaceAll('"', '""')}"` : teks
  }
  const garis = [
    KOLOM_DIKENAL.map(selCsv).join(','),
    ...BARIS_CONTOH.map((baris) => baris.map(selCsv).join(',')),
  ]
  return `\uFEFF${garis.join('\n')}\n`
}

module.exports = {
  PENANDA_CLI, KOLOM_WAJIB, KOLOM_DIKENAL, PANDUAN_KOLOM, BARIS_CONTOH,
  uuidDari, tanggalNilai, jenisKelamin, caraUkurNilai, normalKepala,
  bacaBerkas, normalNama, kemiripan, kelompokkan, siapkanBalita, siapkanKunjungan,
  siapkanSemua, ringkas, indeksBalita, cocokkan, angkaZ,
  buatContohWorkbook, buatContohCsv,
}
