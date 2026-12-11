// Balita, kunjungan, validasi, tindak lanjut, dan CRUD balita admin.

const express = require('express')
const { satu, banyak, kueri, transaksi } = require('../db/pool')
const { butuhLogin, butuhPeran, butuhPosyandu } = require('../middleware/auth')
const { siapkan } = require('../domain/tabel')
const { ubah, hapus, sisip, tulisTerotorisasi } = require('../domain/repositori')
const { enkripsi, dekripsi } = require('../domain/rahasia')
const { hitung, acuanTersedia, ACUAN_MAKS_BULAN } = require('../domain/status_gizi')
const { hitungStatusWho, naikBeratBadan } = require('../domain/status_who')
const { lahirDiterima, hariIniWib } = require('../domain/usia')
const { hapusBalita } = require('../domain/balita')
const { validasiUbahKunjungan } = require('../domain/kunjungan-admin')

const router = express.Router()

router.use(butuhPosyandu)

const Admin = butuhPeran('admin_desa')

/**
 * Bentuk balita untuk klien. `nik` hanya dilepas ke admin desa (form sunting);
 * kader tetap menerima `nik: null` + `nik_ada`. Tanggal DATE tetap
 * 'YYYY-MM-DD' agar tidak bergeser.
 */
function rapikanBaris(baris) {
  const isi = { ...baris }
  if ('nik' in isi) isi.nik = null
  for (const [k, v] of Object.entries(isi)) {
    if (v instanceof Date) {
      isi[k] = k.startsWith('tanggal') ? v.toISOString().slice(0, 10) : v.toISOString()
    }
  }
  return isi
}

/** NIK asli hanya ikut untuk admin desa; kader cukup tahu keberadaannya. */
function tandaiNik(baris, denganNik = false) {
  const nik = dekripsi(baris.nik)
  const teks = String(nik ?? '')
  const lengkap = /^\d{16}$/.test(teks)
  const ada = lengkap || /^\d{10}$/.test(teks)
  return {
    ...rapikanBaris(baris),
    ...(denganNik && ada ? { nik: teks } : {}),
    nik_ada: ada,
    nik_lengkap: lengkap,
  }
}
const Nakes = butuhPeran('nakes')

// Kader tidak lagi dibatasi ke satu Posyandu: semua kader dapat mengakses seluruh Posyandu desa.
function posyanduKader(_pengguna) {
  return null
}

/** Wali balita, kontak utama lebih dulu. */
async function waliUntuk(idBalita) {
  return banyak(
    `SELECT ot.id, ot.nama_lengkap, ot.nomor_kontak, ot.alamat, ot.rt_rw,
            bot.hubungan, bot.kontak_utama
     FROM balita_orang_tua bot
     JOIN orang_tua ot ON ot.id = bot.orang_tua_id
     WHERE bot.balita_id = $1 AND bot.dihapus_pada IS NULL
     ORDER BY bot.kontak_utama DESC`,
    [idBalita],
  )
}

/**
 * Wali untuk BANYAK balita sekaligus, dikelompokkan per balita.
 *
 * Dulu daftar balita memanggil `waliUntuk` sekali per baris: 50 balita berarti
 * 51 kueri dan terukur 138 ms per halaman, sedangkan satu kueri gabungan
 * 16,6 ms. Kolom `balita_id` dipakai untuk mengelompokkan lalu dibuang lagi
 * supaya bentuk balasan tidak berubah.
 */
async function waliBanyak(ids) {
  if (!ids.length) return new Map()
  const baris = await banyak(
    `SELECT bot.balita_id, ot.id, ot.nama_lengkap, ot.nomor_kontak, ot.alamat, ot.rt_rw,
            bot.hubungan, bot.kontak_utama
     FROM balita_orang_tua bot
     JOIN orang_tua ot ON ot.id = bot.orang_tua_id
     WHERE bot.balita_id = ANY($1::uuid[]) AND bot.dihapus_pada IS NULL
     ORDER BY bot.kontak_utama DESC`,
    [ids],
  )
  const peta = new Map()
  for (const w of baris) {
    const { balita_id: idBalita, ...sisa } = w
    if (!peta.has(idBalita)) peta.set(idBalita, [])
    peta.get(idBalita).push(sisa)
  }
  return peta
}

router.get('/balita', butuhLogin, async (minta, balas) => {
  const { q, aktif = 'true', posyandu_id: posyanduId } = minta.query || {}
  const batas = Math.min(Math.max(Number(minta.query?.batas) || 200, 1), 500)
  const offset = Math.max(0, Math.floor(Number(minta.query?.offset) || 0))
  const qBersih = String(q ?? '').trim().replace(/\s+/g, ' ').slice(0, 80)
  const nilai = []
  let syarat = 'dihapus_pada IS NULL'
  if (aktif === 'true') syarat += ' AND aktif = TRUE'
  const pos = posyanduKader(minta.pengguna)
  if (pos) {
    nilai.push(pos)
    syarat += ` AND posyandu_id = $${nilai.length}`
  }
  if (qBersih) {
    nilai.push(`%${qBersih}%`)
    syarat += ` AND nama_lengkap ILIKE $${nilai.length}`
  }
  const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const posFilter = String(posyanduId ?? '').trim()
  if (posFilter) {
    if (!POLA_UUID.test(posFilter)) {
      return balas.status(422).json({ detail: 'posyandu_tidak_sah' })
    }
    nilai.push(posFilter)
    syarat += ` AND posyandu_id = $${nilai.length}`
  }

  // Jumlah keseluruhan + halaman berjalan paralel (1 putaran pool, bukan 2).
  const [jumlah, baris] = await Promise.all([
    satu(`SELECT COUNT(*)::int AS n FROM balita WHERE ${syarat}`, nilai),
    banyak(
      `SELECT * FROM balita WHERE ${syarat}
       ORDER BY UPPER(nama_lengkap), id LIMIT $${nilai.length + 1} OFFSET $${nilai.length + 2}`,
      [...nilai, batas, offset],
    ),
  ])
  const petaWali = await waliBanyak(baris.map((b) => b.id))
  const denganNik = minta.pengguna.peran === 'admin_desa'
  const keluaran = baris.map((b) => ({ ...tandaiNik(b, denganNik), wali: petaWali.get(b.id) ?? [] }))
  const total = jumlah?.n ?? keluaran.length
  balas.json({
    balita: keluaran,
    total,
    // `berikutnya` = offset halaman berikut, null bila sudah habis.
    berikutnya: offset + keluaran.length < total ? offset + keluaran.length : null,
    waktu_server: new Date().toISOString(),
  })
})

