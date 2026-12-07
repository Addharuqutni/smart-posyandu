// Unggah berkas e-PPGBM (XLSX/XLS/CSV) untuk menambah balita + kunjungan.
//
// Hanya admin desa. Berkas mentah diterima sebagai application/octet-stream
// (sama seperti pemulihan cadangan), lalu diurai di memori dan ditulis dalam
// satu transaksi. Id deterministik membuat unggahan ulang memperbarui baris
// yang sama, bukan menggandakan.
//
// `?pratinjau=1` hanya membaca dan mengembalikan ringkasan; tidak menulis.

const express = require('express')
const { butuhPeran } = require('../middleware/auth')
const { banyak, transaksi } = require('../db/pool')
const { enkripsi, dekripsi } = require('../domain/rahasia')
const {
  bacaBerkas, siapkanSemua, indeksBalita, cocokkan, uuidDari,
  buatContohWorkbook, buatContohCsv,
} = require('../domain/impor')
const { naikBeratBadan } = require('../domain/status_who')
const cachePublik = require('../domain/cache-publik')

const router = express.Router()
const Admin = butuhPeran('admin_desa')
const PENANDA = 'impor-unggah'

const DESA_BAWAAN = 'KETENGER'
const KECAMATAN = 'Baturraden'
const KABUPATEN = 'Banyumas'

async function posyanduDari(klien, nama, desa, cache) {
  if (cache.has(nama)) return cache.get(nama)
  const lama = (await klien.query(
    `SELECT id FROM posyandu WHERE nama = $1 AND dihapus_pada IS NULL ORDER BY dibuat_pada LIMIT 1`,
    [nama],
  )).rows[0]
  const baris = lama ?? (await klien.query(
    `INSERT INTO posyandu (id, nama, desa, kecamatan, kabupaten, aktif, id_perangkat)
     VALUES ($1, $2, $3, $4, $5, TRUE, $6)
     ON CONFLICT (id) DO UPDATE SET nama = EXCLUDED.nama
     RETURNING id`,
    [uuidDari(`posyandu:${nama}`), nama, desa || DESA_BAWAAN, KECAMATAN, KABUPATEN, PENANDA],
  )).rows[0]
  cache.set(nama, baris.id)
  return baris.id
}

router.get('/impor/contoh', Admin, (minta, balas) => {
  const format = String(minta.query?.format ?? 'xlsx').toLowerCase()
  if (format === 'csv') {
    balas.setHeader('Content-Type', 'text/csv; charset=utf-8')
    balas.setHeader('Content-Disposition', 'attachment; filename="contoh-impor-eppgbm.csv"')
    return balas.send(buatContohCsv())
  }
  const buf = buatContohWorkbook()
  balas.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  balas.setHeader('Content-Disposition', 'attachment; filename="contoh-impor-eppgbm.xlsx"')
  return balas.send(buf)
})

