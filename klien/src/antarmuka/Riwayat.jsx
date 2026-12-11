import { useEffect, useMemo, useState } from 'react'
import { labelUkur, kelasUkur, LABEL, RENTANG, periksaRentang } from '../logika/rentang.js'
import { rapikanDesimal } from '../logika/angka'
import { usiaBulan, tanggalHariIni, sekarangIso } from '../logika/waktu.js'
import { inisial, namaBesar } from '../logika/nama.js'
import { daftarTahunKunjungan } from '../logika/rekap-tahunan.js'
import Ikon from './Ikon.jsx'
import Bantuan from './Bantuan.jsx'
import { BarisPetak, Kosong, Modal, Petak, Layar } from './Bersama.jsx'
import { detailBalita, detailPosyandu, kirimSinkron, kunjunganBalita, ubahKunjungan } from '../jaringan/api.js'

// Impor dinamis agar Admin Desa tidak mengunduh Dexie (~100 KB) saat membuka riwayat,
// dan generator PDF hanya dimuat saat tombol Unduh PDF ditekan.
const muatDb = () => import('../penyimpanan/db.js')
const muatKunjunganLokal = () => import('../penyimpanan/kunjungan.js')
const muatBalitaLokal = () => import('../penyimpanan/balita.js')
const muatPdfRekap = () => import('../logika/pdf-rekap-tahunan.js')

// Detail Posyandu jarang berubah selama satu sesi kerja; simpan di memori.
const cachePosyandu = new Map()
async function ambilPosyandu(id) {
  if (!id) return null
  if (cachePosyandu.has(id)) return cachePosyandu.get(id)
  const hasil = await detailPosyandu(id)
  if (hasil) cachePosyandu.set(id, hasil)
  return hasil
}

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function tanggalPendek(iso) {
  if (!iso) return '-'
  const [tahun, bulan, hari] = iso.split('-')
  return `${Number(hari)}/${Number(bulan)}/${tahun}`
}

const LABEL_KPSP = {
  sesuai: 'Sesuai',
  meragukan: 'Meragukan',
  penyimpangan: 'Penyimpangan',
}

function teksKpsp(nilai) {
  return LABEL_KPSP[nilai] ?? '-'
}

function teksYaTidak(nilai) {
  if (nilai === true) return 'Ya'
  if (nilai === false) return 'Tidak'
  return '-'
}

function adaPemeriksaan(k) {
  return Boolean(k.kpsp) || k.kelas_ibu_balita != null || k.mbg != null
}

function tanggalLengkap(iso) {
  if (!iso) return '-'
  const [tahun, bulan, hari] = iso.split('-')
  const idx = Number(bulan) - 1
  return `${Number(hari)} ${NAMA_BULAN[idx] ?? bulan} ${tahun}`
}

export function teksWali(wali, namaIbuKandung) {
  if (wali.length) {
    return wali.map((w) => `${namaBesar(w.nama_lengkap)} (${w.hubungan.replaceAll('_', ' ')})`).join(', ')
  }
  // Baris lama dari admin hanya punya kolom ibu kandung, tanpa relasi wali.
  return namaIbuKandung ? `${namaBesar(namaIbuKandung)} (ibu kandung)` : 'Wali belum tercatat'
}

/**
 * Grafik garis berat badan berbasis SVG murni (tanpa Chart.js, menghemat ~150 KB).
 * Menampilkan grid sumbu Y (kg), label tanggal otomatis agar tidak bertumpuk,
 * area isi lembut, serta pratinjau interaktif saat disentuh/diarahkan.
 */