router.get('/posyandu', butuhLogin, async (minta, balas) => {
  const baris = await banyak(
    `SELECT * FROM posyandu WHERE dihapus_pada IS NULL AND aktif = TRUE ORDER BY nama`,
  )
  const pos = posyanduKader(minta.pengguna)
  balas.json({ posyandu: pos ? baris.filter((p) => p.id === pos) : baris })
})

router.get('/balita/:id', butuhLogin, async (minta, balas) => {
  if (!POLA_UUID.test(minta.params.id)) {
    return balas.status(422).json({ detail: 'id_tidak_sah' })
  }
  const baris = await satu(
    `SELECT * FROM balita WHERE id = $1 AND dihapus_pada IS NULL`,
    [minta.params.id],
  )
  const pos = posyanduKader(minta.pengguna)
  if (!baris || (pos && baris.posyandu_id !== pos)) {
    return balas.status(404).json({ detail: 'balita_tidak_ditemukan' })
  }
  balas.json({
    ...tandaiNik(baris, minta.pengguna.peran === 'admin_desa'),
    wali: await waliUntuk(baris.id),
  })
})

// --- CRUD balita, khusus admin desa ---------------------------------------

// Validasi ketat: tipe dan panjang, bukan sekadar "ada isinya".
const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const POLA_NIK = /^\d{16}$/
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/

function teksNama(nilai) {
  if (typeof nilai !== 'string') return null
  const bersih = nilai.trim().replace(/\s+/g, ' ').toUpperCase()
  return bersih.length >= 1 && bersih.length <= 120 ? bersih : null
}

function teksPendek(nilai, maks = 255) {
  if (nilai == null) return null
  if (typeof nilai !== 'string' || nilai.trim().length > maks) return 'SALAH'
  return nilai.trim() || null
}

function waliSah(w) {
  if (!w || typeof w !== 'object') return null
  const nama = teksNama(w.nama_lengkap)
  const hubungan = ['ibu_kandung', 'ayah_kandung', 'wali'].includes(w.hubungan) ? w.hubungan : null
  const nomorKontak = teksPendek(w.nomor_kontak, 40)
  const alamat = teksPendek(w.alamat, 255)
  const rtRw = teksPendek(w.rt_rw, 20)
  if (!nama || !hubungan || nomorKontak === 'SALAH' || alamat === 'SALAH' || rtRw === 'SALAH') {
    return null
  }
  return { nama_lengkap: nama, hubungan, nomor_kontak: nomorKontak, alamat, rt_rw: rtRw }
}

/** Wali utama: perbarui bila ada, buat bila balita lama belum punya relasi. */
async function tulisWali(klien, idBalita, wali, metadata) {
  const lama = (await klien.query(
    `SELECT bot.id AS relasi_id, ot.id AS orang_tua_id
     FROM balita_orang_tua bot JOIN orang_tua ot ON ot.id = bot.orang_tua_id
     WHERE bot.balita_id = $1 AND bot.dihapus_pada IS NULL AND ot.dihapus_pada IS NULL
     ORDER BY bot.kontak_utama DESC LIMIT 1`,
    [idBalita],
  )).rows[0]
  const meta = { ...metadata, klien }
  const sekarang = new Date().toISOString()
  if (lama) {
    await ubah('orang_tua', lama.orang_tua_id, {
      nama_lengkap: wali.nama_lengkap,
      nomor_kontak: wali.nomor_kontak,
      alamat: wali.alamat,
      rt_rw: wali.rt_rw,
      terjadi_pada: sekarang,
    }, { ...meta, terjadiPada: sekarang })
    await ubah('balita_orang_tua', lama.relasi_id, {
      hubungan: wali.hubungan,
      kontak_utama: true,
      terjadi_pada: sekarang,
    }, { ...meta, terjadiPada: sekarang })
    return
  }
  const idWali = require('crypto').randomUUID()
  await sisip('orang_tua', {
    id: idWali,
    nama_lengkap: wali.nama_lengkap,
    nomor_kontak: wali.nomor_kontak,
    alamat: wali.alamat,
    rt_rw: wali.rt_rw,
    terjadi_pada: sekarang,
  }, meta)
  await sisip('balita_orang_tua', {
    id: require('crypto').randomUUID(),
    balita_id: idBalita,
    orang_tua_id: idWali,
    hubungan: wali.hubungan,
    kontak_utama: true,
    terjadi_pada: sekarang,
  }, meta)
}

/** Tiga baris identitas + auditnya harus ada semua atau tidak ada sama sekali. */
// ponytail: satu wali utama per balita; tambahkan antarmuka banyak wali bila dibutuhkan.
async function sisipBersamaWali(nilaiBalita, wali, metadata) {
  const sekarang = new Date().toISOString()
  const idWali = require('crypto').randomUUID()
  const idBalita = require('crypto').randomUUID()
  const nik = enkripsi(nilaiBalita.nik)
  return transaksi(async (klien) => {
    const meta = { ...metadata, klien }
    const baris = await sisip('balita', {
      ...nilaiBalita, id: idBalita, nik, terjadi_pada: sekarang,
      nama_ibu_kandung: wali.hubungan === 'ibu_kandung' ? wali.nama_lengkap : null,
      aktif: nilaiBalita.aktif ?? true,
    }, meta)
    await sisip('orang_tua', {
      id: idWali,
      nama_lengkap: wali.nama_lengkap,
      nomor_kontak: wali.nomor_kontak,
      alamat: wali.alamat,
      rt_rw: wali.rt_rw,
      terjadi_pada: sekarang,
    }, meta)
    await sisip('balita_orang_tua', {
      id: require('crypto').randomUUID(),
      balita_id: idBalita,
      orang_tua_id: idWali,
      hubungan: wali.hubungan,
      kontak_utama: true,
      terjadi_pada: sekarang,
    }, meta)
    return { ...baris, nik: null }
  })
}