router.post(
  '/impor',
  Admin,
  express.raw({ type: '*/*', limit: '16mb' }),
  async (minta, balas, lanjut) => {
    try {
      if (!Buffer.isBuffer(minta.body) || minta.body.length === 0) {
        return balas.status(400).json({ detail: 'berkas_kosong' })
      }
      let nama
      try {
        nama = decodeURIComponent(String(minta.query?.nama ?? ''))
      } catch {
        return balas.status(422).json({ detail: 'nama_berkas_tidak_valid' })
      }
      if (!nama) return balas.status(422).json({ detail: 'nama_berkas_kosong' })
      const pratinjau = minta.query?.pratinjau === '1'

      let rows
      try {
        rows = bacaBerkas(minta.body, nama)
      } catch (salah) {
        if (salah.kode === 'kolom_tidak_lengkap') {
          return balas.status(422).json({
            detail: 'kolom_tidak_lengkap',
            kurang: salah.kurang,
            pesan: `Kolom wajib belum ada di berkas: ${salah.kurang.join(', ')}.`,
          })
        }
        return balas.status(422).json({ detail: 'berkas_tidak_terbaca', pesan: salah.message })
      }
      if (!rows.length) {
        return balas.status(422).json({
          detail: 'tidak_ada_baris',
          pesan: 'Tidak ada baris data balita di bawah baris kepala kolom.',
        })
      }
      if (rows.length > 5000) {
        return balas.status(422).json({
          detail: 'terlalu_banyak_baris',
          pesan: `Jumlah baris (${rows.length}) melebihi batas maksimal 5.000 baris per unggahan.`,
        })
      }

      const { anak, peringatan, barisDilewati } = siapkanSemua(rows)
      if (!anak.length) {
        return balas.status(422).json({
          detail: 'tidak_ada_baris_sah',
          pesan: peringatan[0] ?? 'Tidak ada baris yang memenuhi syarat untuk disimpan.',
          peringatan: peringatan.slice(0, 20),
        })
      }

      // Cocokkan dengan balita yang sudah ada supaya unggahan bulan
      // berikutnya menambah kunjungan, bukan membuat balita kembar.
      const semuaBalita = (await banyak(
        `SELECT b.id, b.nama_lengkap, b.tanggal_lahir, b.nik
         FROM balita b WHERE b.dihapus_pada IS NULL`,
      )).map((b) => ({ ...b, nik: dekripsi(b.nik) }))
      const indeks = indeksBalita(semuaBalita)
      const cocok = new Map()
      const sudahCocok = new Map()
      for (const b of anak) {
        const hasil = cocokkan(b, indeks)
        b.alasanCocok = hasil.alasan
        cocok.set(b.id, hasil)
        if (hasil.alasan !== 'baru') {
          const lain = sudahCocok.get(hasil.id)
          if (lain) {
            peringatan.push(`${b.nama_lengkap}: cocok ke balita yang sama dengan ${lain}; periksa NIK/tanggal lahir`)
          }
          sudahCocok.set(hasil.id, b.nama_lengkap)
        } else {
          indeks.semua.push({ id: hasil.id, nama: String(b.nama_lengkap).toUpperCase(), lahir: b.tanggal_lahir })
        }
      }
      const jumlahKunjungan = anak.reduce((n, b) => n + b.kunjungan.length, 0)
      const jumlahBaru = [...cocok.values()].filter((c) => c.alasan === 'baru').length
      const jumlahLama = anak.length - jumlahBaru
      const posyandu = [...new Set(anak.map((b) => b.posyandu))]
      const perPosyandu = {}
      for (const b of anak) {
        perPosyandu[b.posyandu] = (perPosyandu[b.posyandu] ?? 0) + b.kunjungan.length
      }
      const contoh = []
      for (const b of anak) {
        if (contoh.length >= 5) break
        const k = b.kunjungan[0]
        if (!k) continue
        contoh.push({
          nama: b.nama_lengkap,
          jk: b.jenis_kelamin === 'laki-laki' ? 'L' : 'P',
          tanggal_lahir: b.tanggal_lahir,
          posyandu: b.posyandu,
          tanggal_kunjungan: k.kunjungan.tanggal_kunjungan,
          berat_kg: k.pengukuran.berat_kg,
          tinggi_cm: k.pengukuran.tinggi_cm,
          lila_cm: k.pengukuran.lingkar_lengan_atas_cm,
          status_bb_u: k.pengukuran.status_bb_u,
          sumber: k.pengukuran.sumber_z,
          alasan_cocok: b.alasanCocok,
        })
      }
      const ringkasan = {
        berkas: nama,
        baris: rows.length,
        baris_dilewati: barisDilewati,
        balita_baru: jumlahBaru,
        balita_lama: jumlahLama,
        kunjungan: jumlahKunjungan,
        posyandu,
        per_posyandu: perPosyandu,
        kolom_terbaca: rows.kolom ?? [],
        contoh,
        peringatan: peringatan.slice(0, 50),
        jumlah_peringatan: peringatan.length,
      }
      if (pratinjau) return balas.json({ ...ringkasan, pratinjau: true })

      const desaPerPos = new Map()
      for (const b of anak) {
        if (b.desa && !desaPerPos.has(b.posyandu)) desaPerPos.set(b.posyandu, b.desa)
      }

      const sekarang = new Date().toISOString()
      const waktuData = (tanggal) => `${tanggal}T00:00:00Z`
      let tersimpan = { balita: 0, kunjungan: 0 }

      await transaksi(async (klien) => {
        const q = (teks, nilai) => klien.query(teks, nilai)
        const idPos = new Map()
        for (const namaPos of posyandu) {
          idPos.set(namaPos, await posyanduDari(klien, namaPos, desaPerPos.get(namaPos), idPos))
        }
        for (const b of anak) {
          b.id = cocok.get(b.id).id
          b.posyandu_id = idPos.get(b.posyandu)
          for (const k of b.kunjungan) {
            // Id kunjungan diturunkan dari balita tujuan, bukan dari id berkas,
            // supaya unggahan ulang tetap idempoten walau pencocokan berubah.
            k.kunjungan.id = uuidDari(`kunjungan:${b.id}:${k.kunjungan.tanggal_kunjungan}`)
            k.pengukuran.id = uuidDari(`pengukuran:${k.kunjungan.id}`)
            k.kunjungan.balita_id = b.id
            k.kunjungan.posyandu_id = b.posyandu_id
            k.pengukuran.kunjungan_id = k.kunjungan.id
          }
        }
        // Muat sekali semua wali utama dan kunjungan lama milik balita yang diimpor
        // agar tidak menjalankan ratusan kueri SELECT per baris di dalam loop.
        const semuaIdBalita = [...new Set(anak.map((b) => b.id))]
        const [semuaWaliRes, semuaKunjRes] = semuaIdBalita.length
          ? await Promise.all([
              q(
                `SELECT balita_id, orang_tua_id FROM balita_orang_tua
                 WHERE balita_id = ANY($1::uuid[]) AND kontak_utama AND dihapus_pada IS NULL`,
                [semuaIdBalita],
              ),
              q(
                `SELECT id, balita_id, tanggal_kunjungan FROM kunjungan
                 WHERE balita_id = ANY($1::uuid[]) AND dihapus_pada IS NULL`,
                [semuaIdBalita],
              ),
            ])
          : [{ rows: [] }, { rows: [] }]
        const waliUtamaPerBalita = new Map(semuaWaliRes.rows.map((r) => [r.balita_id, r.orang_tua_id]))
        const kunjunganAda = new Map(
          semuaKunjRes.rows.map((r) => [`${r.balita_id}:${String(r.tanggal_kunjungan).slice(0, 10)}`, r.id]),
        )

        for (const b of anak) {
          const idWali = uuidDari(`wali:${b.id}`)
          const orangTuaLamaId = waliUtamaPerBalita.get(b.id) ?? null
          if (b.alasanCocok === 'baru') {
            await q(
              `INSERT INTO balita
                 (id, posyandu_id, nama_lengkap, nik, jenis_kelamin, tanggal_lahir,
                  nama_ibu_kandung, berat_lahir_kg, panjang_lahir_cm, aktif,
                  terjadi_pada, versi, id_perangkat)
               VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, TRUE, $9, 1, $10)
               ON CONFLICT (id) DO UPDATE SET
                 posyandu_id = EXCLUDED.posyandu_id, nama_lengkap = EXCLUDED.nama_lengkap,
                 nik = COALESCE(EXCLUDED.nik, balita.nik),
                 jenis_kelamin = EXCLUDED.jenis_kelamin,
                 tanggal_lahir = EXCLUDED.tanggal_lahir,
                 berat_lahir_kg = COALESCE(EXCLUDED.berat_lahir_kg, balita.berat_lahir_kg),
                 panjang_lahir_cm = COALESCE(EXCLUDED.panjang_lahir_cm, balita.panjang_lahir_cm),
                 aktif = TRUE, dihapus_pada = NULL, diperbarui_pada = now()`,
              [
                b.id, b.posyandu_id, b.nama_lengkap, b.nik ? enkripsi(b.nik) : null,
                b.jenis_kelamin, b.tanggal_lahir, b.berat_lahir_kg, b.panjang_lahir_cm,
                sekarang, PENANDA,
              ],
            )
          } else {
            // Balita yang sudah terdaftar (buatan aplikasi) tidak diganti
            // identitasnya oleh pencocokan nama; hanya isi data yang kosong.
            await q(
              `UPDATE balita SET
                 posyandu_id = $2,
                 nik = COALESCE(nik, $3),
                 berat_lahir_kg = COALESCE(berat_lahir_kg, $4),
                 panjang_lahir_cm = COALESCE(panjang_lahir_cm, $5),
                 diperbarui_pada = now()
               WHERE id = $1`,
              [
                b.id, b.posyandu_id, b.nik ? enkripsi(b.nik) : null,
                b.berat_lahir_kg, b.panjang_lahir_cm,
              ],
            )
          }
          if (!orangTuaLamaId) {
            await q(
              `INSERT INTO orang_tua
                 (id, nama_lengkap, rt_rw, terjadi_pada, versi, id_perangkat)
               VALUES ($1, $2, $3, $4, 1, $5)
               ON CONFLICT (id) DO UPDATE SET
                 nama_lengkap = EXCLUDED.nama_lengkap,
                 rt_rw = COALESCE(EXCLUDED.rt_rw, orang_tua.rt_rw),
                 dihapus_pada = NULL, diperbarui_pada = now()`,
              [idWali, b.ortu ?? 'Wali belum tercatat', b.rt_rw, sekarang, PENANDA],
            )
            await q(
              `INSERT INTO balita_orang_tua
                 (id, balita_id, orang_tua_id, hubungan, kontak_utama, terjadi_pada, versi, id_perangkat)
               VALUES ($1, $2, $3, 'wali', TRUE, $4, 1, $5)
               ON CONFLICT (id) DO UPDATE SET
                 hubungan = 'wali', kontak_utama = TRUE, dihapus_pada = NULL,
                 diperbarui_pada = now()`,
              [uuidDari(`relasi:${b.id}`), b.id, idWali, sekarang, PENANDA],
            )
            waliUtamaPerBalita.set(b.id, idWali)
          } else if (b.rt_rw) {
            await q(
              `UPDATE orang_tua SET rt_rw = COALESCE(rt_rw, $2), diperbarui_pada = now()
               WHERE id = $1`,
              [orangTuaLamaId, b.rt_rw],
            )
          }
          if (b.alasanCocok === 'baru') tersimpan.balita += 1
          const urutKunjungan = [...b.kunjungan].sort((a, c) =>
            a.kunjungan.tanggal_kunjungan.localeCompare(c.kunjungan.tanggal_kunjungan),
          )
          for (const k of urutKunjungan) {
            const kunciKunj = `${b.id}:${k.kunjungan.tanggal_kunjungan}`
            const kunjunganLamaId = kunjunganAda.get(kunciKunj)
            if (kunjunganLamaId) {
              // Tanggal sudah ada: perbarui baris itu, jangan langgar indeks
              // unik (balita_id, tanggal_kunjungan).
              k.kunjungan.id = kunjunganLamaId
              k.pengukuran.kunjungan_id = k.kunjungan.id
              k.pengukuran.id = uuidDari(`pengukuran:${k.kunjungan.id}`)
            } else {
              kunjunganAda.set(kunciKunj, k.kunjungan.id)
            }
            const u = k.pengukuran
            if (!u.naik_berat_badan) {
              const sebelum = await q(
                `SELECT p.berat_kg FROM kunjungan k
                 JOIN pengukuran p ON p.kunjungan_id = k.id AND p.dihapus_pada IS NULL
                 WHERE k.balita_id = $1 AND k.dihapus_pada IS NULL
                   AND k.tanggal_kunjungan < $2
                 ORDER BY k.tanggal_kunjungan DESC LIMIT 1`,
                [b.id, k.kunjungan.tanggal_kunjungan],
              )
              u.naik_berat_badan = naikBeratBadan(u.berat_kg, sebelum.rows[0]?.berat_kg)
            }
            await q(
              `INSERT INTO kunjungan
                 (id, balita_id, posyandu_id, tanggal_kunjungan, usia_bulan,
                  status_kehadiran, catatan, kpsp, kelas_ibu_balita, mbg,
                  terjadi_pada, versi, id_perangkat)
               VALUES ($1, $2, $3, $4, $5, 'hadir', NULL, $6, $7, $8, $9, 1, $10)
               ON CONFLICT (id) DO UPDATE SET
                 usia_bulan = EXCLUDED.usia_bulan, kpsp = EXCLUDED.kpsp,
                 kelas_ibu_balita = EXCLUDED.kelas_ibu_balita, mbg = EXCLUDED.mbg,
                 dihapus_pada = NULL, diperbarui_pada = now()`,
              [
                k.kunjungan.id, b.id, b.posyandu_id, k.kunjungan.tanggal_kunjungan,
                k.kunjungan.usia_bulan, k.kunjungan.kpsp, k.kunjungan.kelas_ibu_balita,
                k.kunjungan.mbg, waktuData(k.kunjungan.tanggal_kunjungan), PENANDA,
              ],
            )
            await q(
              `INSERT INTO pengukuran
                 (id, kunjungan_id, berat_kg, tinggi_cm, lingkar_kepala_cm,
                  lingkar_lengan_atas_cm, cara_ukur_tinggi, z_berat_umur, z_tinggi_umur,
                  z_berat_tinggi, status_gizi, status_bb_u, status_tb_u, status_bb_tb,
                  naik_berat_badan, sumber_z, sumber_status, persen_median,
                  terjadi_pada, versi, id_perangkat)
               VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8, $9, NULL, $10, $11, $12,
                       $13, $14, $14, NULL, $15, 1, $16)
               ON CONFLICT (kunjungan_id) DO UPDATE SET
                 berat_kg = EXCLUDED.berat_kg, tinggi_cm = EXCLUDED.tinggi_cm,
                 lingkar_lengan_atas_cm = EXCLUDED.lingkar_lengan_atas_cm,
                 cara_ukur_tinggi = EXCLUDED.cara_ukur_tinggi,
                 z_berat_umur = EXCLUDED.z_berat_umur, z_tinggi_umur = EXCLUDED.z_tinggi_umur,
                 z_berat_tinggi = EXCLUDED.z_berat_tinggi,
                 status_bb_u = EXCLUDED.status_bb_u, status_tb_u = EXCLUDED.status_tb_u,
                 status_bb_tb = EXCLUDED.status_bb_tb,
                 naik_berat_badan = EXCLUDED.naik_berat_badan,
                 sumber_z = EXCLUDED.sumber_z,
                 sumber_status = EXCLUDED.sumber_status,
                 dihapus_pada = NULL, diperbarui_pada = now()`,
              [
                u.id, k.kunjungan.id, u.berat_kg, u.tinggi_cm, u.lingkar_lengan_atas_cm,
                u.cara_ukur_tinggi, u.z_berat_umur, u.z_tinggi_umur, u.z_berat_tinggi,
                u.status_bb_u, u.status_tb_u, u.status_bb_tb, u.naik_berat_badan,
                u.sumber_z, waktuData(k.kunjungan.tanggal_kunjungan), PENANDA,
              ],
            )
            tersimpan.kunjungan += 1
          }
        }
        // Satu jejak audit untuk seluruh unggahan, bukan ratusan baris log.
        await q(
          `INSERT INTO log_audit
             (id, pengguna_id, id_perangkat, nama_tabel, id_baris, aksi,
              nilai_lama, nilai_baru, alamat_ip, terjadi_pada, diterima_pada)
           VALUES (gen_random_uuid(), $1, 'server', 'impor_unggah', $2, 'buat',
                   NULL, $3, $4, now(), now())`,
          [
            minta.pengguna.id, uuidDari(`impor:${sekarang}`),
            JSON.stringify({ berkas: nama, baris: rows.length, ...tersimpan }),
            minta.ip ?? null,
          ],
        )
      }, { batasWaktuMs: 0 })

      cachePublik.kosongkan('posyandu:')
      balas.json({ ...ringkasan, ...tersimpan, pratinjau: false })
    } catch (salah) {
      if (salah.code === '23505') {
        return balas.status(409).json({ detail: 'impor_bentrok_unik' })
      }
      lanjut(salah)
    }
  },
)

module.exports = router
