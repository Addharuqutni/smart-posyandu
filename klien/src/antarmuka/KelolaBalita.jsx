import { useEffect, useRef, useState } from 'react'
import {
  buatBalita,
  daftarBalita,
  daftarPosyandu,
  detailBalita,
  hapusBalita,
  ubahBalita,
} from '../jaringan/api.js'
import { batasTanggalLahir, tanggalHariIni, rincianUsia, usiaDiterima } from '../logika/waktu.js'
import Ikon from './Ikon.jsx'
import { Modal, Kosong, KotakCari, KendaliHalaman, UKURAN_HALAMAN, Layar } from './Bersama.jsx'
const KOSONG = {
  nama_lengkap: '',
  jenis_kelamin: 'perempuan',
  tanggal_lahir: '',
  nik: '',
  wali_nama: '',
  hubungan: 'ibu_kandung',
  nomor_kontak: '',
  alamat: '',
}

const LABEL_KELAMIN = { perempuan: 'Perempuan', 'laki-laki': 'Laki-laki' }

/** Kelola data balita terdaftar: daftar, tambah, sunting, nonaktifkan (F-04). */
export default function KelolaBalita({ sesi, saatRiwayat }) {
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
  // Penjaga urutan: pencarian memakai debounce 300 ms, jadi respons lama bisa
  // datang setelah respons baru dan menimpa tabel dengan hasil kueri lain.
  const urutanMuat = useRef(0)


  async function muatPosyandu() {
    try {
      const hasil = await daftarPosyandu()
      setPosyandu(hasil.posyandu)
      // Satu Posyandu = tidak ada yang perlu dipilih. Tanpa ini daftar tampil
      // kosong ("Pilih Posyandu…") padahal seluruh balita ada di sana.
      if (hasil.posyandu.length === 1) {
        setPosyanduId(hasil.posyandu[0].id)
        setFilterPosyanduId((lama) => lama || hasil.posyandu[0].id)
      }
    } catch {
      // pilihan tetap kosong bila server tidak terjangkau
    }
  }

  /**
   * Pencarian dilakukan di server, bukan dengan menyaring 500 baris yang
   * kebetulan sudah dimuat. Dulu daftar dipotong di 500 dan pencarian hanya
   * menyaring potongan itu, sehingga balita ke-501 ke atas seolah tidak ada.
   */
  async function muat(kunci = cari, h = halaman, posId = filterPosyanduId) {
    const urutan = ++urutanMuat.current
    if (!posId) {
      setDaftar([])
      setTotal(0)
      setMemuat(false)
      return
    }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const jeda = setTimeout(() => { setHalaman(0); muat(cari, 0) }, 300)
    return () => clearTimeout(jeda)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cari, filterPosyanduId])

  function muatanDariForm() {
    return {
      posyandu_id: posyanduId,
      nama_lengkap: isi.nama_lengkap.trim(),
      jenis_kelamin: isi.jenis_kelamin,
      tanggal_lahir: isi.tanggal_lahir,
      nik: isi.nik.trim(),
      aktif: true,
      wali: {
        nama_lengkap: isi.wali_nama,
        hubungan: isi.hubungan,
        nomor_kontak: isi.nomor_kontak,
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
      setFilterPosyanduId(posyanduId)
      // Daftar dimuat dari offset 0, jadi nomor halaman harus ikut kembali;
      // tanpa ini label pager menunjuk halaman lama.
      setHalaman(0)
      await muat(cari, 0, posyanduId)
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
      wali_nama: utama?.nama_lengkap ?? b.nama_ibu_kandung ?? '',
      hubungan: utama?.hubungan ?? 'ibu_kandung',
      nomor_kontak: utama?.nomor_kontak ?? '',
      alamat: utama?.alamat ?? '',
    })
    // Daftar bisa berasal dari respons lama yang belum memuat NIK (mis. server
    // baru dimulai ulang). Ambil detail sekali agar field tidak kosong.
    if (b.nik) return
    try {
      const rinci = await detailBalita(b.id)
      setSunting((kini) => (kini?.id === b.id ? { ...kini, nik: rinci.nik ?? '' } : kini))
    } catch {
      // Biarkan kosong; kolom wajib mencegah simpan sampai NIK terisi.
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
    try {
      await ubahBalita(sunting.id, {
        posyandu_id: sunting.posyandu_id,
        nama_lengkap: sunting.nama_lengkap.trim(),
        jenis_kelamin: sunting.jenis_kelamin,
        tanggal_lahir: sunting.tanggal_lahir,
        nik: sunting.nik,
        aktif: sunting.aktif,
        wali: {
          nama_lengkap: sunting.wali_nama,
          hubungan: sunting.hubungan,
          nomor_kontak: sunting.nomor_kontak,
          alamat: sunting.alamat,
        },
      })
      setPesan(`Data ${sunting.nama_lengkap} diperbarui.`)
      setFilterPosyanduId(sunting.posyandu_id)
      setSunting(null)
      setHalaman(0)
      await muat(cari, 0, sunting.posyandu_id)
    } catch (salah) {
      setGalat(salah.rincian ?? 'Gagal menyimpan perubahan.')
    }
  }

  async function pakaiNonaktif(balita) {
    setGalat(null)
    setPesan(null)
    try {
      await ubahBalita(balita.id, { aktif: false })
      setPesan(`${balita.nama_lengkap} dinonaktifkan.`)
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
      setPesan(`${balita.nama_lengkap} dihapus.`)
      setKonfirm(null)
      await muat()
    } catch (salah) {
      setGalat(salah.rincian ?? 'Gagal menghapus.')
      setKonfirm(null)
    }
  }

  return (
    <Layar>
      <div className="kepala-layar mb-4 flex items-start justify-between gap-4">
        <div>
          <h1>Data balita</h1>
          <p className="mt-1 mb-0 text-isi text-teks-redup">Daftar, sunting, dan hapus balita terdaftar di Posyandu ini.</p>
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
                <label htmlFor="b-alamat">
                  <span>Alamat domisili</span>
                  <span className="text-padat text-teks-samar">(opsional)</span>
                </label>
                <input
                  id="b-alamat"
                  name="alamat"
                  autoComplete="street-address"
                  placeholder="cth. RT 02 / RW 01, Dusun Melati"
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
          subjudul={sunting.nama_lengkap}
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
                  <label htmlFor="s-nik">
                    <span>NIK balita</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="s-nik"
                    name="nik"
                    inputMode="numeric"
                    pattern="\d{16}"
                    maxLength={16}
                    autoComplete="off"
                    placeholder="16 digit angka sesuai KK/KIA"
                    value={sunting.nik ?? ''}
                    onChange={(e) => setSunting({ ...sunting, nik: e.target.value.replace(/\D/g, '') })}
                    aria-describedby="s-nik-bantuan"
                    required
                  />
                  <p id="s-nik-bantuan" className="petunjuk mt-1">
                    {sunting.nik
                      ? 'NIK tersimpan. Ubah bila perlu.'
                      : 'Wajib untuk membedakan nama balita kembar.'}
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
                  <label htmlFor="s-alamat">
                    <span>Alamat domisili</span>
                    <span className="text-padat text-teks-samar">(opsional)</span>
                  </label>
                  <input
                    id="s-alamat"
                    name="alamat"
                    autoComplete="street-address"
                    placeholder="cth. RT 02 / RW 01, Dusun Melati"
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
        <Modal judul="Hapus balita?" subjudul={konfirm.nama_lengkap} onTutup={() => setKonfirm(null)}>
          <div className="flex flex-col gap-4 p-4">
            <p className="m-0 text-isi leading-relaxed text-teks-redup">
              <strong>{konfirm.nama_lengkap}</strong> tidak akan tampil lagi di daftar balita. Data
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
        <div className="kartu-judul">
          <h2>Balita terdaftar</h2>
          <span className="text-padat text-teks-samar">
            {cari.trim() ? `${daftar.length} cocok` : `${total} balita`}
          </span>
        </div>


        <div className="mb-4 grid items-end gap-2.5 mini:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          <div className="bidang mb-0 min-w-0">
            <label htmlFor="filter-posyandu-balita">
              <span>Posyandu</span>
            </label>
            <select
              id="filter-posyandu-balita"
              value={filterPosyanduId}
              onChange={(e) => { setHalaman(0); setFilterPosyanduId(e.target.value) }}
            >
              <option value="">(Pilih Posyandu)</option>
              {posyandu.map((p) => (
                <option key={p.id} value={p.id}>{p.nama}</option>
              ))}
            </select>
          </div>
          <KotakCari id="cari-balita" nilai={cari} onUbah={setCari} className="mb-0" />
        </div>

        {!filterPosyanduId ? (
          <p className="text-isi text-teks-redup">Pilih Posyandu untuk menampilkan daftar balita.</p>
        ) : memuat ? (
          <div className="grid gap-2 py-3" role="status" aria-label="Memuat daftar balita">
            <div className="kerangka kerangka-baris" style={{ width: '85%' }} />
            <div className="kerangka kerangka-baris" style={{ width: '95%' }} />
            <div className="kerangka kerangka-baris" style={{ width: '60%' }} />
          </div>
        ) : daftar.length === 0 ? (
          <Kosong
            ikon="balita"
            judul={cari.trim() ? 'Tidak ada nama yang cocok' : 'Belum ada balita terdaftar'}
            teks={
              cari.trim()
                ? 'Periksa ejaan atau hapus kata pencarian.'
                : 'Tambahkan balita lewat formulir di atas.'
            }
            aksi={
              cari.trim() ? (
                <button type="button" className="sekunder" onClick={() => setCari('')}>
                  Hapus pencarian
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
                  <th className="w-[10%] text-left">Usia</th>
                  <th>Jenis kelamin</th>
                  <th>Status</th>
                  <th aria-label="Tindakan" />
                </tr>
              </thead>
              <tbody>
                {daftar.map((b) => {
                  const usia = rincianUsia(b.tanggal_lahir, tanggalHariIni())
                  return (
                    <tr key={b.id}>
                      <td data-label="Nama">
                        <div className="flex min-w-0 flex-col gap-1">
                          <strong>{b.nama_lengkap}</strong>
                          {b.wali?.[0]?.nama_lengkap && (
                            <span className="text-padat text-teks-samar">Wali: {b.wali[0].nama_lengkap} ({b.wali[0].hubungan.replaceAll('_', ' ')})</span>
                          )}
                        </div>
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
                        <button
                          type="button"
                          className="sekunder"
                          onClick={() => saatRiwayat?.(b)}
                        >
                          Riwayat
                        </button>
                        <button
                          type="button"
                          className="sekunder ml-1.5"
                          onClick={() => bukaSunting(b)}
                        >
                          Sunting
                        </button>
                        <button
                          type="button"
                          className="bahaya ml-1.5"
                          onClick={() => setKonfirm(b)}
                        >
                          Hapus
                        </button>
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