router.post('/balita', Admin, async (minta, balas) => {
  const b = minta.body || {}
  const { nilai, salah } = nilaiBalitaSah({ ...b, aktif: b.aktif ?? true })
  const wali = waliSah(b.wali)
  if (salah || !nilai.posyandu_id || !nilai.nama_lengkap || !nilai.tanggal_lahir ||
      !nilai.jenis_kelamin || !POLA_NIK.test(String(nilai.nik ?? '')) || !wali) {
    return balas.status(422).json({ detail: 'nik_wajib_16_digit' })
  }

  // Pastikan Posyandu benar-benar ada: mencegah baris yatim.
  const pos = await satu(`SELECT id FROM posyandu WHERE id = $1 AND dihapus_pada IS NULL`, [nilai.posyandu_id])
  if (!pos) return balas.status(422).json({ detail: 'posyandu_tidak_ditemukan' })

  const baris = await sisipBersamaWali(nilai, wali, {
    penggunaId: minta.pengguna.id, idPerangkat: 'server', ip: minta.ip,
  })
  balas.status(201).json(baris)
})

/**
 * Validasi per bidang untuk PATCH balita.
 *
 * Versi lama meneruskan badan permintaan apa adanya: `nik: "123"` tersimpan,
 * `jenis_kelamin: "robot"` dan angka bukan-angka memicu 500 karena melanggar
 * CHECK/NUMERIC di PostgreSQL. POST sudah ketat; PATCH harus sama ketat.
 * @returns {{nilai:object}|{salah:string}}
 */
function nilaiBalitaSah(b, nikTersimpan = null) {
  const nilai = {}
  if (b.posyandu_id !== undefined) {
    if (typeof b.posyandu_id !== 'string' || !POLA_UUID.test(b.posyandu_id)) return { salah: 'muatan_tidak_sah' }
    nilai.posyandu_id = b.posyandu_id
  }
  if (b.nama_lengkap !== undefined) {
    const nama = teksNama(b.nama_lengkap)
    if (!nama) return { salah: 'muatan_tidak_sah' }
    nilai.nama_lengkap = nama
  }
  if (b.jenis_kelamin !== undefined) {
    if (!['laki-laki', 'perempuan'].includes(b.jenis_kelamin)) return { salah: 'muatan_tidak_sah' }
    nilai.jenis_kelamin = b.jenis_kelamin
  }
  if (b.tanggal_lahir !== undefined) {
    if (typeof b.tanggal_lahir !== 'string' || !POLA_TANGGAL.test(b.tanggal_lahir)) {
      return { salah: 'muatan_tidak_sah' }
    }
    if (!lahirDiterima(b.tanggal_lahir)) return { salah: 'usia_di_luar_rentang' }
    nilai.tanggal_lahir = b.tanggal_lahir
  }
  if (b.nama_ibu_kandung !== undefined) nilai.nama_ibu_kandung = teksNama(b.nama_ibu_kandung) ?? null
  if (b.nik !== undefined) {
    // NIK wajib untuk membedakan nama balita kembar di Cek Perkembangan Anak.
    // Baris lama yang belum punya NIK tetap bisa disunting field lain, tetapi
    // NIK tidak boleh dikosongkan lagi. Empat balita hasil impor e-PPGBM hanya
    // punya 10 digit; NIK itu boleh dipertahankan asalkan tidak berubah.
    const teksNik = typeof b.nik === 'string' ? b.nik.trim() : ''
    const legacy = /^\d{10}$/.test(teksNik) && teksNik === String(nikTersimpan ?? '')
    if (!POLA_NIK.test(teksNik) && !legacy) return { salah: 'nik_wajib_16_digit' }
    nilai.nik = teksNik
  }
  // Angka: kosong -> null; selain angka wajar -> tolak (bukan 500).
  // Batasnya beda per satuan: berat lahir (kg) maks 40, panjang lahir (cm)
  // maks 70. Bayi lahir normalnya 45-55 cm; memakai 40 untuk keduanya membuat
  // balita yang baru didaftarkan mustahil disunting lewat PATCH.
  for (const [k, maks] of [['berat_lahir_kg', 40], ['panjang_lahir_cm', 70]]) {
    if (b[k] === undefined) continue
    if (b[k] === null || b[k] === '') { nilai[k] = null; continue }
    const angka = Number(b[k])
    if (!Number.isFinite(angka) || angka <= 0 || angka > maks) return { salah: 'muatan_tidak_sah' }
    nilai[k] = angka
  }
  if (b.aktif !== undefined) {
    if (typeof b.aktif !== 'boolean') return { salah: 'muatan_tidak_sah' }
    nilai.aktif = b.aktif
  }
  return { nilai: siapkan('balita', nilai) }
}

router.patch('/balita/:id', Admin, async (minta, balas) => {
  if (!POLA_UUID.test(minta.params.id)) {
    return balas.status(422).json({ detail: 'id_tidak_sah' })
  }
  const b = minta.body || {}
  const lama = await satu(`SELECT nik FROM balita WHERE id = $1 AND dihapus_pada IS NULL`, [minta.params.id])
  const { nilai, salah } = nilaiBalitaSah(b, dekripsi(lama?.nik))
  const wali = b.wali === undefined ? null : waliSah(b.wali)
  if (salah || (b.wali !== undefined && !wali)) return balas.status(422).json({ detail: salah ?? 'muatan_tidak_sah' })
  if (Object.keys(nilai).length === 0 && !wali) {
    return balas.status(422).json({ detail: 'tidak_ada_yang_diubah' })
  }
  if (nilai.nik) nilai.nik = enkripsi(nilai.nik)
  if (wali) nilai.nama_ibu_kandung = wali.hubungan === 'ibu_kandung' ? wali.nama_lengkap : null
  const metadata = {
    penggunaId: minta.pengguna.id,
    idPerangkat: 'server',
    terjadiPada: new Date().toISOString(),
    ip: minta.ip,
  }
  const baris = await transaksi(async (klien) => {
    const hasil = Object.keys(nilai).length
      ? await ubah('balita', minta.params.id, nilai, { ...metadata, klien })
      : (await klien.query('SELECT * FROM balita WHERE id = $1 AND dihapus_pada IS NULL', [minta.params.id])).rows[0]
    if (!hasil) return null
    if (wali) await tulisWali(klien, minta.params.id, wali, metadata)
    return hasil
  })
  if (!baris) return balas.status(404).json({ detail: 'balita_tidak_ditemukan' })
  balas.json({ ...baris, nik: null })
})

