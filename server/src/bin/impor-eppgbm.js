// Impor dua berkas e-PPGBM (KETENGER OKT.xls + KETENGER NOV.xlsx).
//
// Pemakaian:
//   node src/bin/impor-eppgbm.js                 # impor kedua berkas
//   node src/bin/impor-eppgbm.js --dry-run       # baca + laporkan, tanpa DB
//   node src/bin/impor-eppgbm.js --hapus         # tandai terhapus hasil impor
//   node src/bin/impor-eppgbm.js --okt lain.xls --nov lain.xlsx
//
// Sifat:
//   * idempoten: id deterministik, impor ulang memperbarui baris yang sama
//   * satu transaksi; gagal di tengah = tidak ada yang tersimpan
//   * baris diberi id_perangkat = 'impor-eppgbm' supaya bisa dibuang lagi
//   * NIK dienkripsi memakai KUNCI_ENKRIPSI yang sama dengan aplikasi
//
// Anak dikenali dari NIK 16 digit. NIK 10 digit di berkas Oktober dicocokkan
// ke NIK 16 digit November lewat tanggal lahir + kemiripan nama; empat yang
// tetap 10 digit disimpan apa adanya (form sunting mengizinkannya selama
// tidak berubah). Anak yang NIK-nya berubah antar bulan digabung lewat
// nama + tanggal lahir.

const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { muat } = require('../env')
const { satu, transaksi } = require('../db/pool')
const { enkripsi } = require('../domain/rahasia')
const {
  PENANDA_CLI, bacaBerkas, siapkanSemua, ringkas, uuidDari,
} = require('../domain/impor')

const PENANDA = PENANDA_CLI
const DESA = 'KETENGER'
const KECAMATAN = 'Baturraden'
const KABUPATEN = 'Banyumas'
const AKAR = path.resolve(__dirname, '../../..')

function argumen(daftar) {
  const opsi = {
    okt: path.join(AKAR, 'KETENGER OKT.xls'),
    nov: path.join(AKAR, 'KETENGER NOV.xlsx'),
    dryRun: false,
    hapus: false,
  }
  for (let i = 0; i < daftar.length; i += 1) {
    if (daftar[i] === '--okt') { opsi.okt = daftar[i + 1]; i += 1 }
    else if (daftar[i] === '--nov') { opsi.nov = daftar[i + 1]; i += 1 }
    else if (daftar[i] === '--dry-run') opsi.dryRun = true
    else if (daftar[i] === '--hapus') opsi.hapus = true
  }
  return opsi
}

