import { useEffect, useRef, useState } from 'react'
import {
  buatBalita,
  daftarBalita,
  daftarPosyandu,
  detailBalita,
  hapusBalita,
  imporBerkas,
  ubahBalita,
  unduhContohImpor,
} from '../jaringan/api.js'
import { batasTanggalLahir, tanggalHariIni, rincianUsia, usiaDiterima } from '../logika/waktu.js'
import { labelStatus } from '../logika/rentang.js'
import { namaBesar } from '../logika/nama.js'
import Ikon from './Ikon.jsx'
import { Modal, Kosong, KotakCari, KendaliHalaman, UKURAN_HALAMAN, Layar } from './Bersama.jsx'
const KOSONG = {
  nama_lengkap: '',
  jenis_kelamin: 'perempuan',
  tanggal_lahir: '',
  nik: '',
  berat_lahir_kg: '',
  panjang_lahir_cm: '',
  wali_nama: '',
  hubungan: 'ibu_kandung',
  nomor_kontak: '',
  rt_rw: '',
  alamat: '',
}

const LABEL_KELAMIN = { perempuan: 'Perempuan', 'laki-laki': 'Laki-laki' }

const LABEL_COCOK = {
  baru: 'Balita baru',
  nik: 'Cocok NIK',
  nama: 'Cocok nama + lahir',
  mirip: 'Nama mirip + lahir',
}

/** Rincian 28 kolom e-PPGBM (sesuai KETENGER NOV.xlsx) untuk panduan di layar. */
const PANDUAN_KOLOM_IMPOR = [
  ['Nama', true, 'Nama lengkap balita', 'BUDI SANTOSO', 'Baris tanpa nama dilewati.'],
  ['JK', true, 'L / P (atau Laki-laki / Perempuan)', 'L', 'Huruf besar/kecil diterima.'],
  ['Tgl Lahir', true, 'Tanggal Excel, YYYY-MM-DD, atau DD/MM/YYYY', '2024-05-01', 'Usia saat ukur harus 0–84 bulan.'],
  ['Posyandu', true, 'Nama unit Posyandu', 'MUJI LESTARI I', 'Dibuat otomatis bila belum terdaftar.'],
  ['Tanggal Pengukuran', true, 'Tanggal Excel, YYYY-MM-DD, atau DD/MM/YYYY', '2026-11-11', 'Tanggal sama memperbarui kunjungan lama.'],
  ['Berat', true, 'Angka kg (1–40) atau gram (> 100)', '12.8 / 9915', 'Gram (mis. 9915) otomatis dikonversi ke 9,92 kg.'],
  ['No', false, 'Nomor urut', '1', 'Boleh kosong.'],
  ['NIK', false, '16 digit angka', '3302000105240001', 'Kunci pencocokan utama; disimpan terenkripsi.'],
  ['BB Lahir', false, 'kg (0,3–40) atau gram (> 100)', '3.2 / 3245', 'Berat badan saat lahir.'],
  ['TB Lahir', false, 'cm (25–70)', '49', 'Panjang badan saat lahir.'],
  ['Nama Ortu', false, 'Nama orang tua / wali', 'SITI AMINAH', 'Disimpan sebagai wali utama bila belum ada.'],
  ['Desa/Kel', false, 'Nama desa / kelurahan', 'KETENGER', 'Dipakai bila Posyandu baru dibuat otomatis.'],
  ['RT', false, 'Angka 1–30', '7', 'Digabung dengan RW menjadi RT/RW (mis. 7/2).'],
  ['RW', false, 'Angka 1–30', '2', 'Digabung dengan RT menjadi RT/RW.'],
  ['Usia Saat Ukur', false, 'Teks e-PPGBM', '2 Tahun - 6 Bulan - 10 Hari', 'Informatif; usia dihitung otomatis dari tanggal.'],
  ['Tinggi', false, 'cm (30–130)', '89.5', 'Koma maupun titik desimal diterima.'],
  ['Cara Ukur', false, 'Berdiri / Terlentang', 'Berdiri', 'Koreksi ±0,7 cm otomatis bila tak sesuai usia.'],
  ['LiLA', false, 'cm (8–30)', '15.2', 'Nilai 0 atau di luar 8–30 cm dikosongkan.'],
  ['BB/U & ZS BB/U', false, 'Normal/Kurang/Sangat Kurang/Risiko Lebih & angka', 'Normal / -0.45', 'Dihitung WHO 2006 otomatis bila kosong.'],
  ['TB/U & ZS TB/U', false, 'Normal/Pendek/Sangat Pendek & angka', 'Normal / -0.58', 'Dihitung WHO 2006 otomatis bila kosong.'],
  ['BB/TB & ZS BB/TB', false, 'Gizi Baik/Kurang/Buruk/Lebih/Obesitas & angka', 'Gizi Baik / 0.05', 'Dihitung WHO 2006 otomatis bila kosong.'],
  ['Naik Berat Badan', false, 'T / N / B', 'T', 'Dihitung dari kunjungan sebelumnya bila kosong.'],
  ['KPSP', false, 'Sesuai / Meragukan / Penyimpangan / -', 'Sesuai', '"-" menandakan belum diperiksa.'],
  ['Kelas Ibu Balita', false, 'Ya / Tidak / -', 'Ya', '"-" menandakan belum dicatat.'],
  ['MBG', false, 'Ya / Tidak / -', 'Ya', 'Makan Bergizi Gratis ("-" = belum dicatat).'],
]

/** Pesan galat impor yang bisa ditindaklanjuti, bukan "kesalahan server". */
function pesanImpor(salah) {
  if (salah?.data?.kurang?.length) {
    return `Kolom wajib belum ada di berkas: ${salah.data.kurang.join(', ')}. Unduh contoh format di bawah sebagai acuan.`
  }
  if (salah?.rincian === 'kolom_tidak_lengkap') {
    return 'Kolom wajib tidak lengkap. Diperlukan: Nama, JK, Tgl Lahir, Posyandu, Tanggal Pengukuran, Berat.'
  }
  if (salah?.rincian === 'berkas_kosong') return 'Berkas kosong.'
  if (salah?.rincian === 'tidak_ada_baris') return 'Tidak ada baris data balita yang bisa dibaca.'
  if (salah?.rincian === 'impor_bentrok_unik') return 'Ada baris yang bentrok dengan data lama. Periksa NIK atau tanggal.'
  return salah?.rincian ?? 'Impor gagal. Periksa format berkas lalu coba lagi.'
}