router.delete('/balita/:id', Admin, async (minta, balas) => {
  if (!POLA_UUID.test(minta.params.id)) {
    return balas.status(422).json({ detail: 'id_tidak_sah' })
  }
  const metadata = { penggunaId: minta.pengguna.id, idPerangkat: 'server', ip: minta.ip }
  const berhasil = await transaksi(
    (klien) => hapusBalita(klien, minta.params.id, { ...metadata, klien }),
  )
  if (!berhasil) return balas.status(404).json({ detail: 'balita_tidak_ditemukan' })
  balas.status(204).send()
})


// --- Kunjungan & validasi --------------------------------------------------

router.get('/kunjungan', butuhLogin, async (minta, balas) => {
  const pos = posyanduKader(minta.pengguna)
  const nilai = []
  let syarat = 'k.dihapus_pada IS NULL'
  if (pos) {
    nilai.push(pos)
    syarat += ` AND k.posyandu_id = $${nilai.length}`
  }
  // Riwayat satu balita: tanpa ini klien hanya bisa menyaring 200 kunjungan
  // terakhir seluruh posyandu, sehingga riwayat lama hilang.
  if (minta.query.balita_id) {
    if (!POLA_UUID.test(String(minta.query.balita_id))) {
      return balas.status(422).json({ detail: 'balita_id_tidak_sah' })
    }
    nilai.push(minta.query.balita_id)
    syarat += ` AND k.balita_id = $${nilai.length}`
  }
  nilai.push(Math.min(Math.max(Number(minta.query.batas) || 200, 1), 500))
  const baris = await banyak(
    `SELECT k.* FROM kunjungan k WHERE ${syarat}
     ORDER BY k.tanggal_kunjungan ASC LIMIT $${nilai.length}`,
    nilai,
  )
  const ids = baris.map((b) => b.id)
  const ukur = ids.length
    ? await banyak(
        `SELECT * FROM pengukuran WHERE kunjungan_id = ANY($1) AND dihapus_pada IS NULL`,
        [ids],
      )
    : []
  const peta = new Map(ukur.map((u) => [u.kunjungan_id, u]))
  balas.json({
    kunjungan: baris.map((b) => ({ ...b, pengukuran: peta.get(b.id) ?? null })),
    waktu_server: new Date().toISOString(),
  })
})

