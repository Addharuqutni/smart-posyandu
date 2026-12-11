import { useEffect, useMemo, useState } from 'react'
import { cariBalitaWali, keluarWali, riwayatWali } from '../jaringan/api.js'
import { kelasStatus, kelasUkur, labelStatus, labelUkur } from '../logika/rentang.js'
import { inisial, namaBesar } from '../logika/nama.js'
import { usiaRingkas } from '../logika/waktu.js'
import { daftarTahunKunjungan, ringkasTahunan, saringKunjunganTahun } from '../logika/rekap-tahunan.js'
import { BarisPetak, Petak } from './Bersama.jsx'
import Ikon from './Ikon.jsx'
import KepalaPublik from './KepalaPublik.jsx'

// Generator PDF dimuat malas hanya saat tombol Unduh PDF ditekan agar bundel awal publik tetap ringan.
const muatPdfRekap = () => import('../logika/pdf-rekap-tahunan.js')

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function tanggal(iso) {
  if (!iso) return '—'
  const [t, b, h] = String(iso).split('-')
  return `${Number(h)} ${BULAN[Number(b) - 1] ?? b} ${t}`
}

function tanggalLengkap(iso) {
  if (!iso) return '—'
  const [t, b, h] = String(iso).split('-')
  return `${Number(h)} ${NAMA_BULAN[Number(b) - 1] ?? b} ${t}`
}

function angka(nilai) {
  return nilai == null ? '—' : String(nilai)
}

function angkaSatuan(nilai, satuan) {
  return nilai == null ? '—' : `${nilai} ${satuan}`
}

/** Jumlah hari sah untuk bulan (1–12) dan tahun tertentu (default tahun kabisat bila tahun belum dipilih). */
function jumlahHariBulan(bulan, tahun) {
  const b = Number(bulan)
  if (!b) return 31
  const t = Number(tahun) || 2024
  return new Date(t, b, 0).getDate()
}

/** Nama wali terdaftar; mundur ke nama ibu kandung bila relasi belum ada. */
function waliTeks(balita) {
  const daftar = Array.isArray(balita.wali) ? balita.wali : []
  const nama = daftar.map((w) => `${namaBesar(w.nama_lengkap)} (${String(w.hubungan).replaceAll('_', ' ')})`)
  if (!nama.length && balita.nama_ibu_kandung) nama.push(`${namaBesar(balita.nama_ibu_kandung)} (ibu kandung)`)
  return nama.length ? nama.join(', ') : null
}

/** Penjelasan status gizi dalam bahasa sehari-hari yang mudah dipahami orang tua. */
function panduanStatusAwam(kode, sumber) {
  if (kode === 'normal' || kode === 'gizi_baik') {
    return {
      ikon: 'centang',
      nada: 'border-hijau-300/60 bg-hijau-100/70 text-[var(--teks-aksen)]',
      judul: 'Berat badan anak sesuai usianya',
      saran: 'Pertahankan pola makan bergizi seimbang (protein hewani, sayur, buah) dan datang rutin ke Posyandu setiap bulan.',
    }
  }
  if (kode === 'kurang' || kode === 'gizi_kurang') {
    return {
      ikon: 'peringatan',
      nada: 'border-kuning-800/25 bg-kuning-100/80 text-kuning-800',
      judul: 'Berat badan sedikit di bawah rata-rata',
      saran: 'Perbanyak asupan makanan padat gizi (telur, ikan, ayam, tahu/tempe) dan konsultasikan pola makan anak dengan Bidan Desa atau kader Posyandu.',
    }
  }
  if (kode === 'sangat_kurang' || kode === 'gizi_buruk' || kode === 'gizi_buruk_berat') {
    return {
      ikon: 'peringatan',
      nada: 'border-merah-300 bg-merah-50 text-merah-800',
      judul: 'Perlu perhatian dan pendampingan segera',
      saran: 'Sebaiknya segera bawa anak berkonsultasi ke Bidan Desa atau Puskesmas agar mendapat pendampingan gizi yang tepat.',
    }
  }
  if (kode === 'risiko_lebih' || kode === 'gizi_lebih' || kode === 'risiko_gizi_lebih' || kode === 'obesitas') {
    return {
      ikon: 'info',
      nada: 'border-kuning-800/25 bg-kuning-100/80 text-kuning-800',
      judul: 'Berat badan di atas rata-rata usianya',
    }
  }
  if (sumber === 'acuan_tidak_tersedia') {
    return {
      ikon: 'info',
      nada: 'border-garis bg-latar text-teks-redup',
      judul: 'Keterangan gizi di luar tabel acuan balita (0–60 bulan)',
      saran: 'Hasil penimbangan tetap tersimpan. Untuk penilaian lanjutan, tanyakan langsung kepada Bidan Desa atau kader Posyandu.',
    }
  }
  return {
    ikon: 'info',
    nada: 'border-garis bg-latar text-teks-redup',
    judul: 'Belum ada keterangan gizi terakhir',
    saran: 'Keterangan gizi akan muncul otomatis setelah hasil penimbangan diperiksa dan disetujui petugas kesehatan.',
  }
}