/** Kelola data balita terdaftar (Admin) atau pantau perkembangan balita (Nakes). */
export default function KelolaBalita({ sesi, saatRiwayat }) {
  const admin = sesi?.pengguna?.peran === 'admin_desa'
  const [daftar, setDaftar] = useState([])
  const [cari, setCari] = useState('')
  const [isi, setIsi] = useState(KOSONG)
  const [galat, setGalat] = useState(null)
  const [pesan, setPesan] = useState(null)
  const [memuat, setMemuat] = useState(true)
  const [menyimpan, setMenyimpan] = useState(false)
  const [sunting, setSunting] = useState(null)
  const [konfirm, setKonfirm] = useState(null)
  const [posyandu, setPosyandu] = useState([])
  const [posyanduId, setPosyanduId] = useState('')
  const [filterPosyanduId, setFilterPosyanduId] = useState('')
  const [total, setTotal] = useState(0)
  const [halaman, setHalaman] = useState(0)
  const [memuatLagi, setMemuatLagi] = useState(false)
  const [berkasImpor, setBerkasImpor] = useState(null)
  const [pratinjauImpor, setPratinjauImpor] = useState(null)
  const [statusImpor, setStatusImpor] = useState(null)
  const [hasilImpor, setHasilImpor] = useState(null)
  const [galatImpor, setGalatImpor] = useState(null)
  const [mengunduhContoh, setMengunduhContoh] = useState(null)
  const [seretAktif, setSeretAktif] = useState(false)
  const inputImporRef = useRef(null)
  const memprosesImpor = statusImpor !== null
  // Penjaga urutan: pencarian memakai debounce 300 ms, jadi respons lama bisa
  // datang setelah respons baru dan menimpa tabel dengan hasil kueri lain.
  const urutanMuat = useRef(0)


  const sudahMuatAwal = useRef(false)
  const namaPosyandu = Object.fromEntries(posyandu.map((p) => [p.id, p.nama]))

  async function muatPosyandu() {
    try {
      const hasil = await daftarPosyandu()
      setPosyandu(hasil.posyandu)
      // Isi pilihan formulir Balita baru otomatis bila hanya ada satu Posyandu.
      if (hasil.posyandu.length === 1) {
        setPosyanduId((lama) => lama || hasil.posyandu[0].id)
      }
    } catch {
      // pilihan tetap kosong bila server tidak terjangkau
    }
  }

  /**
   * Pencarian dilakukan di server, bukan dengan menyaring 500 baris yang
   * kebetulan sudah dimuat. Tanpa `posyandu_id`, server mengembalikan seluruh
   * balita se-desa sehingga daftar langsung tampil tanpa memilih Posyandu dulu.
   */
  async function muat(kunci = cari, h = halaman, posId = filterPosyanduId) {
    const urutan = ++urutanMuat.current
    setMemuat(true)
    try {
      const hasil = await daftarBalita({
        aktif: false,
        batas: UKURAN_HALAMAN,
        offset: h * UKURAN_HALAMAN,
        q: kunci.trim(),
        posyandu_id: posId,
      })
      // Abaikan jawaban yang sudah kedaluwarsa.
      if (urutan !== urutanMuat.current) return
      setDaftar(hasil.balita)
      setTotal(hasil.total ?? hasil.balita.length)
      setGalat(null)
    } catch {
      if (urutan !== urutanMuat.current) return
      setGalat('Daftar balita butuh koneksi ke server.')
    } finally {
      if (urutan === urutanMuat.current) setMemuat(false)
    }
  }

  useEffect(() => {
    setHalaman(0)
    muatPosyandu()
    muat('', 0, '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!sudahMuatAwal.current) {
      sudahMuatAwal.current = true
      return
    }
    const jeda = setTimeout(() => { setHalaman(0); muat(cari, 0, filterPosyanduId) }, cari ? 300 : 0)
    return () => clearTimeout(jeda)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cari, filterPosyanduId])

  function angkaDesimal(nilai) {
    if (nilai == null) return ''
    return String(nilai).trim().replace(',', '.')
  }

  function muatanDariForm() {
    return {
      posyandu_id: posyanduId,
      nama_lengkap: isi.nama_lengkap.trim(),
      jenis_kelamin: isi.jenis_kelamin,
      tanggal_lahir: isi.tanggal_lahir,
      nik: isi.nik.trim(),
      berat_lahir_kg: angkaDesimal(isi.berat_lahir_kg),
      panjang_lahir_cm: angkaDesimal(isi.panjang_lahir_cm),
      aktif: true,
      wali: {
        nama_lengkap: isi.wali_nama,
        hubungan: isi.hubungan,
        nomor_kontak: isi.nomor_kontak,
        rt_rw: isi.rt_rw,
        alamat: isi.alamat,
      },
    }
  }

  async function tambah(peristiwa) {
    peristiwa.preventDefault()
    setGalat(null)
    setPesan(null)
    if (!posyanduId) {
      setGalat('Pilih Posyandu lebih dulu.')
      return
    }
    if (!usiaDiterima(isi.tanggal_lahir)) {
      setGalat('Usia balita harus antara 0 hari dan 7 tahun (84 bulan).')
      return
    }
    setMenyimpan(true)
    try {
      await buatBalita(muatanDariForm())
      setIsi(KOSONG)
      setPesan('Balita terdaftar.')
      const targetPos = filterPosyanduId ? posyanduId : ''
      if (filterPosyanduId && filterPosyanduId !== posyanduId) setFilterPosyanduId(posyanduId)
      // Daftar dimuat dari offset 0, jadi nomor halaman harus ikut kembali;
      // tanpa ini label pager menunjuk halaman lama.
      setHalaman(0)
      await muat(cari, 0, targetPos)
    } catch (salah) {
      setGalat(salah.rincian ?? 'Gagal mendaftarkan balita.')
    } finally {
      setMenyimpan(false)
    }
  }

  async function bukaSunting(b) {
    const utama = b.wali?.[0]
    setGalat(null)
    setSunting({
      ...b,
      nik: b.nik ?? '',
      nik_awal: b.nik ?? '',
      berat_lahir_kg: b.berat_lahir_kg ?? '',
      panjang_lahir_cm: b.panjang_lahir_cm ?? '',
      wali_nama: utama?.nama_lengkap ?? b.nama_ibu_kandung ?? '',
      hubungan: utama?.hubungan ?? 'ibu_kandung',
      nomor_kontak: utama?.nomor_kontak ?? '',
      rt_rw: utama?.rt_rw ?? '',
      alamat: utama?.alamat ?? '',
    })
    // Daftar bisa berasal dari respons lama yang belum memuat NIK (mis. server
    // baru dimulai ulang). Ambil detail sekali agar field tidak kosong.
    if (b.nik) return
    try {
      const rinci = await detailBalita(b.id)
      setSunting((kini) => (
        kini?.id === b.id
          ? {
              ...kini,
              nik: rinci.nik ?? '',
              nik_awal: rinci.nik ?? '',
              berat_lahir_kg: rinci.berat_lahir_kg ?? kini.berat_lahir_kg ?? '',
              panjang_lahir_cm: rinci.panjang_lahir_cm ?? kini.panjang_lahir_cm ?? '',
            }
          : kini
      ))
    } catch {
      // Biarkan kosong; validasi simpan akan menjaga NIK sesuai rekam asal.
    }
  }

  async function simpanSunting(peristiwa) {
    peristiwa.preventDefault()
    setGalat(null)
    setPesan(null)
    if (!usiaDiterima(sunting.tanggal_lahir)) {
      setGalat('Usia balita harus antara 0 hari dan 7 tahun (84 bulan).')
      return
    }
    if (!sunting.posyandu_id) {
      setGalat('Pilih Posyandu lebih dulu.')
      return
    }
    const nikBaru = String(sunting.nik ?? '').trim()
    const nikAwal = String(sunting.nik_awal ?? '').trim()
    const nikLama10 = /^\d{10}$/.test(nikAwal) && nikBaru === nikAwal
    const nikKosongLama = !nikAwal && !nikBaru
    if (!/^\d{16}$/.test(nikBaru) && !nikLama10 && !nikKosongLama) {
      setGalat(
        /^\d{10}$/.test(nikAwal)
          ? 'NIK harus 16 digit angka (atau biarkan NIK lama 10 digit tidak diubah).'
          : 'NIK balita wajib 16 digit angka.',
      )
      return
    }
    setMenyimpan(true)
    try {
      const muatan = {
        posyandu_id: sunting.posyandu_id,
        nama_lengkap: sunting.nama_lengkap.trim(),
        jenis_kelamin: sunting.jenis_kelamin,
        tanggal_lahir: sunting.tanggal_lahir,
        berat_lahir_kg: angkaDesimal(sunting.berat_lahir_kg),
        panjang_lahir_cm: angkaDesimal(sunting.panjang_lahir_cm),
        aktif: sunting.aktif,
        wali: {
          nama_lengkap: sunting.wali_nama,
          hubungan: sunting.hubungan,
          nomor_kontak: sunting.nomor_kontak,
          rt_rw: sunting.rt_rw,
          alamat: sunting.alamat,
        },
      }
      // Jangan kirim `nik` kosong bila rekam lama memang belum punya NIK.
      if (!nikKosongLama) muatan.nik = nikBaru
      await ubahBalita(sunting.id, muatan)
      setPesan(`Data ${namaBesar(sunting.nama_lengkap)} diperbarui.`)
      const targetPos = filterPosyanduId ? sunting.posyandu_id : ''
      if (filterPosyanduId && filterPosyanduId !== sunting.posyandu_id) {
        setFilterPosyanduId(sunting.posyandu_id)
      }
      setSunting(null)
      setHalaman(0)
      await muat(cari, 0, targetPos)
    } catch (salah) {
      setGalat(salah.rincian ?? 'Gagal menyimpan perubahan.')
    } finally {
      setMenyimpan(false)
    }
  }

  async function pakaiNonaktif(balita) {
    setGalat(null)
    setPesan(null)
    try {
      await ubahBalita(balita.id, { aktif: false })
      setPesan(`${namaBesar(balita.nama_lengkap)} dinonaktifkan.`)
      setKonfirm(null)
      await muat()
    } catch (salah) {
      setGalat(salah.rincian ?? 'Gagal menonaktifkan.')
    }
  }

  async function hapus(balita) {
    setGalat(null)
    setPesan(null)
    try {
      await hapusBalita(balita.id)
      setPesan(`${namaBesar(balita.nama_lengkap)} dihapus.`)
      setKonfirm(null)
      await muat()
    } catch (salah) {
      setGalat(salah.rincian ?? 'Gagal menghapus.')
      setKonfirm(null)
    }
  }

  function resetInputImpor() {
    if (inputImporRef.current) inputImporRef.current.value = ''
  }

  async function pilihBerkasImpor(berkas) {
    setBerkasImpor(berkas ?? null)
    setPratinjauImpor(null)
    setHasilImpor(null)
    setGalatImpor(null)
    if (!berkas) {
      resetInputImpor()
      return
    }
    if (!/\.(xlsx|xls|csv)$/i.test(berkas.name)) {
      setBerkasImpor(null)
      resetInputImpor()
      setGalatImpor('Format berkas harus .xlsx, .xls, atau .csv.')
      return
    }
    if (berkas.size > 16 * 1024 * 1024) {
      setBerkasImpor(null)
      resetInputImpor()
      setGalatImpor('Berkas terlalu besar (maksimal 16 MB).')
      return
    }
    setStatusImpor('pratinjau')
    try {
      setPratinjauImpor(await imporBerkas(berkas, { pratinjau: true }))
    } catch (salah) {
      setBerkasImpor(null)
      resetInputImpor()
      setGalatImpor(pesanImpor(salah))
    } finally {
      setStatusImpor(null)
    }
  }

  async function jalankanImpor() {
    if (!berkasImpor) return
    setGalatImpor(null)
    setStatusImpor('simpan')
    try {
      const hasil = await imporBerkas(berkasImpor)
      setHasilImpor(hasil)
      setPratinjauImpor(null)
      setBerkasImpor(null)
      resetInputImpor()
      setPesan(
        `Impor selesai: ${hasil.kunjungan} kunjungan diproses (${hasil.balita} balita baru, ${hasil.balita_lama} balita diperbarui).`,
      )
      setHalaman(0)
      await muatPosyandu()
      await muat(cari, 0, filterPosyanduId)
    } catch (salah) {
      setGalatImpor(pesanImpor(salah))
    } finally {
      setStatusImpor(null)
    }
  }

  async function unduhContoh(format) {
    setGalatImpor(null)
    setMengunduhContoh(format)
    try {
      const blob = await unduhContohImpor(format)
      const url = URL.createObjectURL(blob)
      const tautan = document.createElement('a')
      tautan.href = url
      tautan.download = `contoh-impor-eppgbm.${format}`
      document.body.appendChild(tautan)
      tautan.click()
      tautan.remove()
      URL.revokeObjectURL(url)
    } catch (salah) {
      setGalatImpor(salah?.rincian ?? 'Gagal mengunduh berkas contoh format.')
    } finally {
      setMengunduhContoh(null)
    }
  }

  return (
    <Layar>
      <div className="kepala-layar mb-4 flex items-start justify-between gap-4">
        <div>
          <h1>Data balita</h1>
          <p className="mt-1 mb-0 text-isi text-teks-redup">
            {admin
              ? 'Daftar, sunting, dan hapus balita terdaftar di Posyandu ini.'
              : 'Pantau perkembangan balita seluruh Posyandu dan unduh rekap tahunan dalam format PDF.'}
          </p>
        </div>
        <button type="button" className="sekunder" onClick={() => muat()}>
          <Ikon nama="sinkron" ukuran={18} />
          Muat ulang
        </button>
      </div>

      {galat && (
        <div className="mb-3 flex items-start gap-2 rounded-kecil border px-3 py-3 text-isi font-semibold leading-snug border-merah-100 bg-merah-100 text-merah-800" role="alert">
          <Ikon nama="peringatan" ukuran={19} />
          <span>{galat}</span>
        </div>
      )}
      {pesan && (
        <div className="mb-3 flex items-start gap-2 rounded-kecil border px-3 py-3 text-isi font-semibold leading-snug border-hijau-100 bg-hijau-100 text-hijau-800" role="status">
          <Ikon nama="cek" ukuran={19} />
          <span>{pesan}</span>
        </div>
      )}

      {admin && (
        <>
      <form className="kartu" onSubmit={tambah}>
        <div className="kepala-akun mb-5 flex items-center gap-3 max-sempit:mb-4">
          <span className="grid size-[42px] shrink-0 place-items-center rounded-kecil border border-biru-100 bg-biru-50 text-biru-700 max-sempit:size-[38px]">
            <Ikon nama="tambah" ukuran={20} />
          </span>
          <div>
            <h2 className="m-0 leading-tight">Balita baru</h2>
            <p className="mt-1 mb-0 text-padat text-teks-redup">Daftarkan balita baru ke dalam pencatatan Posyandu.</p>
          </div>
        </div>

        <div className="mb-3 flex items-center gap-2 text-2xs font-bold uppercase tracking-[0.075em] text-aksen-biru-ink">
          <Ikon nama="anak" ukuran={15} />
          <span id="judul-identitas-balita">Identitas Balita</span>
        </div>
        <div className="grid grid-cols-2 items-start gap-x-4 gap-y-4 form-satu-kolom" aria-labelledby="judul-identitas-balita">
          <div className="bidang flex flex-col">
            <label htmlFor="b-posyandu">
              <span>Posyandu</span>
              <span className="wajib" aria-hidden="true">*</span>
            </label>
            <select
              id="b-posyandu"
              value={posyanduId}
              onChange={(e) => setPosyanduId(e.target.value)}
              required
            >
              <option value="">(Pilih Posyandu)</option>
              {posyandu.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama}
                </option>
              ))}
            </select>
          </div>

          <div className="bidang flex flex-col">
            <label htmlFor="b-nama">
              <span>Nama lengkap balita</span>
              <span className="wajib" aria-hidden="true">*</span>
            </label>
            <input
              id="b-nama"
                name="nama_lengkap"

              autoComplete="off"
              placeholder="cth. Muhammad Rizki"
              value={isi.nama_lengkap}
              onChange={(e) => setIsi({ ...isi, nama_lengkap: e.target.value })}
              required
            />
          </div>

          <div className="bidang flex flex-col">
            <label htmlFor="b-lahir">
              <span>Tanggal lahir</span>
              <span className="wajib" aria-hidden="true">*</span>
            </label>
            <input
              id="b-lahir"
                name="tanggal_lahir"

              type="date"
              max={tanggalHariIni()}
              min={batasTanggalLahir()}
              value={isi.tanggal_lahir}
              onChange={(e) => setIsi({ ...isi, tanggal_lahir: e.target.value })}
              required
            />
            <p className="petunjuk mt-1">Maksimal 7 tahun (84 bulan).</p>
          </div>

          <div className="bidang flex flex-col">
            <label htmlFor="b-kelamin">
              <span>Jenis kelamin</span>
              <span className="wajib" aria-hidden="true">*</span>
            </label>
            <select
              id="b-kelamin"
              value={isi.jenis_kelamin}
              onChange={(e) => setIsi({ ...isi, jenis_kelamin: e.target.value })}
            >
              <option value="perempuan">Perempuan</option>
              <option value="laki-laki">Laki-laki</option>
            </select>
          </div>

          <div className="bidang flex flex-col">
            <label htmlFor="b-bb-lahir">
              <span>Berat (kg)</span>
              <span className="text-padat text-teks-samar">(opsional)</span>
            </label>
            <input
              id="b-bb-lahir"
              name="berat_lahir_kg"
              inputMode="decimal"
              autoComplete="off"
              placeholder="cth. 3.1"
              value={isi.berat_lahir_kg}
              onChange={(e) => setIsi({ ...isi, berat_lahir_kg: e.target.value })}
            />
          </div>

          <div className="bidang flex flex-col">
            <label htmlFor="b-tb-lahir">
              <span>Panjang (cm)</span>
              <span className="text-padat text-teks-samar">(opsional)</span>
            </label>
            <input
              id="b-tb-lahir"
              name="panjang_lahir_cm"
              inputMode="decimal"
              autoComplete="off"
              placeholder="cth. 49"
              value={isi.panjang_lahir_cm}
              onChange={(e) => setIsi({ ...isi, panjang_lahir_cm: e.target.value })}
            />
          </div>

          <div className="bidang col-span-2 flex flex-col max-sempit:col-span-1">
            <label htmlFor="b-nik">
              <span>NIK balita</span>
              <span className="wajib" aria-hidden="true">*</span>
            </label>
            <input
              id="b-nik"
              name="nik"
              inputMode="numeric"
              pattern="\d{16}"
              maxLength={16}
              autoComplete="off"
              placeholder="16 digit angka sesuai KK/KIA"
              value={isi.nik}
              onChange={(e) => setIsi({ ...isi, nik: e.target.value.replace(/\D/g, '') })}
              aria-describedby="b-nik-bantuan"
              required
            />
            <p id="b-nik-bantuan" className="petunjuk mt-1">Wajib untuk membedakan nama balita kembar.</p>
          </div>

          <section aria-labelledby="judul-wali" className="col-span-2 border-t border-garis pt-5 max-sempit:col-span-1">
            <div className="mb-3 flex items-center gap-2 text-2xs font-bold uppercase tracking-[0.075em] text-aksen-biru-ink">
              <Ikon nama="balita" ukuran={15} />
              <span id="judul-wali">Data Orang Tua / Wali</span>
            </div>
            <div className="grid grid-cols-2 items-start gap-x-4 gap-y-4 form-satu-kolom">
              <div className="bidang flex flex-col">
                <label htmlFor="b-wali">
                  <span>Nama wali</span>
                  <span className="wajib" aria-hidden="true">*</span>
                </label>
                <input
                  id="b-wali"
                  name="nama_wali"
                  autoComplete="off"
                  placeholder="cth. Maryani"
                  value={isi.wali_nama}
                  onChange={(e) => setIsi({ ...isi, wali_nama: e.target.value })}
                  required
                />
              </div>
              <div className="bidang flex flex-col">
                <label htmlFor="b-hubungan">
                  <span>Hubungan dengan balita</span>
                  <span className="wajib" aria-hidden="true">*</span>
                </label>
                <select
                  id="b-hubungan"
                  value={isi.hubungan}
                  onChange={(e) => setIsi({ ...isi, hubungan: e.target.value })}
                >
                  <option value="ibu_kandung">Ibu kandung</option>
                  <option value="ayah_kandung">Ayah kandung</option>
                  <option value="wali">Wali</option>
                </select>
              </div>
              <div className="bidang flex flex-col">
                <label htmlFor="b-kontak">
                  <span>Nomor kontak (HP/WA)</span>
                  <span className="text-padat text-teks-samar">(opsional)</span>
                </label>
                <input
                  id="b-kontak"
                  name="kontak_wali"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="cth. 08123456789"
                  value={isi.nomor_kontak}
                  onChange={(e) => setIsi({ ...isi, nomor_kontak: e.target.value })}
                />
              </div>
              <div className="bidang flex flex-col">
                <label htmlFor="b-rtrw">
                  <span>RT / RW</span>
                  <span className="text-padat text-teks-samar">(opsional)</span>
                </label>
                <input
                  id="b-rtrw"
                  name="rt_rw"
                  autoComplete="off"
                  placeholder="cth. 07/02"
                  value={isi.rt_rw}
                  onChange={(e) => setIsi({ ...isi, rt_rw: e.target.value })}
                />
              </div>
              <div className="bidang col-span-2 flex flex-col max-sempit:col-span-1">
                <label htmlFor="b-alamat">
                  <span>Alamat domisili</span>
                  <span className="text-padat text-teks-samar">(opsional)</span>
                </label>
                <input
                  id="b-alamat"
                  name="alamat"
                  autoComplete="street-address"
                  placeholder="cth. Dusun Melati, Desa Ketenger"
                  value={isi.alamat}
                  onChange={(e) => setIsi({ ...isi, alamat: e.target.value })}
                />
              </div>
            </div>
          </section>

        </div>

        <div className="mt-4 flex justify-end gap-2 border-t border-garis pt-4 max-sempit:[&>button]:w-full">
          <button type="submit" disabled={menyimpan}>
            <Ikon nama="tambah" ukuran={18} />
            {menyimpan ? 'Menyimpan…' : 'Daftarkan balita'}
          </button>
        </div>
      </form>

      {sunting && (
        <Modal
          judul="Sunting Data Balita"
          subjudul={namaBesar(sunting.nama_lengkap)}
          onTutup={() => setSunting(null)}
        >
          <form onSubmit={simpanSunting} className="flex flex-col gap-5 overflow-y-auto p-4">
            <div className="flex flex-col gap-3">
              <div className="border-b border-garis pb-1.5 text-2xs font-bold uppercase tracking-[0.075em] text-aksen-biru-ink">Identitas Balita</div>
              <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
                <div className="bidang">
                  <label htmlFor="s-posyandu">
                    <span>Posyandu</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <select
                    id="s-posyandu"
                    value={sunting.posyandu_id ?? ''}
                    onChange={(e) => setSunting({ ...sunting, posyandu_id: e.target.value })}
                    required
                  >
                    <option value="">-- Pilih Posyandu --</option>
                    {posyandu.filter((p) => p.aktif).map((p) => (
                      <option key={p.id} value={p.id}>{p.nama}</option>
                    ))}
                  </select>
                </div>

                <div className="bidang">
                  <label htmlFor="s-nama">
                    <span>Nama lengkap</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="s-nama"
                name="nama_lengkap"

                    value={sunting.nama_lengkap}
                    onChange={(e) => setSunting({ ...sunting, nama_lengkap: e.target.value })}
                    required
                  />
                </div>

                <div className="bidang">
                  <label htmlFor="s-lahir">
                    <span>Tanggal lahir</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="s-lahir"
                name="tanggal_lahir"

                    type="date"
                    max={tanggalHariIni()}
                    min={batasTanggalLahir()}
                    value={sunting.tanggal_lahir}
                    onChange={(e) => setSunting({ ...sunting, tanggal_lahir: e.target.value })}
                    required
                  />
                </div>

                <div className="bidang">
                  <label htmlFor="s-kelamin">
                    <span>Jenis kelamin</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <select
                    id="s-kelamin"
                    value={sunting.jenis_kelamin}
                    onChange={(e) => setSunting({ ...sunting, jenis_kelamin: e.target.value })}
                  >
                    <option value="perempuan">Perempuan</option>
                    <option value="laki-laki">Laki-laki</option>
                  </select>
                </div>

                <div className="bidang">
                  <label htmlFor="s-bb-lahir">
                    <span>Berat (kg)</span>
                    <span className="text-padat text-teks-samar">(opsional)</span>
                  </label>
                  <input
                    id="s-bb-lahir"
                    name="berat_lahir_kg"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="cth. 3.1"
                    value={sunting.berat_lahir_kg ?? ''}
                    onChange={(e) => setSunting({ ...sunting, berat_lahir_kg: e.target.value })}
                  />
                </div>

                <div className="bidang">
                  <label htmlFor="s-tb-lahir">
                    <span>Panjang (cm)</span>
                    <span className="text-padat text-teks-samar">(opsional)</span>
                  </label>
                  <input
                    id="s-tb-lahir"
                    name="panjang_lahir_cm"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="cth. 49"
                    value={sunting.panjang_lahir_cm ?? ''}
                    onChange={(e) => setSunting({ ...sunting, panjang_lahir_cm: e.target.value })}
                  />
                </div>

                <div className="bidang">
                  <label htmlFor="s-nik">
                    <span>NIK balita</span>
                    {sunting.nik_awal ? (
                      <span className="wajib" aria-hidden="true">*</span>
                    ) : (
                      <span className="text-padat text-teks-samar">(opsional)</span>
                    )}
                  </label>
                  <input
                    id="s-nik"
                    name="nik"
                    inputMode="numeric"
                    pattern={/^\d{10}$/.test(sunting.nik_awal ?? '') ? '(\\d{16}|\\d{10})' : '\\d{16}'}
                    maxLength={16}
                    autoComplete="off"
                    placeholder="16 digit angka sesuai KK/KIA"
                    value={sunting.nik ?? ''}
                    onChange={(e) => setSunting({ ...sunting, nik: e.target.value.replace(/\D/g, '') })}
                    aria-describedby="s-nik-bantuan"
                    required={Boolean(sunting.nik_awal)}
                  />
                  <p id="s-nik-bantuan" className="petunjuk mt-1">
                    {/^\d{10}$/.test(sunting.nik_awal ?? '')
                      ? 'NIK rekam lama 10 digit. Lengkapi ke 16 digit bila tersedia, atau biarkan tetap untuk menyunting data lain.'
                      : sunting.nik
                        ? 'NIK tersimpan. Ubah bila perlu.'
                        : 'Belum tercatat; isi 16 digit sesuai KK/KIA bila sudah tersedia.'}
                  </p>
                </div>

              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="border-b border-garis pb-1.5 text-2xs font-bold uppercase tracking-[0.075em] text-aksen-biru-ink">Data Orang Tua / Wali</div>
              <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
                <div className="bidang">
                  <label htmlFor="s-wali">
                    <span>Nama wali</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="s-wali"
                    name="nama_wali"
                    autoComplete="off"
                    placeholder="cth. Maryani"
                    value={sunting.wali_nama ?? ''}
                    onChange={(e) => setSunting({ ...sunting, wali_nama: e.target.value })}
                    required
                  />
                </div>

                <div className="bidang">
                  <label htmlFor="s-hubungan">
                    <span>Hubungan dengan balita</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <select
                    id="s-hubungan"
                    value={sunting.hubungan ?? 'ibu_kandung'}
                    onChange={(e) => setSunting({ ...sunting, hubungan: e.target.value })}
                  >
                    <option value="ibu_kandung">Ibu kandung</option>
                    <option value="ayah_kandung">Ayah kandung</option>
                    <option value="wali">Wali</option>
                  </select>
                </div>

                <div className="bidang">
                  <label htmlFor="s-kontak">
                    <span>Nomor kontak (HP/WA)</span>
                    <span className="text-padat text-teks-samar">(opsional)</span>
                  </label>
                  <input
                    id="s-kontak"
                    name="kontak_wali"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="cth. 08123456789"
                    value={sunting.nomor_kontak ?? ''}
                    onChange={(e) => setSunting({ ...sunting, nomor_kontak: e.target.value })}
                  />
                </div>

                <div className="bidang">
                  <label htmlFor="s-rtrw">
                    <span>RT / RW</span>
                    <span className="text-padat text-teks-samar">(opsional)</span>
                  </label>
                  <input
                    id="s-rtrw"
                    name="rt_rw"
                    autoComplete="off"
                    placeholder="cth. 07/02"
                    value={sunting.rt_rw ?? ''}
                    onChange={(e) => setSunting({ ...sunting, rt_rw: e.target.value })}
                  />
                </div>

                <div className="bidang">
                  <label htmlFor="s-alamat">
                    <span>Alamat domisili</span>
                    <span className="text-padat text-teks-samar">(opsional)</span>
                  </label>
                  <input
                    id="s-alamat"
                    name="alamat"
                    autoComplete="street-address"
                    placeholder="cth. Dusun Melati, Desa Ketenger"
                    value={sunting.alamat ?? ''}
                    onChange={(e) => setSunting({ ...sunting, alamat: e.target.value })}
                  />
                </div>

                <div className="bidang">
                  <label htmlFor="s-status">Status balita</label>
                  <select
                    id="s-status"
                    value={sunting.aktif ? 'aktif' : 'nonaktif'}
                    onChange={(e) => setSunting({ ...sunting, aktif: e.target.value === 'aktif' })}
                  >
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>

              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-garis bg-biru-50 p-4 max-dialog:flex-col-reverse max-dialog:gap-2 max-dialog:[&>button]:w-full">
              <button type="button" className="sekunder" onClick={() => setSunting(null)}>
                Batal
              </button>
              <button type="submit" disabled={menyimpan}>
                <Ikon nama="simpan" ukuran={18} />
                <span>{menyimpan ? 'Menyimpan…' : 'Simpan perubahan'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Konfirmasi hapus. Sebelumnya disisipkan di dalam sel tabel sehingga
          baris membengkak dan kolom aksi melebar. */}
      {konfirm && (
        <Modal judul="Hapus balita?" subjudul={namaBesar(konfirm.nama_lengkap)} onTutup={() => setKonfirm(null)}>
          <div className="flex flex-col gap-4 p-4">
            <p className="m-0 text-isi leading-relaxed text-teks-redup">
              <strong>{namaBesar(konfirm.nama_lengkap)}</strong> tidak akan tampil lagi di daftar balita. Data
              tetap tersimpan sebagai arsip di server.
            </p>
            <div className="flex items-center justify-end gap-2 border-t border-garis bg-biru-50 p-4 max-dialog:flex-col-reverse max-dialog:gap-2 max-dialog:[&>button]:w-full">
              <button type="button" className="sekunder" onClick={() => setKonfirm(null)}>
                Batal
              </button>
              <button type="button" className="bahaya" onClick={() => hapus(konfirm)}>
                Ya, hapus
              </button>
            </div>
          </div>
        </Modal>
      )}

      <div className="kartu">
        <div className="kepala-akun mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-garis pb-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid size-[42px] shrink-0 place-items-center rounded-kecil border border-biru-100 bg-biru-50 text-biru-700 max-sempit:size-[38px]">
              <Ikon nama="unggah" ukuran={20} />
            </span>
            <div className="min-w-0">
              <h2 className="m-0 font-bold leading-tight">Impor dari Excel/CSV</h2>
              <p className="mt-1 mb-0 text-padat text-teks-redup">
                Unggah berkas e-PPGBM untuk menambah atau memperbarui data balita dan kunjungan bulanan sekaligus.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-mikro border border-biru-100 bg-biru-50 px-2.5 py-1 text-2xs font-semibold text-biru-800">
            Format e-PPGBM · 28 kolom
          </span>
        </div>

        <div className="grid gap-4 sempit:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {/* Kolom kiri: area unggah berkas (klik atau seret) */}
          <label
            onDragOver={(e) => {
              e.preventDefault()
              if (!memprosesImpor) setSeretAktif(true)
            }}
            onDragLeave={() => setSeretAktif(false)}
            onDrop={(e) => {
              e.preventDefault()
              setSeretAktif(false)
              if (memprosesImpor) return
              const berkas = e.dataTransfer?.files?.[0] ?? null
              if (berkas) pilihBerkasImpor(berkas)
            }}
            className={`group flex min-h-[11.5rem] cursor-pointer flex-col items-center justify-center rounded-sedang border-2 border-dashed px-5 py-6 text-center transition-[border-color,background-color,box-shadow] duration-200 ease-ui ${
              seretAktif
                ? 'border-biru-700 bg-biru-50 shadow-[0_0_0_3px_var(--color-biru-100)]'
                : 'border-garis-kuat bg-latar/60 hover:border-biru-700 hover:bg-biru-50/50'
            } ${memprosesImpor ? 'pointer-events-none opacity-60' : ''}`}
          >
            <span className="mb-3 grid size-11 place-items-center rounded-kecil border border-biru-100 bg-kartu text-biru-700 shadow-kontrol transition-transform duration-200 ease-ui group-hover:-translate-y-0.5">
              <Ikon nama="unggah" ukuran={20} />
            </span>
            <span className="text-isi font-semibold text-biru-950">
              {berkasImpor ? berkasImpor.name : 'Pilih atau seret berkas ke sini'}
            </span>
            <span className="mt-1 text-padat text-teks-redup">
              {berkasImpor
                ? `${Math.max(1, Math.round(berkasImpor.size / 1024))} KB · klik untuk mengganti berkas`
                : 'Mendukung .xlsx, .xls, dan .csv · maks 16 MB (5.000 baris)'}
            </span>
            <span className="mt-3.5 inline-flex items-center gap-1.5 rounded-kecil bg-biru-800 px-3.5 py-2 text-padat font-semibold text-kartu shadow-kontrol">
              <Ikon nama="unggah" ukuran={15} />
              {berkasImpor ? 'Ganti berkas' : 'Pilih berkas'}
            </span>
            <input
              ref={inputImporRef}
              type="file"
              className="sr-only"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              onChange={(e) => pilihBerkasImpor(e.target.files?.[0] ?? null)}
              disabled={memprosesImpor}
              aria-label="Pilih berkas Excel atau CSV untuk diimpor"
            />
          </label>

          {/* Kolom kanan: ringkasan format & unduh contoh */}
          <div className="flex flex-col justify-between gap-3.5 rounded-sedang border border-garis bg-latar px-4 py-4">
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-2xs font-bold uppercase tracking-[0.075em] text-aksen-biru-ink">
                <Ikon nama="info" ukuran={14} />
                <span>Contoh format &amp; kolom wajib</span>
              </div>
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {['Nama', 'JK', 'Tgl Lahir', 'Posyandu', 'Tanggal Pengukuran', 'Berat'].map((k) => (
                  <span
                    key={k}
                    className="inline-flex items-center rounded-mikro border border-garis bg-kartu px-2 py-0.5 font-mono text-2xs font-semibold text-biru-950"
                  >
                    {k}
                  </span>
                ))}
              </div>
              <ul className="m-0 list-disc space-y-1 pl-4 text-padat leading-snug text-teks-redup">
                <li>Ekspor e-PPGBM (28 kolom) bisa langsung diunggah tanpa diedit.</li>
                <li>Balita dicocokkan lewat NIK lalu nama + tanggal lahir tanpa menggandakan.</li>
                <li>Status BB/U, TB/U, BB/TB &amp; z-skor kosong otomatis dihitung WHO 2006.</li>
              </ul>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-garis pt-3">
              <button
                type="button"
                className="sekunder flex-1"
                onClick={() => unduhContoh('xlsx')}
                disabled={mengunduhContoh !== null}
              >
                <Ikon nama="unduh" ukuran={15} />
                {mengunduhContoh === 'xlsx' ? 'Menyiapkan…' : 'Contoh Excel (.xlsx)'}
              </button>
              <button
                type="button"
                className="sekunder flex-1"
                onClick={() => unduhContoh('csv')}
                disabled={mengunduhContoh !== null}
              >
                <Ikon nama="unduh" ukuran={15} />
                {mengunduhContoh === 'csv' ? 'Menyiapkan…' : 'Contoh CSV (.csv)'}
              </button>
            </div>
          </div>
        </div>

        {/* Rincian 28 kolom & aturan pengisian (lipat rapi) */}
        <details className="group mt-3.5 rounded-kecil border border-garis bg-kartu">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-padat font-semibold text-biru-950 select-none hover:bg-latar/70 [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <Ikon nama="info" ukuran={16} className="text-biru-700" />
              <span>Lihat panduan 28 kolom &amp; aturan pengisian berkas</span>
            </span>
            <Ikon
              nama="panah-bawah"
              ukuran={16}
              className="text-teks-samar transition-transform duration-200 ease-ui group-open:rotate-180"
            />
          </summary>
          <div className="border-t border-garis px-3.5 pt-3 pb-3.5">
            <div className="mb-3 grid gap-2 text-padat text-teks-redup sempit:grid-cols-2">
              <div className="rounded-kecil border border-garis bg-latar px-3 py-2">
                <strong className="block text-biru-950">Susunan berkas &amp; pemisah</strong>
                Baris 1 boleh berisi <span className="rounded-mikro border border-garis bg-kartu px-1 font-mono text-2xs">Data Tanggal : ...</span> seperti ekspor e-PPGBM, atau langsung baris kepala kolom. CSV mendukung koma (<span className="font-mono">,</span>) maupun titik koma (<span className="font-mono">;</span>).
              </div>
              <div className="rounded-kecil border border-garis bg-latar px-3 py-2">
                <strong className="block text-biru-950">Tanggal, angka &amp; satuan</strong>
                Tanggal menerima format Excel, <span className="font-mono text-2xs">YYYY-MM-DD</span>, atau <span className="font-mono text-2xs">DD/MM/YYYY</span>. Berat &gt; 100 (mis. <span className="font-mono text-2xs">3245</span> / <span className="font-mono text-2xs">9915</span>) otomatis dikonversi dari gram ke kg.
              </div>
            </div>
            <div className="tabel-bungkus max-h-72 overflow-auto rounded-kecil border border-garis">
              <table className="tabel tabel-kartu">
                <thead>
                  <tr>
                    <th>Nama Kolom</th>
                    <th>Sifat</th>
                    <th>Format / Nilai</th>
                    <th>Contoh</th>
                    <th>Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {PANDUAN_KOLOM_IMPOR.map(([kolom, wajib, format, contoh, catatan]) => (
                    <tr key={kolom}>
                      <td data-label="Nama Kolom"><strong>{kolom}</strong></td>
                      <td data-label="Sifat">
                        <span className={`lencana-status ${wajib ? 'aktif' : 'nonaktif'}`}>
                          {wajib ? 'Wajib' : 'Opsional'}
                        </span>
                      </td>
                      <td data-label="Format / Nilai">{format}</td>
                      <td data-label="Contoh">
                        <span className="inline-block rounded-mikro border border-garis bg-latar px-1.5 py-0.5 font-mono text-2xs text-biru-950">
                          {contoh}
                        </span>
                      </td>
                      <td data-label="Catatan">{catatan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>

        {galatImpor && (
          <div className="mt-3.5 flex items-start gap-2 rounded-kecil border border-merah-100 bg-merah-100 px-3.5 py-3 text-isi font-semibold leading-snug text-merah-800" role="alert">
            <Ikon nama="peringatan" ukuran={19} />
            <span>{galatImpor}</span>
          </div>
        )}

        {memprosesImpor && (
          <div className="mt-3.5 flex items-center gap-2 rounded-kecil border border-biru-100 bg-biru-50 px-3.5 py-2.5 text-isi font-medium text-biru-900" role="status">
            <Ikon nama="sinkron" ukuran={17} className="animate-putar" />
            <span>
              {statusImpor === 'simpan' ? 'Menyimpan data impor ke server…' : 'Memeriksa struktur dan isi berkas…'}
            </span>
          </div>
        )}

        {pratinjauImpor && (
          <div className="mt-4 rounded-sedang border border-biru-100 bg-biru-50/70 p-4 text-isi text-teks-redup">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <strong className="text-biru-950">Pratinjau Impor · {pratinjauImpor.berkas}</strong>
              {pratinjauImpor.kolom_terbaca?.length > 0 && (
                <span className="inline-flex items-center rounded-mikro border border-biru-100 bg-kartu px-2 py-0.5 text-2xs font-semibold text-biru-800">
                  {pratinjauImpor.kolom_terbaca.length} / 28 kolom dikenali
                </span>
              )}
            </div>

            <div className="mb-3 grid grid-cols-2 gap-2.5 sempit:grid-cols-4">
              <div className="rounded-kecil border border-garis bg-kartu px-3 py-2.5">
                <div className="text-2xs font-semibold uppercase tracking-[0.06em] text-teks-samar">Baris terbaca</div>
                <div className="mt-0.5 text-subjudul font-bold tabular-nums text-biru-950">{pratinjauImpor.baris}</div>
                {pratinjauImpor.baris_dilewati > 0 && (
                  <div className="text-2xs text-kuning-800">{pratinjauImpor.baris_dilewati} dilewati</div>
                )}
              </div>
              <div className="rounded-kecil border border-garis bg-kartu px-3 py-2.5">
                <div className="text-2xs font-semibold uppercase tracking-[0.06em] text-teks-samar">Balita baru</div>
                <div className="mt-0.5 text-subjudul font-bold tabular-nums text-hijau-800">{pratinjauImpor.balita_baru}</div>
              </div>
              <div className="rounded-kecil border border-garis bg-kartu px-3 py-2.5">
                <div className="text-2xs font-semibold uppercase tracking-[0.06em] text-teks-samar">Sudah terdaftar</div>
                <div className="mt-0.5 text-subjudul font-bold tabular-nums text-biru-950">{pratinjauImpor.balita_lama}</div>
              </div>
              <div className="rounded-kecil border border-garis bg-kartu px-3 py-2.5">
                <div className="text-2xs font-semibold uppercase tracking-[0.06em] text-teks-samar">Kunjungan</div>
                <div className="mt-0.5 text-subjudul font-bold tabular-nums text-biru-800">{pratinjauImpor.kunjungan}</div>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-1.5 text-padat">
              <span className="font-semibold text-biru-950">Posyandu:</span>
              {(pratinjauImpor.per_posyandu
                ? Object.entries(pratinjauImpor.per_posyandu)
                : pratinjauImpor.posyandu.map((p) => [p, null])
              ).map(([namaPos, jumlah]) => (
                <span
                  key={namaPos}
                  className="inline-flex items-center gap-1 rounded-mikro border border-garis bg-kartu px-2 py-0.5 text-2xs font-semibold text-biru-950"
                >
                  {namaPos}
                  {jumlah != null && <span className="text-teks-samar">({jumlah})</span>}
                </span>
              ))}
            </div>

            {pratinjauImpor.contoh?.length > 0 && (
              <div className="mb-3">
                <p className="mt-0 mb-1.5 text-padat font-semibold text-biru-950">
                  Cuplikan {pratinjauImpor.contoh.length} baris pertama yang siap disimpan:
                </p>
                <div className="tabel-bungkus overflow-auto rounded-kecil border border-garis bg-kartu">
                  <table className="tabel tabel-kartu">
                    <thead>
                      <tr>
                        <th>Nama</th>
                        <th>JK</th>
                        <th>Tgl Lahir</th>
                        <th>Posyandu</th>
                        <th>Tgl Ukur</th>
                        <th>BB / TB / LiLA</th>
                        <th>BB/U</th>
                        <th>Pencocokan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pratinjauImpor.contoh.map((c, idx) => (
                        <tr key={idx}>
                          <td data-label="Nama"><strong>{namaBesar(c.nama)}</strong></td>
                          <td data-label="JK">{c.jk}</td>
                          <td data-label="Tgl Lahir" className="tabular-nums">{c.tanggal_lahir}</td>
                          <td data-label="Posyandu">{c.posyandu}</td>
                          <td data-label="Tgl Ukur" className="tabular-nums">{c.tanggal_kunjungan}</td>
                          <td data-label="BB / TB / LiLA" className="tabular-nums">
                            {c.berat_kg} kg · {c.tinggi_cm ?? '-'} cm · {c.lila_cm ?? '-'} cm
                          </td>
                          <td data-label="BB/U">
                            {c.status_bb_u ? (
                              <span className={`lencana-gizi ${c.status_bb_u}`}>
                                {labelStatus(c.status_bb_u)}
                              </span>
                            ) : (
                              '-'
                            )}
                            {c.sumber && (
                              <span className="ml-1 text-2xs text-teks-samar">({c.sumber})</span>
                            )}
                          </td>
                          <td data-label="Pencocokan">{LABEL_COCOK[c.alasan_cocok] ?? c.alasan_cocok}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {pratinjauImpor.peringatan.length > 0 && (
              <details className="mb-3 rounded-kecil border border-kuning-100 bg-kuning-100/60 px-3 py-2 text-kuning-800" open={pratinjauImpor.peringatan.length <= 6}>
                <summary className="cursor-pointer text-padat font-semibold">
                  Peringatan ({pratinjauImpor.jumlah_peringatan}
                  {pratinjauImpor.jumlah_peringatan > pratinjauImpor.peringatan.length
                    ? `, tampil ${pratinjauImpor.peringatan.length} pertama`
                    : ''})
                </summary>
                <ul className="mt-1.5 mb-0 max-h-40 list-disc overflow-auto pl-5 text-padat">
                  {pratinjauImpor.peringatan.map((p, i) => <li key={i}>{p}</li>)}
                </ul>
              </details>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-biru-100 pt-3 max-sempit:flex-col-reverse max-sempit:[&>button]:w-full">
              <button type="button" className="sekunder" onClick={() => pilihBerkasImpor(null)} disabled={memprosesImpor}>
                Batal
              </button>
              <button type="button" onClick={jalankanImpor} disabled={memprosesImpor}>
                <Ikon nama="simpan" ukuran={18} />
                Simpan impor
              </button>
            </div>
          </div>
        )}

        {hasilImpor && !memprosesImpor && (
          <div className="mt-3.5 flex items-center gap-2 rounded-kecil border border-hijau-100 bg-hijau-100 px-3.5 py-3 text-isi font-semibold text-hijau-800" role="status">
            <Ikon nama="cek" ukuran={18} />
            <span>
              {hasilImpor.kunjungan} kunjungan tersimpan ({hasilImpor.balita} balita baru,{' '}
              {hasilImpor.balita_lama} balita diperbarui).
            </span>
          </div>
        )}
      </div>
        </>
      )}

      <div className="kartu">
        <div className="kepala-akun mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-garis pb-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid size-[42px] shrink-0 place-items-center rounded-kecil border border-biru-100 bg-biru-50 text-biru-700 max-sempit:size-[38px]">
              <Ikon nama="balita" ukuran={20} />
            </span>
            <div className="min-w-0">
              <h2 className="m-0 font-bold leading-tight">Balita terdaftar</h2>
              <p className="mt-1 mb-0 text-padat text-teks-redup">
                Menampilkan seluruh balita terdaftar se-desa. Saring menurut Posyandu atau cari nama bila perlu.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-mikro border border-biru-100 bg-biru-50 px-2.5 py-1 text-2xs font-semibold tabular-nums text-biru-800">
            {cari.trim() || filterPosyanduId ? `${total} cocok` : `${total} balita`}
          </span>
        </div>

        <div className="mb-4 flex flex-wrap items-end gap-2.5">
          <div className="bidang mb-0 min-w-[13rem] flex-1 sempit:max-w-[18rem]">
            <label htmlFor="filter-posyandu-balita">
              <span>Saring Posyandu</span>
            </label>
            <select
              id="filter-posyandu-balita"
              value={filterPosyanduId}
              onChange={(e) => { setHalaman(0); setFilterPosyanduId(e.target.value) }}
            >
              <option value="">Semua Posyandu</option>
              {posyandu.map((p) => (
                <option key={p.id} value={p.id}>{p.nama}</option>
              ))}
            </select>
          </div>
          <div className="min-w-[14rem] flex-[2]">
            <KotakCari id="cari-balita" nilai={cari} onUbah={setCari} className="mb-0" />
          </div>
          {(cari.trim() || filterPosyanduId) && (
            <button
              type="button"
              className="sekunder shrink-0"
              onClick={() => {
                setCari('')
                setFilterPosyanduId('')
                setHalaman(0)
              }}
            >
              <Ikon nama="tutup" ukuran={15} />
              Reset
            </button>
          )}
        </div>

        {memuat ? (
          <div className="grid gap-2 py-3" role="status" aria-label="Memuat daftar balita">
            <div className="kerangka kerangka-baris" style={{ width: '85%' }} />
            <div className="kerangka kerangka-baris" style={{ width: '95%' }} />
            <div className="kerangka kerangka-baris" style={{ width: '60%' }} />
          </div>
        ) : daftar.length === 0 ? (
          <Kosong
            ikon="balita"
            judul={cari.trim() || filterPosyanduId ? 'Tidak ada balita yang cocok' : 'Belum ada balita terdaftar'}
            teks={
              cari.trim() || filterPosyanduId
                ? 'Ubah pilihan Posyandu atau hapus kata pencarian.'
                : admin
                  ? 'Tambahkan balita lewat formulir atau impor Excel/CSV di atas.'
                  : 'Belum ada balita yang tercatat di sistem.'
            }
            aksi={
              cari.trim() || filterPosyanduId ? (
                <button
                  type="button"
                  className="sekunder"
                  onClick={() => {
                    setCari('')
                    setFilterPosyanduId('')
                    setHalaman(0)
                  }}
                >
                  Tampilkan semua balita
                </button>
              ) : null
            }
          />
        ) : (
          <div className="tabel-bungkus">
            <table className="tabel tabel-balita tabel-kartu tabel-aksi">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Posyandu</th>
                  <th className="text-left">Usia</th>
                  <th>Jenis kelamin</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((b) => {
                  const usia = rincianUsia(b.tanggal_lahir, tanggalHariIni())
                  return (
                    <tr key={b.id}>
                      <td data-label="Nama">
                        <div className="flex min-w-0 flex-col gap-1">
                          <strong>{namaBesar(b.nama_lengkap)}</strong>
                          {b.wali?.[0]?.nama_lengkap && (
                            <span className="text-padat text-teks-samar">Wali: {namaBesar(b.wali[0].nama_lengkap)} ({b.wali[0].hubungan.replaceAll('_', ' ')})</span>
                          )}
                        </div>
                      </td>
                      <td data-label="Posyandu">
                        <span className="inline-flex items-center rounded-mikro border border-garis bg-latar px-2 py-0.5 text-2xs font-semibold text-biru-950">
                          {namaPosyandu[b.posyandu_id] ?? '-'}
                        </span>
                      </td>
                      <td data-label="Usia">
                        {usia ? (
                          <span className="chip-usia">
                            <strong className="chip-usia-angka">{usia.nilai}</strong>
                            <span className="chip-usia-satuan">{usia.satuan}</span>
                            {usia.keterangan && (
                              <span className="chip-usia-keterangan">({usia.keterangan})</span>
                            )}
                          </span>
                        ) : (
                          <span className="chip-usia perlu-diperbaiki" title="Di luar rentang usia balita 0–7 tahun">
                            Perlu diperbaiki
                          </span>
                        )}
                      </td>
                      <td data-label="Jenis kelamin">{LABEL_KELAMIN[b.jenis_kelamin] ?? b.jenis_kelamin}</td>
                      <td data-label="Status">
                        <span className={`lencana-status ${b.aktif ? 'aktif' : 'nonaktif'}`}>
                          {b.aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="sel-aksi">
                        <div className="inline-flex flex-nowrap items-center justify-end gap-1.5 max-kartu:mt-2 max-kartu:flex max-kartu:flex-wrap max-kartu:justify-start">
                          <button
                            type="button"
                            className={admin ? 'sekunder' : undefined}
                            onClick={() => saatRiwayat?.(b)}
                          >
                            {!admin && <Ikon nama="grafik" ukuran={16} />}
                            {admin ? 'Riwayat' : 'Perkembangan & PDF'}
                          </button>
                          {admin && (
                            <>
                              <button
                                type="button"
                                className="sekunder"
                                onClick={() => bukaSunting(b)}
                              >
                                Sunting
                              </button>
                              <button
                                type="button"
                                className="bahaya"
                                onClick={() => setKonfirm(b)}
                              >
                                Hapus
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <KendaliHalaman
          halaman={halaman}
          total={total}
          nonaktif={memuat}
          onPilih={(h) => {
            setHalaman(h)
            muat(cari, h)
          }}
          keterangan={`Halaman ${halaman + 1} dari ${Math.max(1, Math.ceil(total / UKURAN_HALAMAN))} · ${daftar.length} baris (total ${total})`}
        />
      </div>
    </Layar>
  )
}