router.patch('/kunjungan/:id', Admin, async (minta, balas, lanjut) => {
  if (!POLA_UUID.test(minta.params.id)) {
    return balas.status(422).json({ detail: 'id_tidak_sah' })
  }
  const sekarang = new Date().toISOString()
  const metadata = {
    penggunaId: minta.pengguna.id,
    idPerangkat: 'server',
    terjadiPada: sekarang,
    ip: minta.ip,
  }
  try {
    const hasil = await transaksi(async (klien) => {
      const meta = { ...metadata, klien }
      const satuDi = async (sql, nilai) => (await klien.query(sql, nilai)).rows[0] ?? null

      const lama = await satuDi(
        `SELECT k.*, b.tanggal_lahir, b.jenis_kelamin
         FROM kunjungan k
         JOIN balita b ON b.id = k.balita_id AND b.dihapus_pada IS NULL
         WHERE k.id = $1 AND k.dihapus_pada IS NULL`,
        [minta.params.id],
      )
      if (!lama) return { tidakAda: true }

      const tanggalLahir = lama.tanggal_lahir instanceof Date
        ? lama.tanggal_lahir.toISOString().slice(0, 10)
        : String(lama.tanggal_lahir).slice(0, 10)
      const tanggalLama = lama.tanggal_kunjungan instanceof Date
        ? lama.tanggal_kunjungan.toISOString().slice(0, 10)
        : String(lama.tanggal_kunjungan).slice(0, 10)

      const cek = validasiUbahKunjungan(minta.body || {}, {
        tanggalLahir,
        tanggalLama,
        statusLama: lama.status_kehadiran || 'hadir',
        hariIni: hariIniWib(),
      })
      if (cek.salah) return { salah: cek.salah, pesan: cek.pesan }

      const kunjunganBaru = await ubah(
        'kunjungan',
        lama.id,
        { ...cek.kunjungan, terjadi_pada: sekarang },
        meta,
      )

      const ukurSemua = await satuDi(
        `SELECT * FROM pengukuran WHERE kunjungan_id = $1 LIMIT 1`,
        [lama.id],
      )
      const ukurAktif = ukurSemua && !ukurSemua.dihapus_pada ? ukurSemua : null

      let ukurBaru = null
      if (cek.kunjungan.status_kehadiran === 'tidak_hadir') {
        if (ukurAktif) {
          await hapus('pengukuran', ukurAktif.id, meta)
        }
      } else {
        const nilaiUkur = { ...cek.pengukuran, terjadi_pada: sekarang }
        let idUkur
        const sudahAdaStatusSebelumnya = Boolean(
          lama.divalidasi_oleh ||
          ukurAktif?.status_bb_u ||
          ukurAktif?.status_tb_u ||
          ukurAktif?.status_bb_tb ||
          ukurAktif?.status_gizi,
        )

        if (ukurAktif) {
          ukurBaru = await ubah('pengukuran', ukurAktif.id, nilaiUkur, meta)
          idUkur = ukurAktif.id
        } else if (ukurSemua) {
          // Hidupkan kembali baris pengukuran yang pernah dihapus lunak agar tidak melanggar UNIQUE(kunjungan_id).
          const hidup = await klien.query(
            `UPDATE pengukuran
             SET berat_kg = $1, tinggi_cm = $2, lingkar_kepala_cm = $3,
                 lingkar_lengan_atas_cm = $4, cara_ukur_tinggi = $5,
                 dihapus_pada = NULL, terjadi_pada = $6, diperbarui_pada = now(),
                 versi = versi + 1, id_perangkat = 'server'
             WHERE id = $7
             RETURNING *`,
            [
              nilaiUkur.berat_kg, nilaiUkur.tinggi_cm, nilaiUkur.lingkar_kepala_cm,
              nilaiUkur.lingkar_lengan_atas_cm, nilaiUkur.cara_ukur_tinggi,
              sekarang, ukurSemua.id,
            ],
          )
          ukurBaru = hidup.rows[0]
          idUkur = ukurSemua.id
          await klien.query(
            `INSERT INTO log_audit
               (id, pengguna_id, id_perangkat, nama_tabel, id_baris, aksi,
                nilai_lama, nilai_baru, alamat_ip, terjadi_pada, diterima_pada)
             VALUES (gen_random_uuid(), $1, 'server', 'pengukuran', $2, 'ubah',
                     NULL, $3, $4, $5, now())`,
            [minta.pengguna.id, idUkur, JSON.stringify(nilaiUkur), minta.ip ?? null, sekarang],
          )
        } else {
          idUkur = require('node:crypto').randomUUID()
          ukurBaru = await sisip(
            'pengukuran',
            { id: idUkur, kunjungan_id: lama.id, ...nilaiUkur },
            meta,
          )
        }

        // Hitung ulang status gizi WHO 2006 & persen median bila kunjungan sudah divalidasi/dinilai.
        if (sudahAdaStatusSebelumnya) {
          const usiaBln = cek.kunjungan.usia_bulan
          const adaAcuan = acuanTersedia(usiaBln)
          const acuan = adaAcuan
            ? await satuDi(
                `SELECT median_berat_kg, sumber FROM acuan_berat_umur
                 WHERE usia_bulan = $1 AND jenis_kelamin = $2 AND dihapus_pada IS NULL
                 ORDER BY dibuat_pada DESC LIMIT 1`,
                [usiaBln, lama.jenis_kelamin],
              )
            : null
          const giziLama = acuan ? hitung(nilaiUkur.berat_kg, acuan.median_berat_kg, acuan.sumber) : null
          const sebelumnya = await satuDi(
            `SELECT p.berat_kg FROM kunjungan k
             JOIN pengukuran p ON p.kunjungan_id = k.id AND p.dihapus_pada IS NULL
             WHERE k.balita_id = $1 AND k.dihapus_pada IS NULL
               AND k.id <> $2
               AND k.tanggal_kunjungan < $3
             ORDER BY k.tanggal_kunjungan DESC LIMIT 1`,
            [lama.balita_id, lama.id, cek.kunjungan.tanggal_kunjungan],
          )
          const who = hitungStatusWho({
            jenisKelamin: lama.jenis_kelamin,
            tanggalLahir,
            tanggalKunjungan: cek.kunjungan.tanggal_kunjungan,
            beratKg: nilaiUkur.berat_kg,
            tinggiCm: nilaiUkur.tinggi_cm,
            caraUkur: nilaiUkur.cara_ukur_tinggi,
          })
          const naik = naikBeratBadan(nilaiUkur.berat_kg, sebelumnya?.berat_kg)
          ukurBaru = await tulisTerotorisasi(
            'pengukuran',
            idUkur,
            {
              ...(giziLama ?? {
                persen_median: null,
                status_gizi: null,
                sumber_status: adaAcuan ? null : 'acuan_tidak_tersedia',
              }),
              ...who,
              naik_berat_badan: naik,
            },
            meta,
          )
        }
      }

      return { kunjungan: { ...kunjunganBaru, pengukuran: ukurBaru } }
    })

    if (hasil.tidakAda) return balas.status(404).json({ detail: 'kunjungan_tidak_ditemukan' })
    if (hasil.salah) return balas.status(422).json({ detail: hasil.salah, pesan: hasil.pesan })
    balas.json(hasil.kunjungan)
  } catch (salah) {
    if (salah.code === '23505') {
      return balas.status(409).json({
        detail: 'kunjungan_tanggal_sama',
        pesan: 'Balita sudah memiliki catatan kunjungan pada tanggal tersebut.',
      })
    }
    lanjut(salah)
  }
})

router.get('/validasi', butuhPeran('nakes', 'admin_desa'), async (minta, balas) => {
  const batas = Math.min(Number(minta.query.batas) || 50, 500)
  const offset = Math.max(0, Number(minta.query.offset) || 0)
  const q = String(minta.query.q ?? '').trim().replace(/\s+/g, ' ')
  const posyanduId = String(minta.query.posyandu_id ?? '').trim()
  const where = [
    'k.dihapus_pada IS NULL',
    'divalidasi_oleh IS NULL',
    'EXISTS (SELECT 1 FROM pengukuran p WHERE p.kunjungan_id = k.id AND p.dihapus_pada IS NULL)',
  ]
  const nilai = []
  if (q) {
    nilai.push(`%${q}%`)
    where.push(`EXISTS (SELECT 1 FROM balita b WHERE b.id = k.balita_id AND b.nama_lengkap ILIKE $${nilai.length})`)
  }
  if (posyanduId) {
    nilai.push(posyanduId)
    where.push(`k.posyandu_id = $${nilai.length}`)
  }
  const syarat = where.join(' AND ')

  const [jumlah, baris] = await Promise.all([
    satu(`SELECT COUNT(*)::int AS n FROM kunjungan k WHERE ${syarat}`, nilai),
    banyak(
      `SELECT k.*, b.nama_lengkap AS nama_balita, b.jenis_kelamin, b.tanggal_lahir
       FROM kunjungan k
       JOIN balita b ON b.id = k.balita_id
       WHERE ${syarat}
       ORDER BY k.tanggal_kunjungan
       LIMIT $${nilai.length + 1} OFFSET $${nilai.length + 2}`,
      [...nilai, batas, offset],
    ),
  ])
  const ids = baris.map((b) => b.id)
  const ukur = ids.length
    ? await banyak(
        `SELECT * FROM pengukuran WHERE kunjungan_id = ANY($1::uuid[]) AND dihapus_pada IS NULL`,
        [ids],
      )
    : []
  const peta = new Map(ukur.map((u) => [u.kunjungan_id, u]))

  const total = jumlah?.n ?? baris.length
  balas.json({
    validasi: baris.map((b) => ({ ...b, pengukuran: peta.get(b.id) ?? null })),
    total,
    berikutnya: offset + baris.length < total ? offset + baris.length : null,
    waktu_server: new Date().toISOString(),
  })
})