function GrafikBeratRiwayat({ data }) {
  const [aktif, setAktif] = useState(null)
  const n = data.length
  if (n < 2) return null

  const nilai = data.map((b) => Number(b.pengukuran.berat_kg))
  const mentahMin = Math.min(...nilai)
  const mentahMaks = Math.max(...nilai)
  const rentang = mentahMaks - mentahMin
  const pad = rentang < 0.5 ? 0.5 : rentang * 0.15
  const yMin = Math.max(0, Math.floor((mentahMin - pad) * 2) / 2)
  const yMaks = Math.ceil((mentahMaks + pad) * 2) / 2
  const ySpan = Math.max(yMaks - yMin, 1)

  const W = 640
  const H = 205
  const kiri = 42
  const kanan = 16
  const atas = 16
  const bawah = 30
  const lebarPlot = W - kiri - kanan
  const tinggiPlot = H - atas - bawah

  const titik = data.map((b, i) => {
    const x = kiri + (i * lebarPlot) / (n - 1)
    const berat = Number(b.pengukuran.berat_kg)
    const y = atas + ((yMaks - berat) / ySpan) * tinggiPlot
    return { x, y, berat, tinggi: b.pengukuran.tinggi_cm, tanggal: b.tanggal_kunjungan }
  })

  const jalurGaris = titik.map((t, i) => `${i === 0 ? 'M' : 'L'}${t.x.toFixed(1)},${t.y.toFixed(1)}`).join(' ')
  const dasarY = (atas + tinggiPlot).toFixed(1)
  const jalurArea = `${jalurGaris} L${titik[n - 1].x.toFixed(1)},${dasarY} L${titik[0].x.toFixed(1)},${dasarY} Z`

  const garisY = [0, 0.25, 0.5, 0.75, 1].map((p) => ({
    nilai: Number((yMin + p * ySpan).toFixed(1)),
    y: atas + (1 - p) * tinggiPlot,
  }))

  const langkahX = Math.max(1, Math.ceil(n / 6))
  const labelX = titik.filter((_, i) => i === 0 || i === n - 1 || i % langkahX === 0)
  const sorot = aktif != null ? titik[aktif] : titik[n - 1]

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-teks-samar">
        <span>
          {aktif != null ? 'Titik dipilih:' : 'Terakhir:'}{' '}
          <strong className="font-semibold text-biru-950 tabular-nums">
            {tanggalPendek(sorot.tanggal)} · {sorot.berat} kg
            {sorot.tinggi != null ? ` · ${sorot.tinggi} cm` : ''}
          </strong>
        </span>
        <span>Ketuk titik untuk melihat rincian</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[205px] w-full max-sempit:h-[168px]"
        role="img"
        aria-label={`Grafik berat badan dari ${nilai[0]} kg sampai ${nilai[n - 1]} kg`}
        onMouseLeave={() => setAktif(null)}
      >
        <defs>
          <linearGradient id="isi-grafik-berat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#12538a" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#12538a" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {garisY.map((g, i) => (
          <g key={i}>
            <line
              x1={kiri}
              y1={g.y}
              x2={W - kanan}
              y2={g.y}
              stroke="#d1dce6"
              strokeWidth="1"
              strokeDasharray={i === 0 ? undefined : '3 3'}
            />
            <text
              x={kiri - 8}
              y={g.y + 3.5}
              textAnchor="end"
              fill="#5b6e82"
              fontSize="11"
            >
              {g.nilai}
            </text>
          </g>
        ))}

        <text x={kiri - 8} y={10} textAnchor="end" fill="#5b6e82" fontSize="10" fontWeight="600">
          kg
        </text>

        <path d={jalurArea} fill="url(#isi-grafik-berat)" />
        <path
          d={jalurGaris}
          fill="none"
          stroke="#12538a"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {labelX.map((t, i) => (
          <text
            key={i}
            x={t.x}
            y={H - 8}
            textAnchor={t === titik[0] ? 'start' : t === titik[n - 1] ? 'end' : 'middle'}
            fill="#5b6e82"
            fontSize="10.5"
          >
            {tanggalPendek(t.tanggal)}
          </text>
        ))}

        {titik.map((t, i) => {
          const terpilih = aktif === i
          return (
            <g
              key={i}
              tabIndex={0}
              role="button"
              aria-label={`${tanggalPendek(t.tanggal)}: ${t.berat} kg`}
              onMouseEnter={() => setAktif(i)}
              onFocus={() => setAktif(i)}
              onClick={() => setAktif(i)}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              <circle cx={t.x} cy={t.y} r="12" fill="transparent" />
              <circle
                cx={t.x}
                cy={t.y}
                r={terpilih ? 6 : 4}
                fill={terpilih ? '#0f3d68' : '#12538a'}
                stroke="#ffffff"
                strokeWidth="2"
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Riwayat ukur + grafik berat + sunting yang belum divalidasi (F-07, F-08). */
export default function Riwayat({ sesi, balita: awal, versiData = 0, kembali, setelahUbah }) {
  // Admin desa dan nakes membuka riwayat tanpa Dexie terisi, jadi data balita dan
  // kunjungannya diambil langsung dari server. Kader memakai salinan lokal.
  const kader = sesi?.pengguna?.peran === 'kader'
  const nakes = sesi?.pengguna?.peran === 'nakes'
  const admin = sesi?.pengguna?.peran === 'admin_desa'
  const [balita, setBalita] = useState(awal)
  const [baris, setBaris] = useState([])
  const [wali, setWali] = useState(awal.wali ?? [])
  const [ibuKandung, setIbuKandung] = useState(awal.nama_ibu_kandung ?? null)
  const [posyandu, setPosyandu] = useState(null)
  const [sunting, setSunting] = useState(null)
  const [suntingKunjungan, setSuntingKunjungan] = useState(null)
  const [menyimpanKunjungan, setMenyimpanKunjungan] = useState(false)
  const [galatSunting, setGalatSunting] = useState(null)
  const [pesan, setPesan] = useState(null)
  const [galat, setGalat] = useState(null)
  const [tahunPdf, setTahunPdf] = useState('')
  const [mengunduhPdf, setMengunduhPdf] = useState(false)

  async function muat() {
    let kunjungan = []
    let lokal = []
    if (kader) {
      try {
        const [{ db }, { waliBalita }] = await Promise.all([muatDb(), muatBalitaLokal()])
        ;[kunjungan, lokal] = await Promise.all([
          db.kunjungan
            .where('balita_id')
            .equals(balita.id)
            .filter((k) => !k.dihapus_pada)
            .toArray(),
          waliBalita(balita.id),
        ])
      } catch {
        // Dexie tak tersedia; lanjutkan membaca dari server di bawah.
      }
    }

    let lengkap = []
    if (kunjungan.length > 0) {
      const { db } = await muatDb()
      const urut = kunjungan.sort((a, b) => a.tanggal_kunjungan.localeCompare(b.tanggal_kunjungan))
      const ukurSemua = await db.pengukuran
        .where('kunjungan_id')
        .anyOf(urut.map((k) => k.id))
        .toArray()
      const petaUkur = new Map(
        ukurSemua.filter((u) => !u.dihapus_pada).map((u) => [u.kunjungan_id, u]),
      )
      lengkap = urut.map((k) => ({ ...k, pengukuran: petaUkur.get(k.id) ?? null }))
    }

    try {
      const tugas = [
        detailBalita(balita.id),
        lengkap.length ? Promise.resolve(null) : kunjunganBalita(balita.id),
        balita.posyandu_id ? ambilPosyandu(balita.posyandu_id).catch(() => null) : Promise.resolve(null),
      ]
      const [rinci, hasilKunjungan, posAwal] = await Promise.all(tugas)
      setBalita((lama) => ({ ...lama, ...rinci }))
      setWali(rinci.wali?.length ? rinci.wali : lokal.length ? lokal : balita.wali ?? [])
      setIbuKandung(rinci.nama_ibu_kandung ?? null)
      if (rinci.posyandu_id && rinci.posyandu_id !== balita.posyandu_id) {
        setPosyandu(await ambilPosyandu(rinci.posyandu_id).catch(() => null))
      } else if (posAwal) {
        setPosyandu(posAwal)
      } else if (rinci.posyandu_id) {
        setPosyandu(await ambilPosyandu(rinci.posyandu_id).catch(() => null))
      } else {
        setPosyandu(null)
      }
      if (!lengkap.length && hasilKunjungan) {
        lengkap = (hasilKunjungan.kunjungan ?? []).map((k) => ({
          ...k,
          tanggal_kunjungan: String(k.tanggal_kunjungan).slice(0, 10),
        }))
      }
      setGalat(null)
    } catch (salah) {
      if (salah?.status === 404) {
        setGalat('Balita tidak ditemukan. Mungkin sudah dihapus atau milik Posyandu lain.')
      } else if (!lengkap.length) {
        setGalat('Riwayat belum bisa dimuat. Periksa koneksi lalu coba lagi.')
      }
    }
    setBaris(lengkap)
  }

  // Hanya id + versi data: `balita` diisi ulang dari server, dan memakai
  // objeknya sebagai dependensi akan memicu muat tanpa henti.
  useEffect(() => {
    muat()
  }, [awal.id, versiData]) // eslint-disable-line react-hooks/exhaustive-deps

  async function simpanSunting(peristiwa) {
    peristiwa.preventDefault()
    setGalat(null)
    try {
      const nilaiBaru = {
        berat_kg: sunting.berat_kg,
        tinggi_cm: sunting.tinggi_cm,
        lingkar_kepala_cm: sunting.lingkar_kepala_cm,
        lingkar_lengan_atas_cm: sunting.lingkar_lengan_atas_cm,
      }
      if (kader) {
        const { ubahPengukuran } = await muatKunjunganLokal()
        await ubahPengukuran(sunting.id, nilaiBaru, sesi.id_perangkat, sesi.pengguna.id)
      } else {
        const bersih = {}
        for (const kolom of ['berat_kg', 'tinggi_cm', 'lingkar_kepala_cm', 'lingkar_lengan_atas_cm']) {
          bersih[kolom] = nilaiBaru[kolom] === '' || nilaiBaru[kolom] == null ? null : Number(nilaiBaru[kolom])
        }
        if (!bersih.berat_kg) throw new Error('Berat wajib diisi.')
        const salahRentang = periksaRentang(bersih)
        if (salahRentang.length) {
          throw new Error(`${salahRentang.map((k) => LABEL[k]).join(', ')} di luar rentang wajar.`)
        }
        const kini = sekarangIso()
        const hasil = await kirimSinkron({
          id_perangkat: sesi.id_perangkat,
          perubahan: [
            {
              nama_tabel: 'pengukuran',
              id_baris: sunting.id,
              aksi: 'ubah',
              versi: (sunting.versi ?? 1) + 1,
              muatan: {
                id: sunting.id,
                kunjungan_id: sunting.kunjungan_id,
                ...bersih,
                terjadi_pada: kini,
              },
            },
          ],
        })
        if (hasil?.ditolak?.length) {
          throw new Error(hasil.ditolak[0].alasan || 'Perubahan pengukuran ditolak server.')
        }
      }
      setSunting(null)
      await muat()
      setelahUbah?.()
    } catch (salah) {
      setGalat(salah.rincian ?? salah.message ?? 'Gagal menyimpan perubahan.')
    }
  }

  /** Ubah satu angka ukur; koma diterima sebagai pemisah desimal. */
  function ubahUkur(kolom, nilai) {
    setSunting((lama) => ({ ...lama, [kolom]: rapikanDesimal(nilai) }))
  }

  /** Buka modal penyuntingan catatan kunjungan lengkap khusus Admin Desa. */
  function bukaSuntingAdmin(b) {
    setGalatSunting(null)
    setPesan(null)
    const tgl = String(b.tanggal_kunjungan ?? '').slice(0, 10)
    const u = b.pengukuran
    const usiaKunj = balita.tanggal_lahir && tgl ? usiaBulan(balita.tanggal_lahir, tgl) : null
    const caraBawaan = u?.cara_ukur_tinggi ?? (usiaKunj != null && usiaKunj >= 24 ? 'berdiri' : 'terlentang')
    setSuntingKunjungan({
      id: b.id,
      divalidasi_oleh: b.divalidasi_oleh ?? null,
      tanggal_kunjungan: tgl,
      status_kehadiran: b.status_kehadiran === 'tidak_hadir' || (!u && b.status_kehadiran !== 'hadir')
        ? 'tidak_hadir'
        : 'hadir',
      berat_kg: u?.berat_kg != null ? String(u.berat_kg) : '',
      tinggi_cm: u?.tinggi_cm != null ? String(u.tinggi_cm) : '',
      lingkar_kepala_cm: u?.lingkar_kepala_cm != null ? String(u.lingkar_kepala_cm) : '',
      lingkar_lengan_atas_cm: u?.lingkar_lengan_atas_cm != null ? String(u.lingkar_lengan_atas_cm) : '',
      cara_ukur_tinggi: caraBawaan,
      kpsp: b.kpsp ?? '',
      kelas_ibu_balita: b.kelas_ibu_balita === true ? 'true' : b.kelas_ibu_balita === false ? 'false' : '',
      mbg: b.mbg === true ? 'true' : b.mbg === false ? 'false' : '',
      catatan: b.catatan ?? '',
    })
  }

  function ubahKolomKunjungan(kolom, nilai) {
    const angkaKolom = ['berat_kg', 'tinggi_cm', 'lingkar_kepala_cm', 'lingkar_lengan_atas_cm']
    const bersih = angkaKolom.includes(kolom) ? rapikanDesimal(nilai) : nilai
    setSuntingKunjungan((lama) => ({ ...lama, [kolom]: bersih }))
  }

  async function simpanSuntingAdmin(peristiwa) {
    peristiwa.preventDefault()
    if (!suntingKunjungan) return
    setGalatSunting(null)
    setPesan(null)

    const hadir = suntingKunjungan.status_kehadiran === 'hadir'
    if (!suntingKunjungan.tanggal_kunjungan) {
      setGalatSunting('Tanggal kunjungan wajib diisi.')
      return
    }
    if (suntingKunjungan.tanggal_kunjungan > tanggalHariIni()) {
      setGalatSunting('Tanggal kunjungan tidak boleh melewati hari ini.')
      return
    }
    if (hadir) {
      if (!suntingKunjungan.berat_kg) {
        setGalatSunting('Berat badan wajib diisi untuk kunjungan hadir.')
        return
      }
      const salahRentang = periksaRentang({
        berat_kg: suntingKunjungan.berat_kg,
        tinggi_cm: suntingKunjungan.tinggi_cm,
        lingkar_kepala_cm: suntingKunjungan.lingkar_kepala_cm,
        lingkar_lengan_atas_cm: suntingKunjungan.lingkar_lengan_atas_cm,
      })
      if (salahRentang.length) {
        setGalatSunting(`${salahRentang.map((k) => LABEL[k]).join(', ')} di luar rentang wajar.`)
        return
      }
    }

    setMenyimpanKunjungan(true)
    try {
      const muatan = {
        tanggal_kunjungan: suntingKunjungan.tanggal_kunjungan,
        status_kehadiran: suntingKunjungan.status_kehadiran,
        kpsp: suntingKunjungan.kpsp || null,
        kelas_ibu_balita: suntingKunjungan.kelas_ibu_balita === ''
          ? null
          : suntingKunjungan.kelas_ibu_balita === 'true',
        mbg: suntingKunjungan.mbg === ''
          ? null
          : suntingKunjungan.mbg === 'true',
        catatan: suntingKunjungan.catatan.trim() || null,
      }
      if (hadir) {
        muatan.berat_kg = Number(suntingKunjungan.berat_kg)
        muatan.tinggi_cm = suntingKunjungan.tinggi_cm === '' ? null : Number(suntingKunjungan.tinggi_cm)
        muatan.lingkar_kepala_cm = suntingKunjungan.lingkar_kepala_cm === '' ? null : Number(suntingKunjungan.lingkar_kepala_cm)
        muatan.lingkar_lengan_atas_cm = suntingKunjungan.lingkar_lengan_atas_cm === '' ? null : Number(suntingKunjungan.lingkar_lengan_atas_cm)
        muatan.cara_ukur_tinggi = suntingKunjungan.cara_ukur_tinggi || null
      }
      await ubahKunjungan(suntingKunjungan.id, muatan)
      const tglTeks = tanggalPendek(suntingKunjungan.tanggal_kunjungan)
      setSuntingKunjungan(null)
      await muat()
      setPesan(`Catatan kunjungan tanggal ${tglTeks} berhasil diperbarui.`)
      setelahUbah?.()
    } catch (salah) {
      setGalatSunting(salah.rincian ?? salah.message ?? 'Gagal menyimpan perubahan kunjungan.')
    } finally {
      setMenyimpanKunjungan(false)
    }
  }

  const umur = usiaBulan(balita.tanggal_lahir, tanggalHariIni())
  const denganUkur = baris.filter((b) => b.pengukuran)
  const denganPemeriksaan = baris.filter(adaPemeriksaan)
  const terakhir = denganUkur[denganUkur.length - 1]
  const ukurTerakhir = terakhir?.pengukuran ?? null
  const waliTeks = teksWali(wali, ibuKandung)

  const daftarTahun = useMemo(() => {
    const dariData = daftarTahunKunjungan(baris)
    if (dariData.length) return dariData
    return [tanggalHariIni().slice(0, 4)]
  }, [baris])

  const tahunTerpilih = daftarTahun.includes(tahunPdf) ? tahunPdf : daftarTahun[0]

  async function unduhRekapTahunan() {
    if (!baris.length || mengunduhPdf) return
    setGalat(null)
    setMengunduhPdf(true)
    try {
      const { unduhPdfRekapTahunan } = await muatPdfRekap()
      await unduhPdfRekapTahunan({
        mode: 'kader',
        tahun: tahunTerpilih,
        balita,
        posyandu,
        wali,
        ibuKandung,
        kunjungan: baris,
        dicetakOleh: sesi?.pengguna?.nama_lengkap ?? null,
      })
    } catch {
      setGalat('Gagal membuat berkas PDF rekap tahunan. Coba ulangi beberapa saat lagi.')
    } finally {
      setMengunduhPdf(false)
    }
  }

  return (
    <Layar>
      <div className="kartu">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 basis-[280px] items-center gap-3">
            <span
              className={`grid size-[50px] shrink-0 place-items-center rounded-kecil border text-judul font-bold ${balita.jenis_kelamin === 'laki-laki' ? 'border-biru-100 bg-aksen-biru-tint text-aksen-biru-ink' : 'border-merah-100 bg-aksen-rose-tint text-aksen-rose-ink'}`}
              aria-hidden="true"
            >
              {inisial(balita.nama_lengkap)}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="m-0 text-judul leading-tight font-bold tracking-[-0.015em] text-biru-950">{namaBesar(balita.nama_lengkap)}</h1>
                <span
                  className={`inline-flex items-center rounded-mikro border px-2 py-0.5 text-2xs leading-tight font-semibold ${balita.jenis_kelamin === 'laki-laki' ? 'border-aksen-biru-ink bg-aksen-biru-tint text-aksen-biru-ink' : 'border-aksen-rose-ink bg-aksen-rose-tint text-aksen-rose-ink'}`}
                >
                  {balita.jenis_kelamin === 'laki-laki' ? 'Laki-laki' : 'Perempuan'}
                </span>
              </div>
              <p className="m-0 inline-flex items-center gap-1.5 text-padat text-teks-redup [&_svg]:shrink-0 [&_svg]:text-teks-samar">
                <Ikon nama="balita" ukuran={14} />
                <span>{waliTeks}</span>
              </p>
              {wali[0]?.nomor_kontak && (
                <p className="m-0 inline-flex items-center gap-1.5 text-padat text-teks-redup [&_svg]:shrink-0 [&_svg]:text-teks-samar">
                  <Ikon nama="perangkat" ukuran={14} />
                  <span>{wali[0].nomor_kontak}</span>
                </p>
              )}
              {wali[0]?.alamat && (
                <p className="m-0 inline-flex items-center gap-1.5 text-padat text-teks-redup [&_svg]:shrink-0 [&_svg]:text-teks-samar">
                  <Ikon nama="posyandu" ukuran={14} />
                  <span>{wali[0].alamat}</span>
                </p>
              )}
              <p className="m-0 inline-flex items-center gap-1.5 text-padat text-teks-redup [&_svg]:shrink-0 [&_svg]:text-teks-samar">
                <Ikon nama="posyandu" ukuran={14} />
                <span>
                  {posyandu
                    ? [
                        posyandu.nama,
                        posyandu.dusun,
                        posyandu.desa,
                        posyandu.kecamatan,
                        posyandu.kabupaten,
                      ].filter(Boolean).join(' · ')
                    : 'Posyandu belum termuat'}
                </span>
              </p>
            </div>
          </div>

          <button type="button" className="sekunder self-start" onClick={kembali}>
            <Ikon nama="kembali" ukuran={17} />
            <span>Kembali</span>
          </button>
        </div>

        <dl className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-garis pt-3">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-padat text-teks-samar">Usia</dt>
            <dd className="m-0 text-padat font-semibold tabular-nums text-biru-950">
              {umur >= 0 ? `${umur} bulan` : '-'}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-padat text-teks-samar">Tanggal lahir</dt>
            <dd className="m-0 text-padat font-semibold tabular-nums text-biru-950">
              {tanggalLengkap(balita.tanggal_lahir)}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-padat text-teks-samar">Kunjungan</dt>
            <dd className="m-0 text-padat font-semibold tabular-nums text-biru-950">
              {baris.length} tercatat
            </dd>
          </div>
        </dl>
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

      <BarisPetak jumlah={3} label="Ringkasan balita">
        <Petak ikon="kunjungan" warna="biru" nilai={baris.length} label="Total kunjungan" />
        <Petak
          ikon="grafik"
          warna="teal"
          nilai={terakhir ? terakhir.pengukuran.berat_kg : '-'}
          satuan={terakhir ? 'kg' : undefined}
          label="Berat terakhir"
        />
        <Petak
          ikon="info"
          warna="slate"
          nilai={
            <span className={`lencana-gizi w-fit ${kelasUkur(ukurTerakhir)}`}>
              {labelUkur(ukurTerakhir) ?? 'Belum dinilai'}
            </span>
          }
          label="Keterangan gizi terakhir"
          bantuan={{
            id: 'bantuan-gizi-riwayat',
            label: 'Penjelasan status gizi',
            teks: 'Dihitung server dari berat menurut umur. Muncul setelah kunjungan terkirim dan divalidasi petugas.',
          }}
        />
      </BarisPetak>

      {baris.length === 0 && !galat ? (
        <Kosong
          ikon="riwayat"
          judul="Belum ada kunjungan"
          teks="Hasil ukur yang dicatat akan muncul di sini beserta grafik berat badan."
          aksi={
            <button type="button" className="sekunder" onClick={kembali}>
              Kembali ke daftar balita
            </button>
          }
        />
      ) : (
        <>
          {denganUkur.length > 1 && (
            <div className="kartu p-4">
              <div className="kartu-judul">
                <h2>Berat badan</h2>
                <span className="text-padat text-teks-samar">
                  {tanggalPendek(denganUkur[0].tanggal_kunjungan)} –{' '}
                  {tanggalPendek(terakhir.tanggal_kunjungan)}
                </span>
              </div>
              <GrafikBeratRiwayat data={denganUkur} />
            </div>
          )}

          <div className="kartu">
            <div className="kartu-judul flex-wrap gap-2">
              <h2>Riwayat pengukuran</h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Pilih tahun rekap PDF"
                  value={tahunTerpilih}
                  onChange={(e) => setTahunPdf(e.target.value)}
                  disabled={mengunduhPdf}
                  className="w-auto min-w-[5.25rem] flex-none py-2 pr-7 pl-2.5 text-padat font-semibold text-biru-950"
                >
                  {daftarTahun.map((th) => (
                    <option key={th} value={th}>
                      {th}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={unduhRekapTahunan}
                  disabled={mengunduhPdf}
                >
                  <Ikon nama="unduh" ukuran={17} />
                  <span>{mengunduhPdf ? 'Menyiapkan PDF…' : `Unduh Rekap ${tahunTerpilih} (PDF)`}</span>
                </button>
              </div>
            </div>
            <div className="tabel-bungkus">
              <table className="tabel">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Berat</th>
                    <th>Tinggi</th>
                    <th>LiLA</th>
                    <th>Status BB/U</th>
                    <th aria-label="Tindakan" />
                  </tr>
                </thead>
                <tbody>
                  {baris.map((b) => (
                    <tr key={b.id}>
                      <td>{tanggalPendek(b.tanggal_kunjungan)}</td>
                      <td>{b.pengukuran ? `${b.pengukuran.berat_kg} kg` : '-'}</td>
                      <td>{b.pengukuran ? `${b.pengukuran.tinggi_cm ?? '-'} cm` : '-'}</td>
                      <td>{b.pengukuran ? `${b.pengukuran.lingkar_lengan_atas_cm ?? '-'} cm` : '-'}</td>
                      <td>
                        {!b.pengukuran ? (
                          <span className="lencana-gizi menunggu">Tidak hadir</span>
                        ) : b.pengukuran.status_bb_u || b.pengukuran.status_gizi ? (
                          <span className={`lencana-gizi ${kelasUkur(b.pengukuran)}`}>
                            {labelUkur(b.pengukuran)}
                          </span>
                        ) : b.pengukuran.sumber_status === 'acuan_tidak_tersedia' ? (
                          <span className="lencana-gizi acuan_tidak_tersedia">Acuan belum tersedia</span>
                        ) : b.divalidasi_oleh ? (
                          <span className="lencana-gizi menunggu">Sudah divalidasi</span>
                        ) : (
                          <span className="lencana-gizi menunggu">Menunggu Persetujuan Nakes</span>
                        )}
                      </td>
                      <td className="sel-aksi">
                        {admin ? (
                          <button
                            type="button"
                            className="sekunder"
                            onClick={() => bukaSuntingAdmin(b)}
                            aria-label={`Ubah kunjungan ${tanggalPendek(b.tanggal_kunjungan)}`}
                          >
                            Ubah
                          </button>
                        ) : b.pengukuran && !b.divalidasi_oleh && !nakes ? (
                          <button
                            type="button"
                            className="sekunder"
                            onClick={() => setSunting({ ...b.pengukuran })}
                            aria-label={`Ubah pengukuran ${tanggalPendek(b.tanggal_kunjungan)}`}
                          >
                            Ubah
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {denganPemeriksaan.length > 0 && (
            <div className="kartu">
              <div className="kartu-judul">
                <h2>Pemeriksaan & program</h2>
                <span className="text-padat text-teks-samar">
                  {denganPemeriksaan.length} kunjungan
                </span>
              </div>
              <div className="tabel-bungkus">
                <table className="tabel tabel-lentur tabel-kartu">
                  <thead>
                    <tr>
                      <th>Tanggal</th>
                      <th>KPSP</th>
                      <th>Kelas Ibu Balita</th>
                      <th>MBG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {denganPemeriksaan.map((b) => (
                      <tr key={b.id}>
                        <td data-label="Tanggal">{tanggalPendek(b.tanggal_kunjungan)}</td>
                        <td data-label="KPSP">{teksKpsp(b.kpsp)}</td>
                        <td data-label="Kelas Ibu Balita">{teksYaTidak(b.kelas_ibu_balita)}</td>
                        <td data-label="MBG">{teksYaTidak(b.mbg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {sunting && (
        <form className="kartu" onSubmit={simpanSunting}>
          <div className="kartu-judul">
            <h2>Ubah pengukuran</h2>
            <span className="lencana-gizi menunggu">Belum divalidasi</span>
          </div>
          <div className="grid gap-x-3 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
            <div className="bidang">
              <label htmlFor="u-berat">
                <span>Berat (kg)</span>
                <span className="wajib" aria-hidden="true">*</span>
              </label>
              <div className="wadah-satuan">
                <input
                  id="u-berat"
                name="berat_kg"

                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="cth. 9.45"
                  value={sunting.berat_kg}
                  onChange={(e) => ubahUkur('berat_kg', e.target.value)}
                  required
                />
                <span className="satuan">kg</span>
              </div>
            </div>
            <div className="bidang">
              <label htmlFor="u-tinggi">Tinggi (cm)</label>
              <div className="wadah-satuan">
                <input
                  id="u-tinggi"
                name="tinggi_cm"

                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="cth. 75.0"
                  value={sunting.tinggi_cm ?? ''}
                  onChange={(e) => ubahUkur('tinggi_cm', e.target.value)}
                />
                <span className="satuan">cm</span>
              </div>
            </div>
            <div className="bidang">
              <label htmlFor="u-lila">LiLA (cm)</label>
              <div className="wadah-satuan">
                <input
                  id="u-lila"
                name="lingkar_lengan_atas_cm"

                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="cth. 14.5"
                  value={sunting.lingkar_lengan_atas_cm ?? ''}
                  onChange={(e) => ubahUkur('lingkar_lengan_atas_cm', e.target.value)}
                />
                <span className="satuan">cm</span>
              </div>
            </div>
            <div className="bidang">
              <label htmlFor="u-kepala">Lingkar kepala (cm)</label>
              <div className="wadah-satuan">
                <input
                  id="u-kepala"
                name="lingkar_kepala_cm"

                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="cth. 45.0"
                  value={sunting.lingkar_kepala_cm ?? ''}
                  onChange={(e) => ubahUkur('lingkar_kepala_cm', e.target.value)}
                />
                <span className="satuan">cm</span>
              </div>
            </div>
          </div>
          <p className="text-padat text-teks-samar">
            Rentang wajar: berat {RENTANG.berat_kg[0]}–{RENTANG.berat_kg[1]} kg, tinggi{' '}
            {RENTANG.tinggi_cm[0]}–{RENTANG.tinggi_cm[1]} cm, lingkar kepala{' '}
            {RENTANG.lingkar_kepala_cm[0]}–{RENTANG.lingkar_kepala_cm[1]} cm, LiLA{' '}
            {RENTANG.lingkar_lengan_atas_cm[0]}–{RENTANG.lingkar_lengan_atas_cm[1]} cm.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="submit">
              <Ikon nama="simpan" ukuran={18} />
              Simpan perubahan
            </button>
            <button type="button" className="sekunder" onClick={() => setSunting(null)}>
              Batal
            </button>
          </div>
        </form>
      )}

      {suntingKunjungan && (
        <Modal
          judul="Edit Catatan Kunjungan"
          subjudul={`${namaBesar(balita.nama_lengkap)} · ${tanggalPendek(suntingKunjungan.tanggal_kunjungan)}`}
          onTutup={() => {
            if (!menyimpanKunjungan) setSuntingKunjungan(null)
          }}
        >
          <form onSubmit={simpanSuntingAdmin} className="flex flex-col gap-5 overflow-y-auto p-4">
            {galatSunting && (
              <div className="flex items-start gap-2 rounded-kecil border border-merah-100 bg-merah-100 px-3 py-2.5 text-padat font-semibold text-merah-800" role="alert">
                <Ikon nama="peringatan" ukuran={18} />
                <span>{galatSunting}</span>
              </div>
            )}

            {suntingKunjungan.divalidasi_oleh && (
              <div className="flex items-start gap-2 rounded-kecil border border-biru-100 bg-biru-50 px-3 py-2.5 text-padat text-biru-950">
                <Ikon nama="info" ukuran={17} className="mt-0.5 shrink-0 text-biru-700" />
                <span>
                  Kunjungan ini sudah divalidasi. Status gizi WHO (BB/U, TB/U, BB/TB) akan dihitung ulang otomatis setelah perubahan disimpan.
                </span>
              </div>
            )}

            <div className="flex flex-col gap-3">
              <div className="border-b border-garis pb-1.5 text-2xs font-bold uppercase tracking-[0.075em] text-aksen-biru-ink">
                Waktu &amp; Kehadiran
              </div>
              <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
                <div className="bidang">
                  <label htmlFor="ek-tanggal">
                    <span>Tanggal kunjungan</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="ek-tanggal"
                    name="tanggal_kunjungan"
                    type="date"
                    min={balita.tanggal_lahir ? String(balita.tanggal_lahir).slice(0, 10) : undefined}
                    max={tanggalHariIni()}
                    value={suntingKunjungan.tanggal_kunjungan}
                    onChange={(e) => ubahKolomKunjungan('tanggal_kunjungan', e.target.value)}
                    disabled={menyimpanKunjungan}
                    required
                  />
                  {balita.tanggal_lahir && suntingKunjungan.tanggal_kunjungan && (
                    <p className="petunjuk mt-1">
                      Usia saat kunjungan:{' '}
                      <strong>
                        {usiaBulan(balita.tanggal_lahir, suntingKunjungan.tanggal_kunjungan) >= 0
                          ? `${usiaBulan(balita.tanggal_lahir, suntingKunjungan.tanggal_kunjungan)} bulan`
                          : 'Tanggal tidak sah'}
                      </strong>
                    </p>
                  )}
                </div>

                <div className="bidang">
                  <label htmlFor="ek-status">
                    <span>Status kehadiran</span>
                    <span className="wajib" aria-hidden="true">*</span>
                  </label>
                  <select
                    id="ek-status"
                    value={suntingKunjungan.status_kehadiran}
                    onChange={(e) => ubahKolomKunjungan('status_kehadiran', e.target.value)}
                    disabled={menyimpanKunjungan}
                  >
                    <option value="hadir">Hadir</option>
                    <option value="tidak_hadir">Tidak hadir</option>
                  </select>
                </div>
              </div>
            </div>

            {suntingKunjungan.status_kehadiran === 'hadir' && (
              <div className="flex flex-col gap-3">
                <div className="border-b border-garis pb-1.5 text-2xs font-bold uppercase tracking-[0.075em] text-aksen-biru-ink">
                  Hasil Pengukuran
                </div>
                <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]">
                  <div className="bidang">
                    <label htmlFor="ek-berat">
                      <span>Berat badan (kg)</span>
                      <span className="wajib" aria-hidden="true">*</span>
                    </label>
                    <div className="wadah-satuan">
                      <input
                        id="ek-berat"
                        name="berat_kg"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="cth. 9.45"
                        value={suntingKunjungan.berat_kg}
                        onChange={(e) => ubahKolomKunjungan('berat_kg', e.target.value)}
                        disabled={menyimpanKunjungan}
                        required
                      />
                      <span className="satuan">kg</span>
                    </div>
                  </div>

                  <div className="bidang">
                    <label htmlFor="ek-tinggi">Tinggi / Panjang (cm)</label>
                    <div className="wadah-satuan">
                      <input
                        id="ek-tinggi"
                        name="tinggi_cm"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="cth. 75.0"
                        value={suntingKunjungan.tinggi_cm}
                        onChange={(e) => ubahKolomKunjungan('tinggi_cm', e.target.value)}
                        disabled={menyimpanKunjungan}
                      />
                      <span className="satuan">cm</span>
                    </div>
                  </div>

                  <div className="bidang">
                    <label htmlFor="ek-cara-ukur">Cara ukur tinggi</label>
                    <select
                      id="ek-cara-ukur"
                      value={suntingKunjungan.cara_ukur_tinggi}
                      onChange={(e) => ubahKolomKunjungan('cara_ukur_tinggi', e.target.value)}
                      disabled={menyimpanKunjungan}
                    >
                      <option value="terlentang">Telentang (PB)</option>
                      <option value="berdiri">Berdiri (TB)</option>
                    </select>
                  </div>

                  <div className="bidang">
                    <label htmlFor="ek-lila">LiLA (cm)</label>
                    <div className="wadah-satuan">
                      <input
                        id="ek-lila"
                        name="lingkar_lengan_atas_cm"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="cth. 14.5"
                        value={suntingKunjungan.lingkar_lengan_atas_cm}
                        onChange={(e) => ubahKolomKunjungan('lingkar_lengan_atas_cm', e.target.value)}
                        disabled={menyimpanKunjungan}
                      />
                      <span className="satuan">cm</span>
                    </div>
                  </div>

                  <div className="bidang">
                    <label htmlFor="ek-kepala">Lingkar kepala (cm)</label>
                    <div className="wadah-satuan">
                      <input
                        id="ek-kepala"
                        name="lingkar_kepala_cm"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="cth. 45.0"
                        value={suntingKunjungan.lingkar_kepala_cm}
                        onChange={(e) => ubahKolomKunjungan('lingkar_kepala_cm', e.target.value)}
                        disabled={menyimpanKunjungan}
                      />
                      <span className="satuan">cm</span>
                    </div>
                  </div>
                </div>
                <p className="m-0 text-2xs text-teks-samar">
                  Rentang wajar: berat {RENTANG.berat_kg[0]}–{RENTANG.berat_kg[1]} kg, tinggi{' '}
                  {RENTANG.tinggi_cm[0]}–{RENTANG.tinggi_cm[1]} cm, lingkar kepala{' '}
                  {RENTANG.lingkar_kepala_cm[0]}–{RENTANG.lingkar_kepala_cm[1]} cm, LiLA{' '}
                  {RENTANG.lingkar_lengan_atas_cm[0]}–{RENTANG.lingkar_lengan_atas_cm[1]} cm.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-3">
              <div className="border-b border-garis pb-1.5 text-2xs font-bold uppercase tracking-[0.075em] text-aksen-biru-ink">
                Pemeriksaan &amp; Program
              </div>
              <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]">
                <div className="bidang">
                  <label htmlFor="ek-kpsp">KPSP</label>
                  <select
                    id="ek-kpsp"
                    value={suntingKunjungan.kpsp}
                    onChange={(e) => ubahKolomKunjungan('kpsp', e.target.value)}
                    disabled={menyimpanKunjungan}
                  >
                    <option value="">Belum diperiksa</option>
                    <option value="sesuai">Sesuai</option>
                    <option value="meragukan">Meragukan</option>
                    <option value="penyimpangan">Penyimpangan</option>
                  </select>
                </div>

                <div className="bidang">
                  <label htmlFor="ek-kelas-ibu">Kelas Ibu Balita</label>
                  <select
                    id="ek-kelas-ibu"
                    value={suntingKunjungan.kelas_ibu_balita}
                    onChange={(e) => ubahKolomKunjungan('kelas_ibu_balita', e.target.value)}
                    disabled={menyimpanKunjungan}
                  >
                    <option value="">Belum dicatat</option>
                    <option value="true">Ya</option>
                    <option value="false">Tidak</option>
                  </select>
                </div>

                <div className="bidang">
                  <label htmlFor="ek-mbg">MBG</label>
                  <select
                    id="ek-mbg"
                    value={suntingKunjungan.mbg}
                    onChange={(e) => ubahKolomKunjungan('mbg', e.target.value)}
                    disabled={menyimpanKunjungan}
                  >
                    <option value="">Belum dicatat</option>
                    <option value="true">Ya</option>
                    <option value="false">Tidak</option>
                  </select>
                </div>
              </div>

              <div className="bidang">
                <label htmlFor="ek-catatan">Catatan kunjungan (opsional)</label>
                <input
                  id="ek-catatan"
                  name="catatan"
                  type="text"
                  maxLength={500}
                  autoComplete="off"
                  placeholder="Catatan tambahan kader atau admin"
                  value={suntingKunjungan.catatan}
                  onChange={(e) => ubahKolomKunjungan('catatan', e.target.value)}
                  disabled={menyimpanKunjungan}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-garis pt-4 max-dialog:flex-col-reverse max-dialog:[&>button]:w-full">
              <button
                type="button"
                className="sekunder"
                onClick={() => setSuntingKunjungan(null)}
                disabled={menyimpanKunjungan}
              >
                Batal
              </button>
              <button type="submit" disabled={menyimpanKunjungan}>
                <Ikon nama="simpan" ukuran={18} />
                <span>{menyimpanKunjungan ? 'Menyimpan…' : 'Simpan perubahan'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      <p className="text-padat text-teks-samar">
        {nakes
          ? 'Status gizi dihitung server saat kunjungan divalidasi di menu Validasi.'
          : admin
            ? 'Admin desa dapat menyunting catatan kunjungan dan pengukuran kapan saja; status gizi dihitung ulang otomatis untuk kunjungan tervalidasi.'
            : 'Status gizi dihitung server. Setelah divalidasi petugas, pengukuran tidak bisa diubah.'}
      </p>
    </Layar>
  )
}