async function impor(opsi) {
  const okt = bacaBerkas(opsi.okt)
  const nov = bacaBerkas(opsi.nov)
  const semua = [...okt, ...nov]
  const { anak, peringatan, alias, gantiNik } = siapkanSemua(semua)

  const posyandu = [...new Set(anak.map((b) => b.posyandu).filter(Boolean))]
  const jumlahKunjungan = anak.reduce((n, b) => n + b.kunjungan.length, 0)
  console.log(`Berkas : ${path.basename(opsi.okt)} + ${path.basename(opsi.nov)}`)
  console.log(`Baris  : ${semua.length} (${okt.length} Oktober, ${nov.length} November)`)
  console.log(`Balita : ${anak.length} unik, ${jumlahKunjungan} kunjungan`)
  console.log(`Posyandu: ${posyandu.join(', ')}`)
  console.log(`NIK 10 digit yang dicocokkan: ${alias.size}; NIK berubah: ${gantiNik.size}`)
  console.log('Sebaran baris per Posyandu:', ringkas(semua))
  if (peringatan.length) {
    console.log(`Peringatan (${peringatan.length}):`)
    for (const p of peringatan.slice(0, 40)) console.log(`  - ${p}`)
    if (peringatan.length > 40) console.log(`  ... ${peringatan.length - 40} lagi`)
  }

  if (opsi.dryRun) {
    console.log('\nDRY RUN: tidak ada yang ditulis ke basis data.')
    const contoh = anak[0]
    if (contoh) console.log('Contoh balita:', { ...contoh, kunjungan: `${contoh.kunjungan.length} kunjungan` })
    return
  }

  // Posyandu harus ada sebelum balita. Nama yang sudah ada dipakai ulang;
  // kalau belum, dibuat dengan id deterministik supaya impor ulang aman.
  const idPos = new Map()
  for (const nama of posyandu) {
    const lama = await satu(
      `SELECT id FROM posyandu WHERE nama = $1 AND dihapus_pada IS NULL ORDER BY dibuat_pada LIMIT 1`,
      [nama],
    )
    const baris = lama ?? await satu(
      `INSERT INTO posyandu (id, nama, desa, kecamatan, kabupaten, aktif, id_perangkat)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6)
       ON CONFLICT (id) DO UPDATE SET nama = EXCLUDED.nama
       RETURNING id`,
      [uuidDari(`posyandu:${nama}`), nama, DESA, KECAMATAN, KABUPATEN, PENANDA],
    )
    idPos.set(nama, baris.id)
  }
  for (const b of anak) {
    b.posyandu_id = idPos.get(b.posyandu)
    if (!b.posyandu_id) throw new Error(`${b.nama_lengkap}: Posyandu "${b.posyandu}" kosong`)
    // Kunjungan disiapkan sebelum Posyandu punya id; isi sekarang.
    for (const k of b.kunjungan) k.kunjungan.posyandu_id = b.posyandu_id
  }

  // Akun penanda validasi: tidak bisa masuk (aktif=false, sandi acak).
  const idPengguna = uuidDari('pengguna:impor_eppgbm')
  const sandiAcak = crypto.randomBytes(48).toString('base64url')
  await satu(
    `INSERT INTO pengguna
       (id, nama_pengguna, nama_lengkap, hash_kata_sandi, peran, posyandu_id, aktif,
        harus_ganti_sandi, id_perangkat)
     VALUES ($1, 'impor_eppgbm', 'Impor e-PPGBM', $2, 'nakes', NULL, FALSE, FALSE, $3)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    [idPengguna, `!impor-${sandiAcak}`, PENANDA],
  )
  const sekarang = new Date().toISOString()
  const waktuData = (tanggal) => `${tanggal}T00:00:00Z`

  await transaksi(async (klien) => {
    const q = (teks, nilai) => klien.query(teks, nilai)
    for (const b of anak) {
      const idWali = uuidDari(`wali:${b.id}`)
      await q(
        `INSERT INTO orang_tua
           (id, nama_lengkap, rt_rw, terjadi_pada, versi, id_perangkat)
         VALUES ($1, $2, $3, $4, 1, $5)
         ON CONFLICT (id) DO UPDATE SET
           nama_lengkap = EXCLUDED.nama_lengkap, rt_rw = EXCLUDED.rt_rw,
           dihapus_pada = NULL, diperbarui_pada = now()`,
        [idWali, b.ortu ?? 'Wali belum tercatat', b.rt_rw, sekarang, PENANDA],
      )
      await q(
        `INSERT INTO balita
           (id, posyandu_id, nama_lengkap, nik, jenis_kelamin, tanggal_lahir,
            nama_ibu_kandung, berat_lahir_kg, panjang_lahir_cm, aktif,
            terjadi_pada, versi, id_perangkat)
         VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, TRUE, $9, 1, $10)
         ON CONFLICT (id) DO UPDATE SET
           posyandu_id = EXCLUDED.posyandu_id, nama_lengkap = EXCLUDED.nama_lengkap,
           nik = EXCLUDED.nik, jenis_kelamin = EXCLUDED.jenis_kelamin,
           tanggal_lahir = EXCLUDED.tanggal_lahir, berat_lahir_kg = EXCLUDED.berat_lahir_kg,
           panjang_lahir_cm = EXCLUDED.panjang_lahir_cm, aktif = TRUE,
           dihapus_pada = NULL, diperbarui_pada = now()`,
        [
          b.id, b.posyandu_id, b.nama_lengkap, b.nik ? enkripsi(b.nik) : null,
          b.jenis_kelamin, b.tanggal_lahir, b.berat_lahir_kg, b.panjang_lahir_cm,
          sekarang, PENANDA,
        ],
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
      for (const k of b.kunjungan) {
        await q(
          `INSERT INTO kunjungan
             (id, balita_id, posyandu_id, tanggal_kunjungan, usia_bulan,
              status_kehadiran, catatan, kpsp, kelas_ibu_balita, mbg,
              divalidasi_oleh, divalidasi_pada, terjadi_pada, versi, id_perangkat)
           VALUES ($1, $2, $3, $4, $5, 'hadir', NULL, $6, $7, $8, $9, $10, $11, 1, $12)
           ON CONFLICT (id) DO UPDATE SET
             usia_bulan = EXCLUDED.usia_bulan, kpsp = EXCLUDED.kpsp,
             kelas_ibu_balita = EXCLUDED.kelas_ibu_balita, mbg = EXCLUDED.mbg,
             divalidasi_oleh = EXCLUDED.divalidasi_oleh,
             divalidasi_pada = EXCLUDED.divalidasi_pada,
             dihapus_pada = NULL, diperbarui_pada = now()`,
          [
            k.kunjungan.id, k.kunjungan.balita_id, k.kunjungan.posyandu_id,
            k.kunjungan.tanggal_kunjungan, k.kunjungan.usia_bulan, k.kunjungan.kpsp,
            k.kunjungan.kelas_ibu_balita, k.kunjungan.mbg, idPengguna, sekarang,
            waktuData(k.kunjungan.tanggal_kunjungan), PENANDA,
          ],
        )
        const u = k.pengukuran
        await q(
          `INSERT INTO pengukuran
             (id, kunjungan_id, berat_kg, tinggi_cm, lingkar_kepala_cm,
              lingkar_lengan_atas_cm, cara_ukur_tinggi, z_berat_umur, z_tinggi_umur,
              z_berat_tinggi, status_gizi, status_bb_u, status_tb_u, status_bb_tb,
              naik_berat_badan, sumber_z, sumber_status, persen_median,
              terjadi_pada, versi, id_perangkat)
           VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8, $9, NULL, $10, $11, $12,
                   $13, 'e-PPGBM', 'e-PPGBM', NULL, $14, 1, $15)
           ON CONFLICT (id) DO UPDATE SET
             berat_kg = EXCLUDED.berat_kg, tinggi_cm = EXCLUDED.tinggi_cm,
             lingkar_lengan_atas_cm = EXCLUDED.lingkar_lengan_atas_cm,
             cara_ukur_tinggi = EXCLUDED.cara_ukur_tinggi,
             z_berat_umur = EXCLUDED.z_berat_umur, z_tinggi_umur = EXCLUDED.z_tinggi_umur,
             z_berat_tinggi = EXCLUDED.z_berat_tinggi,
             status_bb_u = EXCLUDED.status_bb_u, status_tb_u = EXCLUDED.status_tb_u,
             status_bb_tb = EXCLUDED.status_bb_tb,
             naik_berat_badan = EXCLUDED.naik_berat_badan,
             dihapus_pada = NULL, diperbarui_pada = now()`,
          [
            u.id, u.kunjungan_id, u.berat_kg, u.tinggi_cm, u.lingkar_lengan_atas_cm,
            u.cara_ukur_tinggi, u.z_berat_umur, u.z_tinggi_umur, u.z_berat_tinggi,
            u.status_bb_u, u.status_tb_u, u.status_bb_tb, u.naik_berat_badan,
            waktuData(k.kunjungan.tanggal_kunjungan), PENANDA,
          ],
        )
      }
    }
    // Satu jejak audit untuk seluruh impor, bukan 600 baris log.
    await q(
      `INSERT INTO log_audit
         (id, pengguna_id, id_perangkat, nama_tabel, id_baris, aksi,
          nilai_lama, nilai_baru, alamat_ip, terjadi_pada, diterima_pada)
       VALUES (gen_random_uuid(), $1, $2, 'impor_eppgbm', $3, 'buat',
               NULL, $4, NULL, now(), now())`,
      [
        idPengguna, PENANDA, uuidDari('impor:eppgbm'),
        JSON.stringify({
          berkas: [path.basename(opsi.okt), path.basename(opsi.nov)],
          balita: anak.length, kunjungan: jumlahKunjungan, peringatan: peringatan.length,
        }),
      ],
    )
  }, { batasWaktuMs: 0 })

  console.log(`\nSelesai: ${anak.length} balita, ${jumlahKunjungan} kunjungan, ` +
    `${posyandu.length} Posyandu. Semua kunjungan ditandai divalidasi oleh akun "Impor e-PPGBM".`)
  console.log('Buang lagi dengan: npm run impor:eppgbm -- --hapus')
}

async function hapusImpor() {
  const hasil = await transaksi(async (klien) => {
    const q = async (teks) => (await klien.query(teks)).rowCount
    const sekarang = new Date().toISOString()
    const ukur = await q(
      `UPDATE pengukuran SET dihapus_pada = '${sekarang}', diperbarui_pada = now()
       WHERE id_perangkat = '${PENANDA}' AND dihapus_pada IS NULL`,
    )
    const kunjungan = await q(
      `UPDATE kunjungan SET dihapus_pada = '${sekarang}', diperbarui_pada = now()
       WHERE id_perangkat = '${PENANDA}' AND dihapus_pada IS NULL`,
    )
    const relasi = await q(
      `UPDATE balita_orang_tua SET dihapus_pada = '${sekarang}', diperbarui_pada = now()
       WHERE id_perangkat = '${PENANDA}' AND dihapus_pada IS NULL`,
    )
    const wali = await q(
      `UPDATE orang_tua SET dihapus_pada = '${sekarang}', diperbarui_pada = now()
       WHERE id_perangkat = '${PENANDA}' AND dihapus_pada IS NULL`,
    )
    const balita = await q(
      `UPDATE balita SET dihapus_pada = '${sekarang}', diperbarui_pada = now()
       WHERE id_perangkat = '${PENANDA}' AND dihapus_pada IS NULL`,
    )
    return { balita, wali, relasi, kunjungan, ukur }
  }, { batasWaktuMs: 0 })
  console.log('Hasil impor ditandai terhapus (bisa diimpor ulang):', hasil)
}

async function utama() {
  muat()
  const opsi = argumen(process.argv.slice(2))
  if (opsi.hapus) {
    await hapusImpor()
    process.exit(0)
  }
  for (const berkas of [opsi.okt, opsi.nov]) {
    if (!fs.existsSync(berkas)) {
      console.error(`Berkas tidak ditemukan: ${berkas}`)
      process.exit(2)
    }
  }
  await impor(opsi)
  process.exit(0)
}

utama().catch((salah) => {
  console.error('Impor gagal:', salah.message)
  process.exit(1)
})