router.post('/kunjungan/:id/validasi', Nakes, async (minta, balas, lanjut) => {
  if (!POLA_UUID.test(minta.params.id)) {
    return balas.status(422).json({ detail: 'id_tidak_sah' })
  }
  const metadata = {
    penggunaId: minta.pengguna.id,
    idPerangkat: 'server',
    ip: minta.ip,
  }
  const sekarang = new Date().toISOString()
  try {
    // Satu transaksi: bila hitung status gizi gagal, tanda validasi ikut
    // dibatalkan. Tanpa ini kunjungan bisa "Tervalidasi" dengan status NULL.
    const hasil = await transaksi(async (klien) => {
      const meta = { ...metadata, klien }
      const satuDi = async (sql, nilai) => (await klien.query(sql, nilai)).rows[0] ?? null
      const kunjungan = await satuDi(
        `SELECT * FROM kunjungan WHERE id = $1 AND dihapus_pada IS NULL`,
        [minta.params.id],
      )
      if (!kunjungan) return null

      await tulisTerotorisasi('kunjungan', minta.params.id, {
        divalidasi_oleh: minta.pengguna.id,
        divalidasi_pada: sekarang,
        terjadi_pada: sekarang,
      }, meta)

      const ukur = await satuDi(
        `SELECT * FROM pengukuran WHERE kunjungan_id = $1 AND dihapus_pada IS NULL`,
        [minta.params.id],
      )
      // Baris hasil impor e-PPGBM sudah punya status sendiri; jangan ditimpa
      // status persen median yang lebih kasar.
      const sudahDinilai = Boolean(ukur && (ukur.status_bb_u || ukur.status_tb_u || ukur.status_bb_tb))
      if (ukur && !ukur.status_gizi && !sudahDinilai) {
        // acuanTersedia() membatasi pencarian ke baris acuan yang memang terisi.
        // Usia 61-84 bulan tidak punya median, jadi jangan dikira gizi baik.
        const adaAcuan = acuanTersedia(kunjungan.usia_bulan)
        const balita = adaAcuan
          ? await satuDi(`SELECT jenis_kelamin FROM balita WHERE id = $1`, [
              kunjungan.balita_id,
            ])
          : null
        const acuan = adaAcuan
          ? await satuDi(
              `SELECT median_berat_kg, sumber FROM acuan_berat_umur
               WHERE usia_bulan = $1 AND jenis_kelamin = $2 AND dihapus_pada IS NULL
               ORDER BY dibuat_pada DESC LIMIT 1`,
              [kunjungan.usia_bulan, balita?.jenis_kelamin],
            )
          : null
        const nilai = acuan && hitung(ukur.berat_kg, acuan.median_berat_kg, acuan.sumber)
        if (nilai) {
          await tulisTerotorisasi('pengukuran', ukur.id, nilai, meta)
        } else {
          // Tidak ada median yang bisa dipakai: status_gizi sengaja tetap NULL,
          // sumber_status menjelaskan sebabnya dan tetap masuk log_audit.
          await tulisTerotorisasi('pengukuran', ukur.id, {
            sumber_status: 'acuan_tidak_tersedia',
          }, meta)
        }
      }
      // z-skor WHO 2006: hanya untuk baris yang belum punya status e-PPGBM.
      if (ukur && !sudahDinilai) {
        const b = await satuDi(
          `SELECT jenis_kelamin, tanggal_lahir FROM balita WHERE id = $1`,
          [kunjungan.balita_id],
        )
        const sebelumnya = await satuDi(
          `SELECT p.berat_kg FROM kunjungan k
           JOIN pengukuran p ON p.kunjungan_id = k.id AND p.dihapus_pada IS NULL
           WHERE k.balita_id = $1 AND k.dihapus_pada IS NULL
             AND k.tanggal_kunjungan < $2
           ORDER BY k.tanggal_kunjungan DESC LIMIT 1`,
          [kunjungan.balita_id, kunjungan.tanggal_kunjungan],
        )
        const who = hitungStatusWho({
          jenisKelamin: b?.jenis_kelamin,
          tanggalLahir: b?.tanggal_lahir,
          tanggalKunjungan: kunjungan.tanggal_kunjungan,
          beratKg: ukur.berat_kg,
          tinggiCm: ukur.tinggi_cm,
          caraUkur: ukur.cara_ukur_tinggi,
        })
        await tulisTerotorisasi('pengukuran', ukur.id, {
          ...who,
          naik_berat_badan: naikBeratBadan(ukur.berat_kg, sebelumnya?.berat_kg),
        }, meta)
      }
      return satuDi(`SELECT * FROM kunjungan WHERE id = $1`, [minta.params.id])
    })
    if (!hasil) return balas.status(404).json({ detail: 'kunjungan_tidak_ditemukan' })
    balas.json(hasil)
  } catch (salah) {
    lanjut(salah)
  }
})