/** Grafik berat inline: SVG interaktif polos, ramah HP/tablet/desktop tanpa Chart.js. */
function GrafikBerat({ kunjungan }) {
  const [aktif, setAktif] = useState(null)
  const titik = kunjungan.filter((k) => k.berat_kg != null)
  if (titik.length === 1) {
    return (
      <div className="kartu mb-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-kecil bg-hijau-100 text-[var(--teks-aksen)]" aria-hidden="true">
            <Ikon nama="grafik" ukuran={20} />
          </span>
          <div>
            <h2 className="m-0 text-dasar font-bold text-teks">Grafik berat badan</h2>
            <p className="mt-1 mb-0 text-padat leading-relaxed text-teks-redup">
              Baru ada 1 kali penimbangan tercatat ({tanggal(titik[0].tanggal_kunjungan)},{' '}
              <strong>{titik[0].berat_kg} kg</strong>). Grafik garis pertumbuhan akan muncul otomatis setelah penimbangan bulan berikutnya.
            </p>
          </div>
        </div>
      </div>
    )
  }
  if (titik.length < 2) return null

  const nilai = titik.map((k) => Number(k.berat_kg))
  const mentahMin = Math.min(...nilai)
  const mentahMaks = Math.max(...nilai)
  const rentang = mentahMaks - mentahMin
  const pad = rentang < 0.5 ? 0.5 : rentang * 0.18
  const yMin = Math.max(0, Math.floor((mentahMin - pad) * 2) / 2)
  const yMaks = Math.ceil((mentahMaks + pad) * 2) / 2
  const ySpan = Math.max(yMaks - yMin, 1)

  const W = 560
  const H = 205
  const kiri = 46
  const kanan = 18
  const atas = 28
  const bawah = 30
  const lebarPlot = W - kiri - kanan
  const tinggiPlot = H - atas - bawah

  const koordinat = titik.map((k, i) => {
    const berat = Number(k.berat_kg)
    const x = kiri + (i * lebarPlot) / (titik.length - 1)
    const y = atas + ((yMaks - berat) / ySpan) * tinggiPlot
    return { x, y, berat, tinggi: k.tinggi_cm, tanggal: k.tanggal_kunjungan, usia: k.usia_bulan, status: labelUkur(k) }
  })

  const jalurGaris = koordinat.map((t, i) => `${i === 0 ? 'M' : 'L'}${t.x.toFixed(1)},${t.y.toFixed(1)}`).join(' ')
  const dasarY = (atas + tinggiPlot).toFixed(1)
  const jalurArea = `${jalurGaris} L${koordinat.at(-1).x.toFixed(1)},${dasarY} L${koordinat[0].x.toFixed(1)},${dasarY} Z`

  const garisY = [0, 0.5, 1].map((p) => ({
    nilai: Number((yMin + p * ySpan).toFixed(1)),
    y: atas + (1 - p) * tinggiPlot,
  }))

  const langkahX = Math.max(1, Math.ceil(titik.length / 5))
  const labelX = koordinat.filter((_, i) => i === 0 || i === koordinat.length - 1 || i % langkahX === 0)
  const sorot = aktif != null ? koordinat[aktif] : koordinat.at(-1)

  return (
    <section className="kartu mb-4 text-[var(--teks-aksen)]" aria-labelledby="judul-grafik-berat">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="judul-grafik-berat" className="m-0 text-dasar font-bold text-teks">
            Grafik berat badan anak
          </h2>
          <p className="mt-0.5 mb-0 text-padat text-teks-redup">
            Garis naik menandakan berat badan bertambah. Ketuk titik untuk melihat rincian tiap bulan.
          </p>
        </div>
        <div className="rounded-kecil border border-garis bg-latar px-3 py-1.5 text-2xs text-teks-redup">
          <span className="font-semibold text-teks">{tanggal(sorot.tanggal)}</span>
          {' · '}
          <strong className="font-bold text-[var(--teks-aksen)] tabular-nums">{sorot.berat} kg</strong>
          {sorot.tinggi != null && <span className="tabular-nums"> · {sorot.tinggi} cm</span>}
          {sorot.status && <span> · {sorot.status}</span>}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mx-auto block h-auto w-full max-w-[720px]"
        role="img"
        aria-label={`Grafik berat badan dari ${angka(nilai[0])} kg sampai ${angka(nilai.at(-1))} kg`}
        onMouseLeave={() => setAktif(null)}
      >
        <defs>
          <linearGradient id="isi-grafik-wali" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.2" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {garisY.map((g, i) => (
          <g key={i}>
            <line
              x1={kiri}
              y1={g.y}
              x2={W - kanan}
              y2={g.y}
              stroke="var(--color-garis)"
              strokeWidth="1"
              strokeDasharray={i === 0 ? undefined : '4 4'}
            />
            <text x={kiri - 8} y={g.y + 4} textAnchor="end" fill="var(--color-teks-samar)" fontSize="12.5">
              {g.nilai}
            </text>
          </g>
        ))}

        <text x={kiri - 8} y={13} textAnchor="end" fill="var(--color-teks-samar)" fontSize="11.5" fontWeight="600">
          kg
        </text>

        <path d={jalurArea} fill="url(#isi-grafik-wali)" />
        <path
          d={jalurGaris}
          pathLength="1"
          className="garis-grafik"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {labelX.map((t, i) => (
          <text
            key={i}
            x={t.x}
            y={H - 8}
            textAnchor={t === koordinat[0] ? 'start' : t === koordinat.at(-1) ? 'end' : 'middle'}
            fill="var(--color-teks-samar)"
            fontSize="12"
          >
            {tanggal(t.tanggal)}
          </text>
        ))}

        {koordinat.map((t, i) => {
          const terpilih = aktif === i || (aktif == null && i === koordinat.length - 1)
          return (
            <g
              key={i}
              tabIndex={0}
              role="button"
              aria-label={`${tanggal(t.tanggal)}: ${t.berat} kg`}
              onMouseEnter={() => setAktif(i)}
              onFocus={() => setAktif(i)}
              onClick={() => setAktif(i)}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              <circle cx={t.x} cy={t.y} r="14" fill="transparent" />
              <circle
                cx={t.x}
                cy={t.y}
                r={terpilih ? 6 : 4.2}
                fill="currentColor"
                stroke="var(--color-kartu)"
                strokeWidth="2.2"
                className="titik-grafik"
                style={{ animationDelay: `${260 + i * 60}ms` }}
              />
            </g>
          )
        })}
      </svg>
    </section>
  )
}

