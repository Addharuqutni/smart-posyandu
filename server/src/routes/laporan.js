// Rekap bulanan, ekspor Excel (.xlsx) & CSV, dan penanda kualitas data (F-18, F-19, F-20).

const express = require('express')
const { satu, banyak, kueri } = require('../db/pool')
const { butuhPeran } = require('../middleware/auth')
const { dekripsi } = require('../domain/rahasia')
const {
  KEPALA_EKSPOR,
  nilaiBarisEkspor,
  buatWorkbookRekapBulanan,
  buatWorkbookRekapTahunan,
} = require('../domain/ekspor-excel')

const router = express.Router()
const Admin = butuhPeran('admin_desa')
const NakesAtauAdmin = butuhPeran('nakes', 'admin_desa')

function rentangBulan(bulan) {
  const [tahun, nomor] = bulan.split('-').map(Number)
  const awal = new Date(Date.UTC(tahun, nomor - 1, 1))
  const akhir = new Date(Date.UTC(nomor === 12 ? tahun + 1 : tahun, nomor % 12, 1))
  return [awal, akhir]
}

function rentangTahun(tahun) {
  const t = Number(tahun)
  return [new Date(Date.UTC(t, 0, 1)), new Date(Date.UTC(t + 1, 0, 1))]
}

function sel(nilai) {
  if (nilai === null || nilai === undefined) return ''
  const teks = String(nilai)
  return /[",\n\r]/.test(teks) ? `"${teks.replaceAll('"', '""')}"` : teks
}

/** Satu baris ekspor CSV (28 kolom e-PPGBM). */
function barisEkspor(b, nomor, denganNik) {
  return nilaiBarisEkspor(b, nomor, denganNik).map(sel).join(',')
}

/** Hitung agregasi rekap bulanan (dipakai bersama GET /rekap dan sheet Ringkasan Excel). */
async function ambilRingkasanBulan(bulan, pengguna) {
  const [awal, akhir] = rentangBulan(bulan)
  const nilai = [awal, akhir]
  // Balita yang sudah dihapus tidak boleh ikut terhitung: kunjungannya
  // dihapus lunak juga, tapi baris lama dari jalur sinkron bisa tertinggal.
  let syarat = `k.tanggal_kunjungan >= $1 AND k.tanggal_kunjungan < $2
    AND k.dihapus_pada IS NULL
    AND EXISTS (SELECT 1 FROM balita b WHERE b.id = k.balita_id AND b.dihapus_pada IS NULL)`
  if (pengguna.peran === 'kader') {
    nilai.push(pengguna.posyandu_id)
    syarat += ` AND k.posyandu_id = $${nilai.length}`
  }

  const syaratBalita = pengguna.peran === 'kader'
    ? 'b.dihapus_pada IS NULL AND b.aktif = TRUE AND b.posyandu_id = $1'
    : 'b.dihapus_pada IS NULL AND b.aktif = TRUE'
  const nilaiBalita = pengguna.peran === 'kader' ? [pengguna.posyandu_id] : []

  // Jalankan seluruh agregasi independen secara paralel (1 putaran pool, bukan 8 berurutan).
  const [jumlah, ukur, bbu, tbu, bbtb, balita, rata, terdaftar, tidakBerkunjung, posyanduRow] = await Promise.all([
    satu(`SELECT COUNT(*)::int AS n FROM kunjungan k WHERE ${syarat}`, nilai),
    banyak(
      `SELECT COALESCE(p.status_gizi, 'belum_dinilai') AS status, COUNT(*)::int AS n,
              COUNT(*) FILTER (WHERE p.status_gizi IS NULL
                AND p.sumber_status = 'acuan_tidak_tersedia')::int AS tanpa_acuan
       FROM pengukuran p JOIN kunjungan k ON k.id = p.kunjungan_id
       WHERE ${syarat} AND p.dihapus_pada IS NULL
         AND (p.status_gizi IS NOT NULL
              OR (p.status_bb_u IS NULL AND p.status_tb_u IS NULL AND p.status_bb_tb IS NULL))
       GROUP BY 1`,
      nilai,
    ),
    banyak(
      `SELECT COALESCE(p.status_bb_u, 'belum_dinilai') AS kode, COUNT(*)::int AS n
       FROM pengukuran p JOIN kunjungan k ON k.id = p.kunjungan_id
       WHERE ${syarat} AND p.dihapus_pada IS NULL GROUP BY 1`,
      nilai,
    ),
    banyak(
      `SELECT COALESCE(p.status_tb_u, 'belum_dinilai') AS kode, COUNT(*)::int AS n
       FROM pengukuran p JOIN kunjungan k ON k.id = p.kunjungan_id
       WHERE ${syarat} AND p.dihapus_pada IS NULL GROUP BY 1`,
      nilai,
    ),
    banyak(
      `SELECT COALESCE(p.status_bb_tb, 'belum_dinilai') AS kode, COUNT(*)::int AS n
       FROM pengukuran p JOIN kunjungan k ON k.id = p.kunjungan_id
       WHERE ${syarat} AND p.dihapus_pada IS NULL GROUP BY 1`,
      nilai,
    ),
    satu(
      `SELECT COUNT(DISTINCT k.balita_id)::int AS n FROM kunjungan k WHERE ${syarat}`,
      nilai,
    ),
    satu(
      `SELECT AVG(p.persen_median)::float AS rata
       FROM pengukuran p JOIN kunjungan k ON k.id = p.kunjungan_id
       WHERE ${syarat} AND p.dihapus_pada IS NULL AND p.persen_median IS NOT NULL`,
      nilai,
    ),
    satu(
      `SELECT COUNT(*)::int AS n FROM balita b WHERE ${syaratBalita}`,
      nilaiBalita,
    ),
    satu(
      `SELECT COUNT(*)::int AS n FROM balita b
       WHERE ${syaratBalita}
         AND NOT EXISTS (SELECT 1 FROM kunjungan k
                         WHERE k.balita_id = b.id AND k.dihapus_pada IS NULL
                           AND k.tanggal_kunjungan >= $${nilaiBalita.length + 1}
                           AND k.tanggal_kunjungan < $${nilaiBalita.length + 2})`,
      [...nilaiBalita, nilai[0], nilai[1]],
    ),
    pengguna.posyandu_id
      ? satu(`SELECT id, nama FROM posyandu WHERE id = $1`, [pengguna.posyandu_id])
      : Promise.resolve(null),
  ])

  const sebaran = { gizi_baik: 0, gizi_kurang: 0, gizi_buruk: 0, gizi_buruk_berat: 0, belum_dinilai: 0 }
  let jumlahAcuanTidakTersedia = 0
  for (const u of ukur) {
    if (sebaran[u.status] !== undefined) sebaran[u.status] = u.n
    else sebaran.belum_dinilai += u.n
    jumlahAcuanTidakTersedia += u.tanpa_acuan
  }

  const kosongkan = (kunci) => Object.fromEntries(kunci.map((k) => [k, 0]))
  const sebaranBBU = kosongkan(['normal', 'kurang', 'sangat_kurang', 'risiko_lebih', 'belum_dinilai'])
  const sebaranTBU = kosongkan(['normal', 'pendek', 'sangat_pendek', 'belum_dinilai'])
  const sebaranBBTB = kosongkan([
    'gizi_baik', 'gizi_kurang', 'gizi_buruk', 'gizi_lebih',
    'risiko_gizi_lebih', 'obesitas', 'outlier', 'belum_dinilai',
  ])
  for (const [tabel, daftar] of [[sebaranBBU, bbu], [sebaranTBU, tbu], [sebaranBBTB, bbtb]]) {
    for (const b of daftar) {
      if (tabel[b.kode] !== undefined) tabel[b.kode] = b.n
      else tabel.belum_dinilai += b.n
    }
  }

  const posyandu = posyanduRow ?? { id: null, nama: null }

  return {
    bulan,
    posyandu,
    jumlah_kunjungan: jumlah?.n ?? 0,
    // Balita yang punya kunjungan bulan ini.
    jumlah_balita_tercatat: balita?.n ?? 0,
    // Semua balita aktif terdaftar, dan yang tidak datang bulan ini.
    balita_terdaftar: terdaftar?.n ?? 0,
    balita_tidak_berkunjung: tidakBerkunjung?.n ?? 0,
    sebaran_status_gizi: sebaran,
    sebaran_bb_u: sebaranBBU,
    sebaran_tb_u: sebaranTBU,
    sebaran_bb_tb: sebaranBBTB,
    // Subset of `belum_dinilai`, not a nutrition status. See VALIDASI-KLINIS.md.
    jumlah_acuan_tidak_tersedia: jumlahAcuanTidakTersedia,
    rata_persen_median: rata?.rata != null ? Number(rata.rata.toFixed(2)) : null,
  }
}

/** Ambil seluruh baris pengukuran dalam satu bulan/rentang tanggal untuk ekspor. */
function ambilBarisEkspor(awal, akhir) {
  return banyak(
    `SELECT b.id AS balita_id, k.tanggal_kunjungan, k.kpsp, k.kelas_ibu_balita, k.mbg,
            b.nama_lengkap, b.nik, b.jenis_kelamin, b.tanggal_lahir,
            b.berat_lahir_kg, b.panjang_lahir_cm,
            ps.nama AS posyandu, ps.desa,
            p.berat_kg, p.tinggi_cm, p.lingkar_kepala_cm, p.lingkar_lengan_atas_cm,
            p.cara_ukur_tinggi, p.z_berat_umur, p.z_tinggi_umur, p.z_berat_tinggi,
            p.status_bb_u, p.status_tb_u, p.status_bb_tb, p.naik_berat_badan,
            w.nama_lengkap AS nama_ortu, w.rt_rw
     FROM kunjungan k
     JOIN balita b ON b.id = k.balita_id
     JOIN posyandu ps ON ps.id = k.posyandu_id
     JOIN pengukuran p ON p.kunjungan_id = k.id
     LEFT JOIN LATERAL (
       SELECT ot.nama_lengkap, ot.rt_rw
       FROM balita_orang_tua bot
       JOIN orang_tua ot ON ot.id = bot.orang_tua_id AND ot.dihapus_pada IS NULL
       WHERE bot.balita_id = b.id AND bot.dihapus_pada IS NULL
       ORDER BY bot.kontak_utama DESC, ot.dibuat_pada
       LIMIT 1
     ) w ON TRUE
     WHERE k.tanggal_kunjungan >= $1 AND k.tanggal_kunjungan < $2
       AND k.dihapus_pada IS NULL AND p.dihapus_pada IS NULL
       AND b.dihapus_pada IS NULL
     ORDER BY ps.nama, b.nama_lengkap, k.tanggal_kunjungan`,
    [awal, akhir],
  )
}

/** Hitung ringkasan tahunan (total, per bulan Jan–Des, dan sebaran BB/U, TB/U, BB/TB). */
async function ambilRingkasanTahun(tahun) {
  const [awal, akhir] = rentangTahun(tahun)
  const nilai = [awal, akhir]
  const syarat = `k.tanggal_kunjungan >= $1 AND k.tanggal_kunjungan < $2
    AND k.dihapus_pada IS NULL
    AND EXISTS (SELECT 1 FROM balita b WHERE b.id = k.balita_id AND b.dihapus_pada IS NULL)`

  const [jumlah, balita, terdaftar, bbu, tbu, bbtb, perBulan] = await Promise.all([
    satu(`SELECT COUNT(*)::int AS n FROM kunjungan k WHERE ${syarat}`, nilai),
    satu(`SELECT COUNT(DISTINCT k.balita_id)::int AS n FROM kunjungan k WHERE ${syarat}`, nilai),
    satu(`SELECT COUNT(*)::int AS n FROM balita b WHERE b.dihapus_pada IS NULL AND b.aktif = TRUE`),
    banyak(
      `SELECT COALESCE(p.status_bb_u, 'belum_dinilai') AS kode, COUNT(*)::int AS n
       FROM pengukuran p JOIN kunjungan k ON k.id = p.kunjungan_id
       WHERE ${syarat} AND p.dihapus_pada IS NULL GROUP BY 1`,
      nilai,
    ),
    banyak(
      `SELECT COALESCE(p.status_tb_u, 'belum_dinilai') AS kode, COUNT(*)::int AS n
       FROM pengukuran p JOIN kunjungan k ON k.id = p.kunjungan_id
       WHERE ${syarat} AND p.dihapus_pada IS NULL GROUP BY 1`,
      nilai,
    ),
    banyak(
      `SELECT COALESCE(p.status_bb_tb, 'belum_dinilai') AS kode, COUNT(*)::int AS n
       FROM pengukuran p JOIN kunjungan k ON k.id = p.kunjungan_id
       WHERE ${syarat} AND p.dihapus_pada IS NULL GROUP BY 1`,
      nilai,
    ),
    banyak(
      `SELECT EXTRACT(MONTH FROM k.tanggal_kunjungan)::int AS bulan,
              COUNT(DISTINCT k.id)::int AS jumlah_kunjungan,
              COUNT(DISTINCT k.balita_id)::int AS jumlah_balita,
              COUNT(p.id)::int AS jumlah_pengukuran,
              COUNT(*) FILTER (WHERE p.status_bb_u = 'normal')::int AS bb_u_normal,
              COUNT(*) FILTER (WHERE p.status_bb_u IN ('kurang', 'sangat_kurang'))::int AS bb_u_kurang
       FROM kunjungan k
       LEFT JOIN pengukuran p ON p.kunjungan_id = k.id AND p.dihapus_pada IS NULL
       WHERE ${syarat}
       GROUP BY 1
       ORDER BY 1`,
      nilai,
    ),
  ])

  const kosongkan = (kunci) => Object.fromEntries(kunci.map((k) => [k, 0]))
  const sebaranBBU = kosongkan(['normal', 'kurang', 'sangat_kurang', 'risiko_lebih', 'belum_dinilai'])
  const sebaranTBU = kosongkan(['normal', 'pendek', 'sangat_pendek', 'belum_dinilai'])
  const sebaranBBTB = kosongkan([
    'gizi_baik', 'gizi_kurang', 'gizi_buruk', 'gizi_lebih',
    'risiko_gizi_lebih', 'obesitas', 'outlier', 'belum_dinilai',
  ])
  for (const [tabel, daftar] of [[sebaranBBU, bbu], [sebaranTBU, tbu], [sebaranBBTB, bbtb]]) {
    for (const b of daftar) {
      if (tabel[b.kode] !== undefined) tabel[b.kode] = b.n
      else tabel.belum_dinilai += b.n
    }
  }

  return {
    tahun: String(tahun),
    posyandu: { id: null, nama: null },
    jumlah_kunjungan: jumlah?.n ?? 0,
    jumlah_balita_tercatat: balita?.n ?? 0,
    balita_terdaftar: terdaftar?.n ?? 0,
    per_bulan: perBulan,
    sebaran_bb_u: sebaranBBU,
    sebaran_tb_u: sebaranTBU,
    sebaran_bb_tb: sebaranBBTB,
  }
}

async function catatAuditEkspor(minta, rincian) {
  await kueri(
    `INSERT INTO log_audit
       (id, pengguna_id, id_perangkat, nama_tabel, id_baris, aksi,
        nilai_lama, nilai_baru, alamat_ip, terjadi_pada, diterima_pada)
     VALUES (gen_random_uuid(), $1, 'server', 'ekspor', gen_random_uuid(), 'buat',
             NULL, $2, $3, now(), now())`,
    [
      minta.pengguna.id,
      JSON.stringify(rincian),
      minta.ip ?? null,
    ],
  )
}

router.get('/rekap', NakesAtauAdmin, async (minta, balas) => {
  const bulan = minta.query.bulan
  if (!/^\d{4}-\d{2}$/.test(bulan || '')) {
    return balas.status(422).json({ detail: 'format_bulan_salah' })
  }
  const ringkasan = await ambilRingkasanBulan(bulan, minta.pengguna)
  balas.json(ringkasan)
})

router.get('/rekap/ekspor-tahunan.xlsx', Admin, async (minta, balas) => {
  const tahun = String(minta.query.tahun || '')
  if (!/^\d{4}$/.test(tahun)) {
    return balas.status(422).json({ detail: 'format_tahun_salah' })
  }
  const denganNik = minta.query.nik !== '0'
  const [awal, akhir] = rentangTahun(tahun)
  const [baris, ringkasan] = await Promise.all([
    ambilBarisEkspor(awal, akhir),
    ambilRingkasanTahun(tahun),
  ])

  const cap = new Date()
  await catatAuditEkspor(minta, {
    tahun,
    baris: baris.length,
    termasuk_nik: denganNik,
    format: 'xlsx_tahunan',
  })

  const dataTerdekripsi = baris.map((b) => ({
    ...b,
    nik: denganNik ? dekripsi(b.nik) : null,
  }))
  const buf = await buatWorkbookRekapTahunan({
    tahun,
    pengekspor: minta.pengguna.nama_lengkap,
    waktuEkspor: cap,
    baris: dataTerdekripsi,
    ringkasan,
    denganNik,
  })
  const namaBerkas = `rekap-tahunan-posyandu-${tahun}.xlsx`
  balas.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  balas.setHeader('Content-Disposition', `attachment; filename="${namaBerkas}"`)
  balas.send(buf)
})

router.get('/ekspor.xlsx', Admin, async (minta, balas) => {
  const bulan = minta.query.bulan
  if (!/^\d{4}-\d{2}$/.test(bulan || '')) {
    return balas.status(422).json({ detail: 'format_bulan_salah' })
  }
  // Admin desa membawa NIK secara bawaan pada ekspor Excel (dapat dimatikan dengan ?nik=0).
  const denganNik = minta.query.nik !== '0'
  const [awal, akhir] = rentangBulan(bulan)
  const [baris, ringkasan] = await Promise.all([
    ambilBarisEkspor(awal, akhir),
    ambilRingkasanBulan(bulan, minta.pengguna),
  ])

  const cap = new Date()
  await catatAuditEkspor(minta, { bulan, baris: baris.length, termasuk_nik: denganNik, format: 'xlsx' })

  const dataTerdekripsi = baris.map((b) => ({
    ...b,
    nik: denganNik ? dekripsi(b.nik) : null,
  }))
  const buf = await buatWorkbookRekapBulanan({
    bulan,
    pengekspor: minta.pengguna.nama_lengkap,
    waktuEkspor: cap,
    baris: dataTerdekripsi,
    ringkasan,
    denganNik,
  })
  const namaBerkas = `rekap-posyandu-${bulan}.xlsx`
  balas.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  balas.setHeader('Content-Disposition', `attachment; filename="${namaBerkas}"`)
  balas.send(buf)
})

router.get('/ekspor.csv', Admin, async (minta, balas) => {
  const bulan = minta.query.bulan
  if (!/^\d{4}-\d{2}$/.test(bulan || '')) {
    return balas.status(422).json({ detail: 'format_bulan_salah' })
  }
  const denganNik = minta.query.nik === '1'
  const [awal, akhir] = rentangBulan(bulan)
  const baris = await ambilBarisEkspor(awal, akhir)

  // Ekspor selalu tercatat (AGENTS Bagian 6). Permintaan NIK ikut dicatat
  // supaya data pribadi yang keluar bisa ditelusuri.
  const cap = new Date()
  await catatAuditEkspor(minta, { bulan, baris: baris.length, termasuk_nik: denganNik, format: 'csv' })

  const isi = baris.map((b, i) => {
    const salinan = { ...b }
    if (denganNik) salinan.nik = dekripsi(b.nik)
    return barisEkspor(salinan, i + 1, denganNik)
  })
  const namaBerkas = `posyandu-${bulan}-${cap.toISOString().slice(0, 10)}.csv`
  balas.setHeader('Content-Type', 'text/csv; charset=utf-8')
  balas.setHeader('Content-Disposition', `attachment; filename="${namaBerkas}"`)
  balas.send(
    `\uFEFF# diekspor oleh ${minta.pengguna.nama_lengkap} pada ${cap.toISOString()}` +
      `${denganNik ? ' (termasuk NIK)' : ''}\n` +
      KEPALA_EKSPOR.join(',') + '\n' + isi.join('\n'),
  )
})

router.get('/kualitas', Admin, async (minta, balas) => {
  // Hanya kunjungan yang punya pengukuran yang bisa divalidasi petugas.
  // Kunjungan "tidak hadir" tidak punya angka untuk diperiksa, jadi jangan
  // dihitung sebagai antrean validasi — dulu ini membuat "Belum divalidasi"
  // selalu besar walau antrean sebenarnya kosong (8.532 dari 8.532).
  const [belum, tanpaUkur, perangkat, tinjau] = await Promise.all([
    satu(
      `SELECT COUNT(*)::int AS n FROM kunjungan k
       WHERE k.dihapus_pada IS NULL AND k.divalidasi_oleh IS NULL
         AND EXISTS (SELECT 1 FROM pengukuran p
                     WHERE p.kunjungan_id = k.id AND p.dihapus_pada IS NULL)`,
    ),
    satu(
      `SELECT COUNT(*)::int AS n FROM kunjungan k
       WHERE k.dihapus_pada IS NULL AND k.divalidasi_oleh IS NULL
         AND NOT EXISTS (SELECT 1 FROM pengukuran p
                         WHERE p.kunjungan_id = k.id AND p.dihapus_pada IS NULL)`,
    ),
    banyak(
      `SELECT id_perangkat, MAX(diperbarui_pada) AS sinkron_terakhir
       FROM (
         SELECT id_perangkat, diperbarui_pada FROM kunjungan
         UNION ALL SELECT id_perangkat, diperbarui_pada FROM pengukuran
         UNION ALL SELECT id_perangkat, diperbarui_pada FROM balita
         UNION ALL SELECT id_perangkat, diperbarui_pada FROM tindak_lanjut
       ) g
       WHERE id_perangkat IS NOT NULL AND id_perangkat <> 'server'
       GROUP BY id_perangkat
       ORDER BY sinkron_terakhir`,
    ),
    banyak(
      `SELECT id_baris, nama_tabel, diterima_pada, terjadi_pada
       FROM log_audit
       WHERE nilai_baru->>'ditolak' = 'waktu_lewat_masa_depan'
       ORDER BY diterima_pada DESC LIMIT 50`,
    ),
  ])

  balas.json({
    sinkron_terakhir: perangkat.length ? perangkat[perangkat.length - 1].sinkron_terakhir : null,
    perangkat,
    belum_divalidasi: belum?.n ?? 0,
    // Kunjungan tidak hadir: tidak punya pengukuran, jadi bukan antrean validasi.
    kunjungan_tanpa_ukur: tanpaUkur?.n ?? 0,
    belum_terkirim_perkiraan: 0,
    perlu_tinjauan: tinjau.map((b) => ({
      id_baris: b.id_baris,
      nama_tabel: b.nama_tabel,
      alasan: 'waktu_lewat_masa_depan',
      diterima_pada: b.diterima_pada,
    })),
  })
})

module.exports = router