/**
 * Validasi massal: kunjungan, status gizi, dan audit dalam SATU transaksi.
 *
 * Versi lama hanya menandai kunjungan, sehingga baris bisa tampil
 * "Tervalidasi" padahal status_gizi masih NULL. Nomor parameter `$3` juga
 * bentrok dengan filter `q`. Semua nomor kini dibuat oleh `tandai()`.
 */
router.post('/validasi/semua', butuhPeran('nakes', 'admin_desa'), async (minta, balas, lanjut) => {
  const param = []
  const tandai = (v) => {
    param.push(v)
    return `$${param.length}`
  }

  const pengguna = tandai(minta.pengguna.id)
  const sekarang = tandai(new Date().toISOString())
  const ip = tandai(minta.ip ?? null)
  // Batas acuan yang memang terisi; 61-84 bulan sengaja tidak dicari mediannya.
  const batasAcuan = tandai(ACUAN_MAKS_BULAN)
  let cari = ''
  const q = String(minta.body?.q ?? '').trim().replace(/\s+/g, ' ')
  if (q) cari = `AND b.nama_lengkap ILIKE ${tandai(`%${q}%`)}`
  // Tombol ini menjanjikan "yang sedang ditampilkan filter", dan daftar
  // validasi memang disaring per Posyandu; tanpa ini seluruh desa tervalidasi.
  const posyanduId = String(minta.body?.posyandu_id ?? '').trim()
  if (posyanduId) {
    if (!POLA_UUID.test(posyanduId)) {
      return balas.status(422).json({ detail: 'posyandu_tidak_sah' })
    }
    cari += ` AND k.posyandu_id = ${tandai(posyanduId)}::uuid`
  }

  try {
    const hasil = await transaksi(async (klien) => {
    const massal = await klien.query(
      `WITH kandidat AS (
         SELECT k.id, k.balita_id, k.usia_bulan, b.jenis_kelamin,
                p.id AS ukur_id, p.berat_kg
         FROM kunjungan k
         JOIN balita b ON b.id = k.balita_id
         JOIN pengukuran p ON p.kunjungan_id = k.id AND p.dihapus_pada IS NULL
         WHERE k.dihapus_pada IS NULL AND k.divalidasi_oleh IS NULL ${cari}
       ),
       nilai_gizi AS (
         SELECT kandidat.*, a.median_berat_kg, a.sumber
         FROM kandidat
         LEFT JOIN LATERAL (
           SELECT median_berat_kg, sumber FROM acuan_berat_umur
           WHERE usia_bulan = kandidat.usia_bulan
             AND jenis_kelamin = kandidat.jenis_kelamin
             AND dihapus_pada IS NULL
             AND kandidat.usia_bulan <= ${batasAcuan}
           ORDER BY dibuat_pada DESC LIMIT 1
         ) a ON TRUE
       ),
       selesai AS (
         UPDATE kunjungan k
         SET divalidasi_oleh = ${pengguna}::uuid,
             divalidasi_pada = ${sekarang}::timestamptz,
             terjadi_pada = ${sekarang}::timestamptz,
             diperbarui_pada = ${sekarang}::timestamptz,
             id_perangkat = 'server'
         FROM nilai_gizi n
         WHERE k.id = n.id
         RETURNING k.id
       ),
       ukur_baru AS (
         UPDATE pengukuran p
         SET persen_median = CASE
              WHEN n.median_berat_kg IS NOT NULL AND n.median_berat_kg > 0
                THEN ROUND((n.berat_kg::numeric / n.median_berat_kg) * 100, 2)
              ELSE p.persen_median
            END,
            status_gizi = CASE
              WHEN n.median_berat_kg IS NOT NULL AND n.median_berat_kg > 0 THEN
                CASE
                  WHEN (n.berat_kg::numeric / n.median_berat_kg) * 100 >= 80 THEN 'gizi_baik'
                  WHEN (n.berat_kg::numeric / n.median_berat_kg) * 100 >= 70 THEN 'gizi_kurang'
                  WHEN (n.berat_kg::numeric / n.median_berat_kg) * 100 >= 60 THEN 'gizi_buruk'
                  ELSE 'gizi_buruk_berat'
                END
              ELSE NULL
            END,
            sumber_status = CASE
              WHEN n.median_berat_kg IS NOT NULL AND n.median_berat_kg > 0 THEN n.sumber
              ELSE 'acuan_tidak_tersedia'
            END,
            diperbarui_pada = ${sekarang}::timestamptz,
            id_perangkat = 'server'
        FROM nilai_gizi n
        WHERE p.id = n.ukur_id AND p.status_gizi IS NULL
          AND p.status_bb_u IS NULL AND p.status_tb_u IS NULL AND p.status_bb_tb IS NULL
          AND n.id IN (SELECT id FROM selesai)
        RETURNING p.id, p.sumber_status
       ),
       audit_kunjungan AS (
         INSERT INTO log_audit
           (id, pengguna_id, id_perangkat, nama_tabel, id_baris, aksi,
            nilai_lama, nilai_baru, alamat_ip, terjadi_pada, diterima_pada)
         SELECT gen_random_uuid(), ${pengguna}::uuid, 'server', 'kunjungan', id, 'ubah',
                '{"divalidasi_oleh":null}'::jsonb,
                jsonb_build_object('divalidasi_oleh', ${pengguna}::text,
                                   'divalidasi_pada', ${sekarang}::text),
                ${ip}::text, ${sekarang}::timestamptz, now()
         FROM selesai
       ),
       audit_pengukuran AS (
         INSERT INTO log_audit
           (id, pengguna_id, id_perangkat, nama_tabel, id_baris, aksi,
            nilai_lama, nilai_baru, alamat_ip, terjadi_pada, diterima_pada)
         SELECT gen_random_uuid(), ${pengguna}::uuid, 'server', 'pengukuran', u.id, 'ubah',
                '{"status_gizi":null}'::jsonb,
                jsonb_build_object('status_gizi', 'dihitung_server',
                                   'sumber_status', u.sumber_status),
                ${ip}::text, ${sekarang}::timestamptz, now()
         FROM ukur_baru u
       )
       SELECT COUNT(*)::int AS n, COALESCE(array_agg(id), '{}'::uuid[]) AS ids FROM selesai`,
      param,
    )
    // Baris yang baru divalidasi di transaksi ini dan belum punya status WHO/e-PPGBM
    // dihitung z-skor WHO di Node: interpolasi LMS tidak masuk akal ditulis sebagai
    // SQL. Baris e-PPGBM dan kunjungan lama yang sudah divalidasi tidak disentuh.
    const idsSelesai = massal?.rows?.[0]?.ids ?? []
    const perlu = idsSelesai.length
      ? await klien.query(
          `SELECT p.id, p.berat_kg, p.tinggi_cm, p.cara_ukur_tinggi,
                  b.jenis_kelamin, b.tanggal_lahir, k.tanggal_kunjungan, k.balita_id
           FROM kunjungan k
           JOIN balita b ON b.id = k.balita_id
           JOIN pengukuran p ON p.kunjungan_id = k.id AND p.dihapus_pada IS NULL
           WHERE k.id = ANY($1::uuid[])
             AND p.status_bb_u IS NULL
             AND p.status_tb_u IS NULL AND p.status_bb_tb IS NULL`,
          [idsSelesai],
        )
      : { rows: [] }
    const { hitungStatusWho, naikBeratBadan } = require('../domain/status_who')
    for (const u of perlu.rows) {
      const sebelum = await klien.query(
        `SELECT p.berat_kg FROM kunjungan k
         JOIN pengukuran p ON p.kunjungan_id = k.id AND p.dihapus_pada IS NULL
         WHERE k.balita_id = $1 AND k.dihapus_pada IS NULL
           AND k.tanggal_kunjungan < $2
         ORDER BY k.tanggal_kunjungan DESC LIMIT 1`,
        [u.balita_id, u.tanggal_kunjungan],
      )
      const who = hitungStatusWho({
        jenisKelamin: u.jenis_kelamin,
        tanggalLahir: u.tanggal_lahir,
        tanggalKunjungan: u.tanggal_kunjungan,
        beratKg: u.berat_kg,
        tinggiCm: u.tinggi_cm,
        caraUkur: u.cara_ukur_tinggi,
      })
      const naik = naikBeratBadan(u.berat_kg, sebelum.rows[0]?.berat_kg)
      await klien.query(
        `UPDATE pengukuran SET z_berat_umur = $1, z_tinggi_umur = $2,
           z_berat_tinggi = $3, status_bb_u = $4, status_tb_u = $5,
           status_bb_tb = $6, naik_berat_badan = $7, sumber_z = $8,
           diperbarui_pada = now()
         WHERE id = $9`,
        [
          who.z_berat_umur, who.z_tinggi_umur, who.z_berat_tinggi,
          who.status_bb_u, who.status_tb_u, who.status_bb_tb,
          naik, who.sumber_z, u.id,
        ],
      )
      await klien.query(
        `INSERT INTO log_audit
           (id, pengguna_id, id_perangkat, nama_tabel, id_baris, aksi,
            nilai_lama, nilai_baru, alamat_ip, terjadi_pada, diterima_pada)
         VALUES (gen_random_uuid(), $1, 'server', 'pengukuran', $2, 'ubah',
                 '{"status_bb_u":null}'::jsonb, $3, $4, now(), now())`,
        [
          minta.pengguna.id, u.id,
          JSON.stringify({
            status_bb_u: who.status_bb_u, status_tb_u: who.status_tb_u,
            status_bb_tb: who.status_bb_tb, z_berat_umur: who.z_berat_umur,
            z_tinggi_umur: who.z_tinggi_umur, z_berat_tinggi: who.z_berat_tinggi,
            naik_berat_badan: naik, sumber_z: who.sumber_z,
          }),
          minta.ip ?? null,
        ],
      )
    }
    return { divalidasi: massal?.rows?.[0]?.n ?? 0, who: perlu.rows.length }
    })
    balas.json({
      divalidasi: hasil?.divalidasi ?? 0,
      dihitung_z: hasil?.who ?? 0,
      waktu_server: param[1],
    })
  } catch (salah) {
    lanjut(salah)
  }
})