export default function CekAnak({ kePublik }) {
  const [kunci, setKunci] = useState('')
  const [hari, setHari] = useState('')
  const [bulan, setBulan] = useState('')
  const [tahun, setTahun] = useState('')
  const [data, setData] = useState(null)
  const [galat, setGalat] = useState(null)
  const [memuat, setMemuat] = useState(true)
  const [mencari, setMencari] = useState(false)
  const [tahunPdf, setTahunPdf] = useState('')
  const [mengunduhPdf, setMengunduhPdf] = useState(false)
  const [galatPdf, setGalatPdf] = useState(null)

  // Rentang umur balita (0–84 bulan / 0–7 tahun penuh): mundur 7 tahun dari tahun berjalan.
  const tahunSekarang = new Date().getFullYear()
  const daftarTahun = Array.from({ length: 8 }, (_, i) => tahunSekarang - i)
  const maksHari = jumlahHariBulan(bulan, tahun)
  const daftarHari = Array.from({ length: maksHari }, (_, i) => i + 1)

  const teksKunci = kunci.trim()
  const sedangKetikNik = /^\d+$/.test(teksKunci)

  useEffect(() => {
    if (hari && Number(hari) > maksHari) setHari('')
  }, [hari, maksHari])

  useEffect(() => {
    let hidup = true
    riwayatWali()
      .then((hasil) => { if (hidup) setData(hasil) })
      .catch(() => { if (hidup) setData(null) })
      .finally(() => { if (hidup) setMemuat(false) })
    return () => { hidup = false }
  }, [])

  async function cari(peristiwa) {
    peristiwa.preventDefault()
    setGalat(null)

    if (!teksKunci) {
      setGalat('Silakan isi nama lengkap anak atau 16 digit NIK anak terlebih dahulu.')
      return
    }
    if (sedangKetikNik && teksKunci.length !== 16) {
      setGalat(`NIK anak harus tepat 16 digit angka (baru terisi ${teksKunci.length} digit). Bila ingin mencari pakai nama, ketik nama lengkap anak.`)
      return
    }
    if (!hari || !bulan || !tahun) {
      setGalat('Silakan pilih tanggal, bulan, dan tahun lahir anak secara lengkap.')
      return
    }

    const h = String(hari).padStart(2, '0')
    const b = String(bulan).padStart(2, '0')
    const tanggalLahir = `${tahun}-${b}-${h}`

    setMencari(true)
    try {
      await cariBalitaWali(teksKunci, tanggalLahir)
      setData(await riwayatWali())
      setKunci('')
      setHari('')
      setBulan('')
      setTahun('')
    } catch (salah) {
      setData(null)
      setGalat(
        salah.status === 429
          ? 'Terlalu banyak percobaan pencarian. Silakan tunggu 15 menit lalu coba lagi.'
          : salah.status >= 500
            ? 'Server sedang sibuk atau bermasalah. Coba beberapa saat lagi.'
            : 'Data anak belum ditemukan. Pastikan ejaan nama (atau 16 digit NIK) dan tanggal lahir sudah sesuai Buku KIA / Kartu Keluarga.',
      )
    } finally {
      setMencari(false)
    }
  }

  async function keluar() {
    try { await keluarWali() } catch { /* cookie kedaluwarsa sendiri */ }
    setData(null)
    setGalat(null)
    setGalatPdf(null)
    setTahunPdf('')
    setKunci('')
    setHari('')
    setBulan('')
    setTahun('')
  }

  const daftarTahunPdf = useMemo(() => {
    if (!data?.kunjungan?.length) return []
    return daftarTahunKunjungan(data.kunjungan)
  }, [data])

  const tahunPdfTerpilih = daftarTahunPdf.includes(tahunPdf) ? tahunPdf : (daftarTahunPdf[0] ?? '')

  async function unduhRekapPdf() {
    if (!data || !tahunPdfTerpilih || mengunduhPdf) return
    setGalatPdf(null)
    setMengunduhPdf(true)
    try {
      const barisTahun = saringKunjunganTahun(data.kunjungan, tahunPdfTerpilih, data.balita?.tanggal_lahir)
      const ringkasTahun = ringkasTahunan(barisTahun)
      const akhir = ringkasTahun.ukurTerakhir
      const catatanAwam = panduanStatusAwam(
        akhir?.status_bb_u ?? akhir?.status_gizi ?? null,
        akhir?.sumber_status ?? null,
      )
      const { unduhPdfRekapTahunan } = await muatPdfRekap()
      await unduhPdfRekapTahunan({
        mode: 'wali',
        tahun: tahunPdfTerpilih,
        balita: data.balita,
        wali: data.balita.wali ?? [],
        ibuKandung: data.balita.nama_ibu_kandung ?? null,
        kunjungan: data.kunjungan,
        catatanAwam,
      })
    } catch {
      setGalatPdf('Gagal menyiapkan berkas PDF. Silakan coba lagi.')
    } finally {
      setMengunduhPdf(false)
    }
  }

  const statusKodeTerakhir = data
    ? (data.ringkasan.status_bb_u_terakhir ?? data.ringkasan.status_gizi_terakhir)
    : null
  const labelGiziTerakhir = data
    ? (labelStatus(statusKodeTerakhir, data.ringkasan.sumber_status_terakhir) ?? 'Belum ada')
    : 'Belum ada'
  const kelasGiziTerakhir = data
    ? kelasStatus(statusKodeTerakhir, data.ringkasan.sumber_status_terakhir)
    : 'menunggu'
  const panduan = data ? panduanStatusAwam(statusKodeTerakhir, data.ringkasan.sumber_status_terakhir) : null
  const kunjunganTerbaruDulu = data ? [...data.kunjungan].reverse() : []
  const selisihBerat = data?.ringkasan?.perubahan_berat_kg

  return (
    <div className="editorial kanal-publik min-h-dvh bg-latar text-teks font-sans antialiased selection:bg-emas/30 selection:text-hijau-tua">
      <KepalaPublik
        aksi={
          <button
            type="button"
            onClick={kePublik}
            aria-label="Kembali ke Beranda"
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-kecil border border-white/25 bg-white/10 px-3 text-padat font-semibold text-white shadow-none transition-colors duration-150 ease-ui hover:border-emas/60 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emas-muda"
          >
            <Ikon nama="kembali" ukuran={15} />
            <span className="whitespace-nowrap max-mini:hidden">Beranda</span>
          </button>
        }
      />

      <main id="isi-utama" className="mx-auto max-w-lebar px-6 pt-7 pb-16 max-sempit:px-4 max-sempit:pt-5 max-sempit:pb-12">
        <div className="mb-6 border-b border-garis pb-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-hijau-300/60 bg-hijau-100 px-3 py-1 text-2xs font-bold text-[var(--teks-aksen)]">
            <Ikon nama="anak" ukuran={14} />
            <span>Layanan Orang Tua &amp; Wali</span>
          </span>
          <h1
            id="judul-utama"
            tabIndex={-1}
            className="m-0 mt-2.5 text-panggung-kecil font-extrabold tracking-[-0.025em] text-teks focus:outline-none"
          >
            Cek Perkembangan Anak
          </h1>
          <p className="mt-1.5 mb-0 max-w-[64ch] text-isi leading-relaxed text-teks-redup">
            Pantau catatan berat badan, tinggi badan, grafik pertumbuhan, dan keterangan gizi anak dari hasil Posyandu desa.
          </p>
        </div>

        {memuat && (
          <div className="kartu flex items-center gap-3 p-6" role="status" aria-live="polite">
            <span className="size-6 shrink-0 rounded-full border-2 border-hijau-800 border-t-transparent motion-safe:animate-spin" aria-hidden="true" />
            <span className="text-isi font-medium text-teks-redup">Memeriksa sesi pencarian anak…</span>
          </div>
        )}

        {!data && !memuat && (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
            {/* Kolom utama: Form pencarian 2 langkah */}
            <form className="rounded-sedang border border-garis bg-kartu p-5 shadow-halus sm:p-7" onSubmit={cari} noValidate>
              <div className="mb-5 flex items-start gap-3 border-b border-garis pb-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-kecil border border-hijau-300/60 bg-hijau-100 text-[var(--teks-aksen)]" aria-hidden="true">
                  <Ikon nama="cari" ukuran={21} />
                </span>
                <div>
                  <h2 className="m-0 text-subjudul font-bold leading-snug text-teks">Cari Data Anak Anda</h2>
                  <p className="mt-0.5 mb-0 text-padat text-teks-redup">
                    Isi 2 data di bawah sesuai <strong>Buku KIA</strong> atau <strong>Kartu Keluarga (KK)</strong>.
                  </p>
                </div>
              </div>

              {galat && (
                <div className="mb-5 rounded-kecil border border-merah-200 bg-merah-50 p-4 text-padat text-merah-800" role="alert">
                  <div className="flex items-start gap-2.5 font-semibold">
                    <span className="mt-0.5 shrink-0 text-merah-700">
                      <Ikon nama="peringatan" ukuran={18} />
                    </span>
                    <span>{galat}</span>
                  </div>
                  <ul className="mt-2 mb-0 list-disc space-y-1 pl-7 text-2xs font-normal text-merah-800/90">
                    <li>Cek kembali ejaan nama anak sesuai KK atau Buku KIA.</li>
                    <li>Jika ada anak lain dengan nama yang sama, ketik <strong>16 digit NIK anak</strong>.</li>
                    <li>Bila baru pertama kali menimbang bulan ini, tunggu data diperiksa petugas Posyandu.</li>
                  </ul>
                </div>
              )}

              {/* Langkah 1: Nama / NIK */}
              <div className="flex flex-col">
                <label htmlFor="wali-kunci" className="flex items-center gap-2 text-padat font-bold text-teks">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-hijau-800 text-2xs font-bold text-white" aria-hidden="true">1</span>
                  <span>Nama lengkap atau 16 digit NIK anak</span>
                  <span className="text-merah-700" aria-hidden="true">*</span>
                </label>
                <input
                  id="wali-kunci"
                  name="kunci"
                  autoComplete="off"
                  required
                  maxLength={120}
                  className="mt-2 min-h-[48px] rounded-kecil border border-garis-kuat bg-kartu px-3.5 text-dasar text-teks"
                  placeholder="Contoh: Budi Santoso atau 330201..."
                  aria-describedby="wali-kunci-petunjuk"
                  value={kunci}
                  onChange={(e) => setKunci(e.target.value)}
                />
                <div id="wali-kunci-petunjuk" className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-2xs text-teks-samar">
                  <span>Boleh tulis nama lengkap anak; pakai 16 angka NIK bila ada nama kembar.</span>
                  {sedangKetikNik && (
                    <span className={`font-semibold tabular-nums ${teksKunci.length === 16 ? 'text-[var(--teks-aksen)]' : 'text-[var(--warna-aksen)]'}`}>
                      {teksKunci.length === 16 ? '16 digit NIK lengkap' : `${teksKunci.length} / 16 digit NIK`}
                    </span>
                  )}
                </div>
              </div>

              {/* Langkah 2: Tanggal lahir */}
              <fieldset className="m-0 mt-5 border-0 p-0">
                <legend className="mb-2 flex items-center gap-2 p-0 text-padat font-bold text-teks">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-hijau-800 text-2xs font-bold text-white" aria-hidden="true">2</span>
                  <span>Tanggal lahir anak</span>
                  <span className="text-merah-700" aria-hidden="true">*</span>
                </legend>
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-5 sm:col-span-3">
                    <label htmlFor="wali-hari" className="mb-1 block text-2xs font-semibold text-teks-redup">
                      Tanggal
                    </label>
                    <select
                      id="wali-hari"
                      required
                      value={hari}
                      onChange={(e) => setHari(e.target.value)}
                      className="min-h-[48px] w-full rounded-kecil border border-garis-kuat bg-kartu px-3 text-dasar font-medium text-teks"
                    >
                      <option value="">Tgl</option>
                      {daftarHari.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-7 sm:col-span-5">
                    <label htmlFor="wali-bulan" className="mb-1 block text-2xs font-semibold text-teks-redup">
                      Bulan
                    </label>
                    <select
                      id="wali-bulan"
                      required
                      value={bulan}
                      onChange={(e) => setBulan(e.target.value)}
                      className="min-h-[48px] w-full rounded-kecil border border-garis-kuat bg-kartu px-3 text-dasar font-medium text-teks"
                    >
                      <option value="">Pilih bulan</option>
                      {NAMA_BULAN.map((nama, idx) => (
                        <option key={idx + 1} value={idx + 1}>{nama}</option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-12 sm:col-span-4">
                    <label htmlFor="wali-tahun" className="mb-1 block text-2xs font-semibold text-teks-redup">
                      Tahun
                    </label>
                    <select
                      id="wali-tahun"
                      required
                      value={tahun}
                      onChange={(e) => setTahun(e.target.value)}
                      className="min-h-[48px] w-full rounded-kecil border border-garis-kuat bg-kartu px-3 text-dasar font-medium text-teks"
                    >
                      <option value="">Pilih tahun</option>
                      {daftarTahun.map((th) => (
                        <option key={th} value={th}>{th}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="mt-1.5 mb-0 text-2xs text-teks-samar">
                  Cukup pilih dari daftar di atas — tidak perlu mengetik tanda garis miring atau strip.
                </p>
              </fieldset>

              <button
                type="submit"
                className="mt-6 inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-sedang bg-hijau-800 px-6 text-dasar font-bold text-white shadow-kontrol transition-all duration-150 ease-ui hover:bg-hijau-tua active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hijau-800 disabled:cursor-progress disabled:opacity-70"
                disabled={mencari}
              >
                <Ikon nama="cari" ukuran={19} />
                <span>{mencari ? 'Sedang mencari data anak…' : 'Lihat Perkembangan Anak'}</span>
              </button>
            </form>

            {/* Kolom samping (desktop) / bawah (HP & tablet): Panduan singkat ramah awam */}
            <aside className="flex flex-col gap-4" aria-label="Panduan pencarian data anak">
              <div className="rounded-sedang border border-garis bg-kartu p-5 shadow-halus">
                <h2 className="m-0 flex items-center gap-2 text-dasar font-bold text-teks">
                  <Ikon nama="info" ukuran={18} className="text-[var(--teks-aksen)]" />
                  <span>Cara Cek Data Anak</span>
                </h2>
                <ol className="mt-3 mb-0 grid list-none gap-3 p-0 text-padat leading-relaxed text-teks-redup">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-hijau-100 text-2xs font-bold text-[var(--teks-aksen)]" aria-hidden="true">1</span>
                    <span>Siapkan <strong>Buku KIA</strong> atau <strong>Kartu Keluarga (KK)</strong> agar nama dan tanggal lahir tepat.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-hijau-100 text-2xs font-bold text-[var(--teks-aksen)]" aria-hidden="true">2</span>
                    <span>Ketik <strong>nama lengkap anak</strong> (atau 16 digit NIK bila ada nama kembar), lalu pilih <strong>tanggal lahirnya</strong>.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-hijau-100 text-2xs font-bold text-[var(--teks-aksen)]" aria-hidden="true">3</span>
                    <span>Hasil timbang yang tampil adalah catatan yang sudah <strong>diperiksa Bidan Desa / petugas kesehatan</strong>.</span>
                  </li>
                </ol>
              </div>

              <div className="rounded-sedang border border-hijau-300/50 bg-hijau-100/55 p-4 text-padat leading-relaxed text-teks-redup">
                <div className="flex items-start gap-2.5">
                  <Ikon nama="centang" ukuran={18} className="mt-0.5 shrink-0 text-[var(--teks-aksen)]" />
                  <div>
                    <strong className="block text-teks">Privasi Data Anak Terjaga</strong>
                    <p className="mt-0.5 mb-0 text-2xs leading-relaxed">
                      Halaman ini tidak menampilkan NIK, nomor HP, maupun alamat rumah. Sesi akan tertutup otomatis setelah 30 menit demi keamanan bersama.
                    </p>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}

        {data && (
          <>
            {/* Kartu identitas anak */}
            <section className="kartu masuk mb-4 flex flex-wrap items-center justify-between gap-4 p-5 max-sempit:p-4" aria-label="Identitas anak">
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <span
                  className={`grid size-13 shrink-0 place-items-center rounded-sedang border text-judul font-extrabold ${
                    data.balita.jenis_kelamin === 'laki-laki'
                      ? 'border-biru-100 bg-aksen-biru-tint text-aksen-biru-ink'
                      : 'border-merah-100 bg-aksen-rose-tint text-aksen-rose-ink'
                  }`}
                  aria-hidden="true"
                >
                  {inisial(data.balita.nama_lengkap)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="m-0 text-subjudul font-extrabold leading-tight text-teks">
                      {namaBesar(data.balita.nama_lengkap)}
                    </h2>
                    <span className="inline-flex items-center rounded-mikro border border-garis bg-latar px-2 py-0.5 text-2xs font-semibold text-teks-redup">
                      {data.balita.jenis_kelamin === 'laki-laki' ? 'Laki-laki' : 'Perempuan'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-padat text-teks-redup">
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--teks-aksen)]">
                      <Ikon nama="kalender" ukuran={14} />
                      <span>Usia {usiaRingkas(data.balita.tanggal_lahir) ?? '—'}</span>
                    </span>
                    <span aria-hidden="true" className="text-garis-kuat">·</span>
                    <span>Lahir {tanggalLengkap(data.balita.tanggal_lahir)}</span>
                    <span aria-hidden="true" className="text-garis-kuat">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Ikon nama="posyandu" ukuran={14} className="text-teks-samar" />
                      <span>{data.balita.nama_posyandu ?? 'Posyandu Desa'}</span>
                    </span>
                  </div>
                  {waliTeks(data.balita) && (
                    <p className="mt-1 mb-0 inline-flex items-center gap-1.5 text-2xs text-teks-samar [&_svg]:shrink-0">
                      <Ikon nama="balita" ukuran={14} />
                      <span>Orang tua / wali: {waliTeks(data.balita)}</span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="sekunder min-h-[44px] shrink-0 max-saku:w-full"
                onClick={keluar}
              >
                <Ikon nama="cari" ukuran={16} />
                <span>Cari anak lain</span>
              </button>
            </section>

            {/* Banner interpretasi status gizi dalam bahasa awam + tren berat badan */}
            {panduan && (
              <section
                className={`masuk mb-4 rounded-sedang border p-4 sm:p-5 ${panduan.nada}`}
                aria-label="Penjelasan kondisi gizi terakhir"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="mt-0.5 shrink-0" aria-hidden="true">
                      <Ikon nama={panduan.ikon} ukuran={21} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`lencana-gizi ${kelasGiziTerakhir}`}>{labelGiziTerakhir}</span>
                        <h3 className="m-0 text-dasar font-bold leading-snug text-current">{panduan.judul}</h3>
                      </div>
                      {panduan.saran && (
                        <p className="mt-1.5 mb-0 text-padat leading-relaxed opacity-90">{panduan.saran}</p>
                      )}
                    </div>
                  </div>
                  {selisihBerat != null && (
                    <span
                      className={`inline-flex shrink-0 self-start items-center gap-1.5 rounded-kecil border px-3 py-1.5 text-2xs font-bold tabular-nums ${
                        selisihBerat > 0
                          ? 'border-hijau-300 bg-kartu text-[var(--teks-aksen)]'
                          : selisihBerat < 0
                            ? 'border-merah-300 bg-kartu text-merah-800'
                            : 'border-garis bg-kartu text-teks-redup'
                      }`}
                    >
                      {selisihBerat > 0
                        ? `↑ Naik +${selisihBerat} kg dari kunjungan lalu`
                        : selisihBerat < 0
                          ? `↓ Turun ${Math.abs(selisihBerat)} kg dari kunjungan lalu`
                          : '• Berat tetap dari kunjungan lalu'}
                    </span>
                  )}
                </div>
              </section>
            )}

            {/* 4 kartu angka ringkas (2x2 di HP, 4 kolom di tablet/desktop) */}
            <div className="masuk masuk-1">
              <BarisPetak jumlah={4} label="Statistik perkembangan balita">
                <Petak
                  ikon="kunjungan"
                  warna="biru"
                  nilai={data.ringkasan.jumlah_kunjungan}
                  label="Kali ditimbang"
                />
                <Petak
                  ikon="grafik"
                  warna="teal"
                  nilai={angka(data.ringkasan.berat_terakhir_kg)}
                  satuan={data.ringkasan.berat_terakhir_kg != null ? 'kg' : undefined}
                  label="Berat terakhir"
                />
                <Petak
                  ikon="anak"
                  warna="hijau"
                  nilai={angka(data.ringkasan.tinggi_terakhir_cm)}
                  satuan={data.ringkasan.tinggi_terakhir_cm != null ? 'cm' : undefined}
                  label="Tinggi terakhir"
                />
                <Petak
                  ikon="info"
                  warna="slate"
                  nilai={<span className={`lencana-gizi ${kelasGiziTerakhir}`}>{labelGiziTerakhir}</span>}
                  label="Keterangan gizi"
                />
              </BarisPetak>
            </div>

            <GrafikBerat kunjungan={data.kunjungan} />

            {/* Riwayat kunjungan: kartu nyaman di HP, tabel rapi di tablet & desktop */}
            <section className="kartu" aria-labelledby="judul-riwayat-kunjungan">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="judul-riwayat-kunjungan" className="m-0 text-dasar font-bold text-teks">
                    Riwayat kunjungan
                  </h2>
                  <p className="mt-0.5 mb-0 text-2xs text-teks-samar">
                    Menampilkan hasil penimbangan yang sudah disetujui petugas, dari yang paling baru.
                  </p>
                </div>
                {data.kunjungan.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 max-saku:w-full">
                    <span className="rounded-mikro border border-garis bg-latar px-2.5 py-1 text-2xs font-semibold tabular-nums text-teks-redup">
                      {data.kunjungan.length} catatan
                    </span>
                    {daftarTahunPdf.length > 0 && (
                      <>
                        <select
                          aria-label="Pilih tahun rekap PDF"
                          value={tahunPdfTerpilih}
                          onChange={(e) => setTahunPdf(e.target.value)}
                          disabled={mengunduhPdf}
                          className="min-h-10 w-auto min-w-[5.25rem] flex-none rounded-kecil border border-garis-kuat bg-kartu py-1.5 pr-7 pl-2.5 text-padat font-semibold text-teks"
                        >
                          {daftarTahunPdf.map((th) => (
                            <option key={th} value={th}>
                              {th}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={unduhRekapPdf}
                          disabled={mengunduhPdf}
                          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-kecil bg-hijau-800 px-3.5 py-2 text-padat font-bold text-white shadow-kontrol transition-colors duration-150 ease-ui hover:bg-hijau-tua focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hijau-800 disabled:cursor-progress disabled:opacity-70 max-saku:flex-1"
                        >
                          <Ikon nama="unduh" ukuran={16} />
                          <span>{mengunduhPdf ? 'Menyiapkan PDF…' : `Unduh Rekap ${tahunPdfTerpilih} (PDF)`}</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {galatPdf && (
                <div className="mb-3 flex items-start gap-2 rounded-kecil border border-merah-200 bg-merah-50 px-3 py-2.5 text-padat font-semibold text-merah-800" role="alert">
                  <Ikon nama="peringatan" ukuran={17} />
                  <span>{galatPdf}</span>
                </div>
              )}

              {data.kunjungan.length === 0 ? (
                <div className="rounded-kecil border border-dashed border-garis-kuat bg-latar px-4 py-6 text-center">
                  <p className="m-0 text-isi font-semibold text-teks">Belum ada riwayat penimbangan yang tampil</p>
                  <p className="mx-auto mt-1 mb-0 max-w-[44ch] text-padat text-teks-redup">
                    Catatan Posyandu baru akan muncul di sini setelah diperiksa dan disetujui oleh Bidan Desa atau petugas kesehatan.
                  </p>
                </div>
              ) : (
                <>
                  {/* Tampilan HP & layar sempit (< 768px): kartu kunjungan agar sangat mudah dibaca orang awam */}
                  <div className="grid gap-3 md:hidden">
                    {kunjunganTerbaruDulu.map((k, i) => (
                      <article
                        key={`${k.tanggal_kunjungan}-${i}`}
                        className="rounded-kecil border border-garis bg-latar/50 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-garis pb-2.5">
                          <div>
                            <div className="text-padat font-bold text-teks">{tanggal(k.tanggal_kunjungan)}</div>
                            <div className="text-2xs text-teks-samar">
                              Usia {k.usia_bulan} bulan{i === 0 ? ' · Terbaru' : ''}
                            </div>
                          </div>
                          <span className={`lencana-gizi ${kelasUkur(k)}`}>
                            {labelUkur(k) ?? 'Belum dinilai'}
                          </span>
                        </div>
                        <dl className="m-0 mt-2.5 grid grid-cols-2 gap-2">
                          <div className="rounded-mikro border border-garis bg-kartu px-2.5 py-2">
                            <dt className="text-2xs font-medium text-teks-samar">Berat badan</dt>
                            <dd className="m-0 mt-0.5 text-padat font-bold tabular-nums text-teks">
                              {angkaSatuan(k.berat_kg, 'kg')}
                            </dd>
                          </div>
                          <div className="rounded-mikro border border-garis bg-kartu px-2.5 py-2">
                            <dt className="text-2xs font-medium text-teks-samar">Tinggi badan</dt>
                            <dd className="m-0 mt-0.5 text-padat font-bold tabular-nums text-teks">
                              {angkaSatuan(k.tinggi_cm, 'cm')}
                            </dd>
                          </div>
                          <div className="rounded-mikro border border-garis bg-kartu px-2.5 py-2">
                            <dt className="text-2xs font-medium text-teks-samar">Lingkar kepala</dt>
                            <dd className="m-0 mt-0.5 text-padat font-bold tabular-nums text-teks">
                              {angkaSatuan(k.lingkar_kepala_cm, 'cm')}
                            </dd>
                          </div>
                          <div className="rounded-mikro border border-garis bg-kartu px-2.5 py-2">
                            <dt className="text-2xs font-medium text-teks-samar">Lingkar lengan (LiLA)</dt>
                            <dd className="m-0 mt-0.5 text-padat font-bold tabular-nums text-teks">
                              {angkaSatuan(k.lingkar_lengan_atas_cm, 'cm')}
                            </dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>

                  {/* Tampilan Tablet & Desktop (>= 768px): tabel bersih tanpa terpotong */}
                  <div className="tabel-bungkus hidden md:block">
                    <table className="tabel tabel-lentur text-padat">
                      <thead>
                        <tr>
                          <th>Tanggal</th>
                          <th>Usia</th>
                          <th>Berat</th>
                          <th>Tinggi</th>
                          <th title="Lingkar kepala">L. Kepala</th>
                          <th title="Lingkar lengan atas (LiLA)">LiLA</th>
                          <th>Status gizi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {kunjunganTerbaruDulu.map((k, i) => (
                          <tr key={`${k.tanggal_kunjungan}-${i}`}>
                            <td>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="whitespace-nowrap font-semibold text-teks">
                                  {tanggal(k.tanggal_kunjungan)}
                                </span>
                                {i === 0 && (
                                  <span className="inline-flex rounded-mikro bg-hijau-100 px-1.5 py-0.5 text-2xs font-bold text-[var(--teks-aksen)]">
                                    Terbaru
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap tabular-nums">{k.usia_bulan} bulan</td>
                            <td className="whitespace-nowrap font-semibold tabular-nums">{angkaSatuan(k.berat_kg, 'kg')}</td>
                            <td className="whitespace-nowrap tabular-nums">{angkaSatuan(k.tinggi_cm, 'cm')}</td>
                            <td className="whitespace-nowrap tabular-nums">{angkaSatuan(k.lingkar_kepala_cm, 'cm')}</td>
                            <td className="whitespace-nowrap tabular-nums">{angkaSatuan(k.lingkar_lengan_atas_cm, 'cm')}</td>
                            <td>
                              <span className={`lencana-gizi ${kelasUkur(k)}`}>
                                {labelUkur(k) ?? 'Belum dinilai'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* Catatan penutup privasi */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-sedang border border-garis bg-kartu px-4 py-3 text-2xs text-teks-samar">
              <span>
                Bila menggunakan HP bersama, tekan <strong>Selesai</strong> setelah selesai melihat data anak.
              </span>
              <button type="button" className="sekunder min-h-10 max-saku:w-full" onClick={keluar}>
                Selesai &amp; cari anak lain
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