const JENIS_TINDAK_LANJUT = ['pmt', 'rujukan', 'imunisasi', 'edukasi']

router.post('/kunjungan/:id/tindak_lanjut', Nakes, async (minta, balas, lanjut) => {
  if (!POLA_UUID.test(minta.params.id)) {
    return balas.status(422).json({ detail: 'id_tidak_sah' })
  }
  const { jenis, isi, tanggal_tindak_lanjut } = minta.body || {}
  const teksIsi = typeof isi === 'string' ? isi.trim() : ''
  if (!jenis || !teksIsi) return balas.status(422).json({ detail: 'muatan_tidak_lengkap' })
  if (!JENIS_TINDAK_LANJUT.includes(jenis)) {
    return balas.status(422).json({ detail: 'jenis_tidak_sah' })
  }
  if (tanggal_tindak_lanjut != null && tanggal_tindak_lanjut !== '' &&
      (typeof tanggal_tindak_lanjut !== 'string' || !POLA_TANGGAL.test(tanggal_tindak_lanjut))) {
    return balas.status(422).json({ detail: 'tanggal_tidak_sah' })
  }
  try {
    const ada = await satu(
      `SELECT id FROM kunjungan WHERE id = $1 AND dihapus_pada IS NULL`,
      [minta.params.id],
    )
    if (!ada) return balas.status(404).json({ detail: 'kunjungan_tidak_ditemukan' })
    const baris = await sisip('tindak_lanjut', {
      id: require('crypto').randomUUID(),
      kunjungan_id: minta.params.id,
      petugas_id: minta.pengguna.id,
      jenis,
      isi: teksIsi,
      tanggal_tindak_lanjut: tanggal_tindak_lanjut || null,
      selesai: false,
      terjadi_pada: new Date().toISOString(),
    }, { penggunaId: minta.pengguna.id, idPerangkat: 'server', ip: minta.ip })
    balas.status(201).json(baris)
  } catch (salah) {
    lanjut(salah)
  }
})

module.exports = router
