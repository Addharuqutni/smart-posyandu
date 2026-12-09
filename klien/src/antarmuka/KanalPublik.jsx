import { useEffect, useMemo, useState } from 'react'
import { daftarKontenPublik, daftarPanduanPublik, daftarPosyanduPublik, tautanPanduan } from '../jaringan/api.js'
import {
  blokTanggal,
  formatJadwal,
  formatRentang,
  jadwalMendatang,
  jadwalPerPosyandu,
  pecahTanggalJam,
  wilayahPosyandu,
} from '../logika/konten-skema.js'
import { tanggalHariIni } from '../logika/waktu.js'
import Ikon from './Ikon.jsx'
import KepalaPublik from './KepalaPublik.jsx'

const LAYANAN_POSYANDU = [
  {
    ikon: 'grafik',
    judul: 'Penimbangan & Pengukuran',
    deskripsi: 'Berat badan, tinggi/panjang badan, dan lingkar kepala rutin untuk deteksi dini risiko stunting.',
  },
  {
    ikon: 'anak',
    judul: 'Imunisasi Dasar Lengkap',
    deskripsi: 'Vaksinasi berkala bersama Puskesmas dan Bidan Desa pembina sesuai tahapan usia anak.',
  },
  {
    ikon: 'rekap',
    judul: 'Vitamin A & PMT Pangan Lokal',
    deskripsi: 'Pemberian vitamin kapsul reguler dan makanan tambahan padat protein hewani dari desa.',
  },
  {
    ikon: 'akun',
    judul: 'Konsultasi KIA & Tumbuh Kembang',
    deskripsi: 'Konseling pengasuhan, MPASI, dan pemantauan berkala grafik KMS Buku KIA bersama kader.',
  },
]

const EDUKASI_KESEHATAN = [
  {
    kategori: 'MPASI & Nutrisi',
    judul: 'Kebutuhan Protein Hewani Esensial pada MPASI',
    ringkasan: 'Telur, ikan, ayam, dan daging merah mengandung asam amino kunci penunjang pacu tumbuh dan otak.',
    bacaan: 'Kenalkan sumber hewani sejak balita usia 6 bulan. Hindari hanya mengandalkan karbohidrat atau sayur.',
  },
  {
    kategori: 'Deteksi Dini',
    judul: 'Disiplin Pengukuran Bulanan Deteksi Garis 2T',
    ringkasan: 'Dua kali penimbangan berturut-turut tanpa kenaikan (2T) adalah alarm rujukan segera ke nakes.',
    bacaan: 'Bawa Buku KIA setiap posyandu. Kenaikan berat yang terpantau rutin adalah pelindung stunting terkuat.',
  },
  {
    kategori: 'Sanitasi & Air',
    judul: 'Akses Air Bersih & Pencegahan Diare Berulang',
    ringkasan: 'Infeksi saluran cerna akibat air atau sanitasi kotor menghambat total penyerapan nutrisi anak.',
    bacaan: 'Masak air hingga matang sempurna dan biasakan cuci tangan pakai sabun sebelum menyuapi balita.',
  },
]

const PANDUAN_PERAN_BAWAAN = [
  {
    kode: 'kader',
    ikon: 'kunjungan',
    peran: 'Kader Posyandu',
    judul: 'Panduan Kader Posyandu',
    deskripsi: 'Langkah mendaftar balita baru, mencatat penimbangan luring di tablet, melihat riwayat anak, dan sinkronisasi data.',
    nama_berkas: 'Panduan-Smart-Posyandu-Kader.pdf',
    format: 'PDF',
    ukuran_byte: null,
    tersedia: true,
  },
  {
    kode: 'nakes',
    ikon: 'cek',
    peran: 'Tenaga Kesehatan',
    judul: 'Panduan Tenaga Kesehatan (Nakes)',
    deskripsi: 'Tata cara memvalidasi kunjungan posyandu, memantau status gizi WHO, menyetujui jadwal publik, dan mencatat tindak lanjut.',
    nama_berkas: 'Panduan-Smart-Posyandu-Nakes.pdf',
    format: 'PDF',
    ukuran_byte: null,
    tersedia: true,
  },
  {
    kode: 'admin',
    ikon: 'rekap',
    peran: 'Admin Desa',
    judul: 'Panduan Admin Desa',
    deskripsi: 'Panduan kelola data balita & impor e-PPGBM, akun petugas, posyandu, konten kanal publik, rekap bulanan, dan cadangan data.',
    nama_berkas: 'Panduan-Smart-Posyandu-Admin.pdf',
    format: 'PDF',
    ukuran_byte: null,
    tersedia: true,
  },
]

const IKON_PANDUAN = {
  kader: 'kunjungan',
  nakes: 'cek',
  admin: 'rekap',
}

function formatUkuranBerkas(byte) {
  if (!Number.isFinite(byte) || byte <= 0) return null
  if (byte >= 1024 * 1024) return `${(byte / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
  return `${Math.max(1, Math.round(byte / 1024))} KB`
}

// Pemetaan ikon kartu layanan dari kata kunci judul. Ditelusuri berurutan;
// yang pertama cocok menang, jadi letakkan pola paling khas di atas.
const IKON_LAYANAN = [
  [/konsultasi|penyuluhan|edukasi|pendampingan/i, 'info'],
  [/imunisasi|vaksin|polio|campak/i, 'balita-hadir'],
  [/timbang|ukur|pertumbuhan|stunting|kms/i, 'grafik'],
  [/makanan|pmt|gizi|protein|suplemen|vitamin/i, 'makanan'],
  [/gigi|mulut/i, 'gigi'],
  [/ibu hamil|bumil|kehamilan|nifas/i, 'waktu'],
  [/pencatatan|pendaftaran|kartu|buku/i, 'kunjungan'],
]

function gerakTenang() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function keBagian(id) {
  const sasaran = document.getElementById(id)
  if (!sasaran) return
  sasaran.scrollIntoView({ behavior: gerakTenang() ? 'auto' : 'smooth', block: 'start' })
}

export default function KanalPublik({ keLogin, keCekAnak }) {
  const [daftarPos, setDaftarPos] = useState([])
  const [daftarKonten, setDaftarKonten] = useState([])
  const [daftarPanduan, setDaftarPanduan] = useState(PANDUAN_PERAN_BAWAAN)
  const [memuat, setMemuat] = useState(true)
  const [galat, setGalat] = useState(null)
  const [percobaan, setPercobaan] = useState(0)
  const [semuaEdukasi, setSemuaEdukasi] = useState(false)

  useEffect(() => {
    let hidup = true
    setMemuat(true)
    setGalat(null)
    Promise.all([
      daftarPosyanduPublik(),
      daftarKontenPublik(),
      daftarPanduanPublik().catch(() => null),
    ])
      .then(([resPos, resKonten, resPanduan]) => {
        if (!hidup) return
        setDaftarPos(resPos.posyandu ?? [])
        setDaftarKonten(resKonten.konten ?? [])
        if (Array.isArray(resPanduan?.panduan) && resPanduan.panduan.length > 0) {
          setDaftarPanduan(
            resPanduan.panduan.map((p) => ({
              ...p,
              ikon: IKON_PANDUAN[p.kode] ?? 'unduh',
            })),
          )
        }
      })
      .catch(() => {
        if (!hidup) return
        setGalat('Jadwal dan pengumuman belum bisa dimuat. Periksa koneksi internet lalu coba lagi.')
      })
      .finally(() => {
        if (hidup) setMemuat(false)
      })
    return () => {
      hidup = false
    }
  }, [percobaan])

  /* Parallax hero: digerakkan lewat CSS scroll-timeline bila didukung
     (Chrome 115+); fallback di sini supaya tablet/Safari tetap dapat efeknya.
     Rapi di prefers-reduced-motion: listener tidak dipasang sama sekali. */
  useEffect(() => {
    if (gerakTenang() || CSS.supports('animation-timeline: scroll()')) return
    const el = document.querySelector('[data-parallax]')
    if (!el) return
    let frame = 0
    const geser = () => {
      frame = 0
      el.style.transform = `translateY(${Math.min(window.scrollY * 0.28, 140)}px)`
    }
    const saatGulir = () => {
      if (!frame) frame = requestAnimationFrame(geser)
    }
    window.addEventListener('scroll', saatGulir, { passive: true })
    return () => {
      window.removeEventListener('scroll', saatGulir)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  const hariIni = tanggalHariIni()
  const { pengumuman, layanan, edukasi, jadwalTerdekat, jadwalPerPos } = useMemo(() => {
    const peng = []
    const layMentah = []
    const eduMentah = []
    for (const k of daftarKonten) {
      if (k.jenis === 'pengumuman') peng.push(k)
      else if (k.jenis === 'layanan') layMentah.push(k)
      else if (k.jenis === 'edukasi') eduMentah.push(k)
    }
    const lay = layMentah.length
      ? layMentah.map((k) => ({
          id: k.id,
          ikon: IKON_LAYANAN.find(([pola]) => pola.test(k.judul))?.[1] ?? 'centang',
          judul: k.judul,
          deskripsi: k.isi,
        }))
      : LAYANAN_POSYANDU
    const edu = eduMentah.length
      ? eduMentah.map((k) => ({
          id: k.id,
          kategori: k.kategori || 'Kesehatan',
          judul: k.judul,
          ringkasan: k.sumber_url ? `${k.isi.slice(0, 240).trimEnd()}…` : k.isi,
          tautan: k.sumber_url || null,
          bacaan: !k.sumber_url && k.tanggal
            ? `Catatan: ${formatRentang(k.tanggal)}`
            : k.sumber_url ? null : 'Konsultasikan lebih lanjut dengan Bidan Desa atau kader posyandu.',
        }))
      : EDUKASI_KESEHATAN
    return {
      pengumuman: peng,
      layanan: lay,
      edukasi: edu,
      jadwalTerdekat: jadwalMendatang(daftarKonten, hariIni).slice(0, 3),
      jadwalPerPos: jadwalPerPosyandu(daftarKonten, hariIni),
    }
  }, [daftarKonten, hariIni])
  const namaDesa = useMemo(() => daftarPos.find((p) => p.desa)?.desa ?? null, [daftarPos])
  const edukasiTampil = semuaEdukasi ? edukasi : edukasi.slice(0, 6)

  return (
    <div className="editorial kanal-publik min-h-dvh bg-latar text-teks font-sans antialiased selection:bg-emas/30 selection:text-hijau-tua">
      {/* 1. Bilah Kepala Publik: identitas desa + pintu petugas, satu bar.
          Toolbar aksesibilitas menempel di bawahnya (KepalaPublik). */}
      <KepalaPublik
        aksi={
          <>
            <a
              href="https://ketenger-baturraden.desa.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden min-h-11 items-center gap-1.5 rounded-kecil border border-white/25 px-3.5 text-padat font-semibold text-white no-underline transition-colors hover:border-emas/60 hover:bg-white/10 hover:text-white sempit:inline-flex"
            >
              <span>Portal Utama Desa</span>
              <span aria-hidden="true">↗</span>
            </a>
            <button
              type="button"
              onClick={keLogin}
              className="hidden min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-kecil bg-emas px-4 text-padat font-bold text-hijau-gelap shadow-kontrol transition-colors duration-150 ease-ui hover:bg-emas-muda active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emas-muda sempit:inline-flex"
            >
              <Ikon nama="masuk" ukuran={12} />
              <span className="whitespace-nowrap">Masuk Petugas</span>
            </button>
          </>
        }
      />

      {/* Ticker / Pita "Sekilas Info" berjalan horizontal.
          Isi diambil dari jadwal & pengumuman yang sudah tersetujui; tidak ada
          teks karangan. Dua salinan identik digeser -50% supaya mulus. */}
      <aside aria-label="Sekilas Info Desa" className="hidden overflow-hidden border-b border-garis bg-latar/90 text-teks sempit:block">
        <div className="mx-auto flex max-w-lebar items-center gap-3 px-6 py-2 text-2xs max-sempit:px-4">
          <span className="lencana-pil shrink-0">
            <span className="lencana-titik" aria-hidden="true" />
            <span>Sekilas Info</span>
          </span>
          <div className="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)]">
            <div className="pita-jalan">
              {[0, 1].map((salinan) => (
                <div
                  key={salinan}
                  className="flex shrink-0 items-center gap-8 pr-8"
                  aria-hidden={salinan === 1 ? 'true' : undefined}
                >
                  {(galat
                    ? ['Pengumuman desa belum dapat dimuat.']
                    : [
                        ...jadwalTerdekat.map((j) => `${j.judul} · ${formatJadwal(j.tanggal)}`),
                        ...pengumuman.map((p) => `${p.judul}${p.tanggal ? ` · ${formatRentang(p.tanggal)}` : ''}`),
                        ...(jadwalTerdekat.length || pengumuman.length
                          ? []
                          : ['Jadwal posyandu dan pengumuman warga akan tampil di sini.']),
                      ]
                  ).map((isi, i) => (
                    <span key={i} className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-teks-redup">
                      <span className="size-1.5 rounded-full bg-hijau-desa" aria-hidden="true" />
                      {isi}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-garis bg-kartu px-2.5 py-0.5 font-semibold tabular-nums text-[var(--teks-aksen)]">
            {formatJadwal(hariIni)}
          </span>
        </div>
      </aside>

      <main id="isi-utama">
        {/* 2. Hero: Asimetris, teks di kiri, papan jadwal terdekat di kanan */}
        {/* overflow-clip, bukan hidden: `hidden` membuat scroll container
            sendiri sehingga panel jadwal sticky tidak pernah menempel.
            Juga mengurung lapisan glow ber-inset negatif agar tidak bocor ke
            pita Sekilas Info di atasnya. */}
        <section className="relative overflow-clip border-b border-garis bg-[image:var(--latar-hero-desa)] text-white">
          <div className="latar-titik pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
          <div className="latar-gerak parallax-latar" data-parallax aria-hidden="true" />
          <div className="relative mx-auto grid max-w-lebar gap-10 px-6 pt-12 pb-14 max-sempit:px-4 max-sempit:pt-8 max-sempit:pb-10 lg:grid-cols-12 lg:items-center lg:gap-12 lg:pt-16 lg:pb-20">
            <div className="lg:col-span-7 masuk masuk-1">
              <span className="hidden max-w-full items-center gap-2 rounded-full border border-emas/45 bg-hijau-gelap/85 px-3.5 py-1.5 text-2xs font-bold tracking-[0.14em] text-emas-muda uppercase min-[360px]:inline-flex">
                <span className="size-1.5 shrink-0 rounded-full bg-emas" aria-hidden="true" />
                <span className="truncate">Kanal Kesehatan Balita Terpadu</span>
              </span>

              <h1
                id="judul-utama"
                tabIndex={-1}
                className="m-0 mt-4 text-panggung font-extrabold tracking-[-0.03em] text-balance text-white focus:outline-none"
              >
                {namaDesa
                  ? `Posyandu Desa ${namaDesa}: jadwal, layanan balita, dan edukasi gizi.`
                  : 'Data tumbuh kembang rapi, balita sehat bebas stunting.'}
              </h1>

              <p className="m-0 mt-4 max-w-[56ch] text-dasar leading-[1.65] text-pretty text-white/85">
                {namaDesa
                  ? `Akses resmi warga Desa ${namaDesa} untuk jadwal penimbangan tiap dusun, imunisasi dasar, vitamin, serta konsultasi gizi langsung dengan Bidan Desa dan kader.`
                  : 'Akses resmi warga untuk jadwal penimbangan tiap dusun, imunisasi dasar, vitamin, serta konsultasi gizi langsung dengan Bidan Desa dan kader.'}
              </p>

              <div className="mt-8 flex flex-col gap-3 mini:flex-row mini:items-center">
                <button
                  type="button"
                  onClick={keCekAnak}
                  className="inline-flex min-h-14 cursor-pointer items-center justify-center gap-2.5 rounded-sedang bg-emas px-5 text-dasar font-semibold text-hijau-gelap shadow-kontrol-naik transition-all duration-150 ease-ui hover:bg-emas-muda hover:shadow-timbul active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emas"
                >
                  <Ikon nama="grafik" ukuran={20} />
                  <span>Cek Perkembangan Anak</span>
                  <Ikon nama="panah-kanan" ukuran={18} />
                </button>

                <button
                  type="button"
                  onClick={() => keBagian('jadwal')}
                  className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2.5 rounded-sedang border border-white/40 bg-white/15 px-5 text-dasar font-semibold text-white shadow-halus transition-colors duration-150 ease-ui hover:bg-white/20 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Ikon nama="posyandu" ukuran={18} />
                  <span>Lihat Jadwal Posyandu</span>
                </button>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/15 pt-6 text-padat text-white/80">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Ikon nama="posyandu" ukuran={16} className="text-emas-muda" />
                  <span>
                    {memuat
                      ? 'Memuat data posyandu…'
                      : daftarPos.length > 0
                        ? `${daftarPos.length} Posyandu Dusun Aktif`
                        : 'Posyandu Terdata Desa'}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Ikon nama="unduh" ukuran={16} className="text-emas-muda" />
                  <span>Bawa Buku KIA &amp; Fotokopi KK</span>
                </div>
                <div className="flex items-center gap-2 font-semibold text-emas-muda">
                  <Ikon nama="centang" ukuran={16} />
                  <span>100% Bebas Biaya</span>
                </div>
              </div>
            </div>

            {/* Papan Jadwal Terdekat - Pinned saat layar digulir di desktop */}
            <div className="lg:col-span-5 masuk masuk-2 panel-pinned">
              <article
                className="relative overflow-hidden rounded-besar border border-white/70 bg-kartu shadow-naik"
                aria-labelledby="judul-jadwal-terdekat"
                aria-busy={memuat}
              >
                <header className="flex items-center justify-between gap-3 border-b border-hijau-gelap/20 bg-hijau-800 px-5 py-3.5 text-white">
                  <div className="flex items-center gap-2">
                    <Ikon nama="waktu" ukuran={16} className="text-emas-muda" />
                    <h2
                      id="judul-jadwal-terdekat"
                      className="m-0 text-2xs font-bold tracking-[0.1em] text-white uppercase"
                    >
                      Jadwal Terdekat
                    </h2>
                  </div>
                  <span className="rounded-mikro bg-emas/15 px-2 py-0.5 text-2xs font-semibold text-emas-muda">
                    {jadwalTerdekat.length > 0 ? `${jadwalTerdekat.length} kegiatan` : 'Kalender Desa'}
                  </span>
                </header>

                {jadwalTerdekat.length > 0 ? (
                  <ol role="list" className="m-0 list-none divide-y divide-garis p-0">
                    {jadwalTerdekat.map((j, i) => {
                      const t = pecahTanggalJam(j.tanggal)
                      const blok = blokTanggal(t.tanggal)
                      return (
                        <li
                          key={j.id}
                          className={`flex items-center gap-4 px-5 py-3.5 text-teks ${
                            i === 0 ? 'bg-hijau-100' : ''
                          }`}
                        >
                          <div
                            className={`flex size-12 shrink-0 flex-col items-center justify-center rounded-kecil border tabular-nums ${
                              i === 0
                                ? 'border-hijau-800 bg-hijau-800 text-white'
                                : 'border-garis bg-kartu text-[var(--teks-aksen)]'
                            }`}
                          >
                            <span className="text-subjudul leading-none font-bold">
                              {blok?.hari ?? '-'}
                            </span>
                            <span className="mt-0.5 text-2xs leading-none font-semibold uppercase opacity-80">
                              {blok?.bulan ?? ''}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="m-0 text-padat leading-snug font-bold text-[var(--teks-aksen)]">
                              {j.judul}
                            </p>
                            <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-1.5 text-2xs text-teks-samar">
                              <span className="font-semibold tabular-nums text-[var(--teks-aksen-lembut)]">
                                {t.jam ? `${t.jam.replace(':', '.')} WIB` : 'Waktu menyusul'}
                              </span>
                              {j.kategori && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{j.kategori}</span>
                                </>
                              )}
                            </p>
                          </div>

                          {i === 0 && (
                            <span className="shrink-0 rounded-mikro bg-hijau-100 px-2 py-0.5 text-2xs font-bold text-[var(--teks-aksen)]">
                              Terdekat
                            </span>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <div className="p-6 text-center">
                    <span className="mx-auto mb-2 grid size-10 place-items-center rounded-full bg-emas/10 text-[var(--teks-aksen-lembut)]" aria-hidden="true">
                      <Ikon nama="waktu" ukuran={20} />
                    </span>
                    <p className="m-0 text-padat leading-relaxed text-teks-redup">
                      {memuat
                        ? 'Memuat jadwal terdekat…'
                        : galat
                          ? 'Jadwal belum bisa dimuat. Lihat papan pengumuman dusun atau tanya kader.'
                          : 'Belum ada jadwal yang tayang. Jadwal baru muncul setelah disetujui petugas kesehatan.'}
                    </p>
                  </div>
                )}

                <footer className="flex items-center gap-2 border-t border-garis bg-latar/80 px-5 py-3 text-2xs leading-relaxed text-teks-redup">
                  <Ikon nama="info" ukuran={14} className="shrink-0 text-[var(--teks-aksen-lembut)]" />
                  <span>Bawa Buku KIA dan fotokopi KK saat datang ke lokasi pelayanan.</span>
                </footer>
              </article>
            </div>
          </div>
        </section>

        {/* Bagian A: Pengumuman & Agenda Desa */}
        <section
          id="pengumuman"
          aria-labelledby="judul-pengumuman"
          aria-busy={memuat}
          className="border-b border-garis bg-kartu py-14 max-sempit:py-10"
        >
          <div className="mx-auto max-w-lebar px-6 max-sempit:px-4">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="judul-pengumuman" className="rubrik">
                  Pengumuman Desa
                </h2>
              </div>
              {!memuat && !galat && pengumuman.length > 0 && (
                <span className="rounded-full border border-garis bg-kartu px-3 py-1 text-2xs font-bold tabular-nums text-[var(--teks-aksen)]">
                  {pengumuman.length} Pemberitahuan
                </span>
              )}
            </div>

            {galat ? (
              <div className="rounded-sedang border border-merah-200/80 bg-merah-50 p-5" role="alert">
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-merah-100 text-merah-700" aria-hidden="true">
                    <Ikon nama="peringatan" ukuran={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="m-0 text-dasar font-bold text-merah-900">Kendala Memuat Pengumuman</h3>
                    <p className="m-0 mt-1 text-padat leading-relaxed text-merah-800">{galat}</p>
                    <button
                      type="button"
                      className="mt-3.5 inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-kecil border border-merah-300 bg-kartu px-4 py-1.5 text-padat font-bold text-merah-800 transition-colors hover:bg-merah-50 active:bg-merah-100"
                      onClick={() => setPercobaan((n) => n + 1)}
                      disabled={memuat}
                    >
                      <Ikon nama="sinkron" ukuran={14} />
                      <span>{memuat ? 'Mencoba…' : 'Coba Muat Ulang'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : memuat ? (
              <div className="rounded-sedang border border-dashed border-garis-kuat bg-latar px-5 py-10 text-center" role="progressbar" aria-label="Memuat pengumuman desa">
                <div className="mx-auto mb-3 size-7 rounded-full border-2 border-hijau-700 border-t-transparent motion-safe:animate-spin" aria-hidden="true" />
                <p className="m-0 text-padat font-medium text-teks-samar">Memuat pengumuman desa…</p>
              </div>
            ) : pengumuman.length === 0 ? (
              <div className="rounded-sedang border border-dashed border-garis-kuat bg-latar px-6 py-10 text-center">
                <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-emas/15 text-[var(--teks-aksen)]" aria-hidden="true">
                  <Ikon nama="info" ukuran={22} />
                </span>
                <h3 className="m-0 text-dasar font-bold text-[var(--teks-aksen)]">Tidak Ada Pengumuman Khusus</h3>
                <p className="mx-auto mt-1.5 mb-0 max-w-[48ch] text-padat leading-relaxed text-teks-redup">
                  Pelayanan posyandu berlangsung rutin sesuai jadwal bulanan. Apabila ada perubahan waktu atau tempat, pemberitahuan resmi desa akan terbit di sini.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-sedang border border-emas/30 bg-kartu">
                <ul role="list" className="m-0 list-none divide-y divide-garis p-0">
                  {pengumuman.map((p) => (
                    <li
                      key={p.id}
                      className={`grid gap-2 border-l-2 p-5 pl-[1.125rem] max-sempit:p-4 sempit:grid-cols-[11rem_1fr] sempit:gap-6 ${
                        p.penting
                          ? 'border-l-emas bg-aksen-amber-tint/70'
                          : 'border-l-transparent transition-colors duration-150 ease-ui hover:border-l-hijau-desa/40 hover:bg-latar/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2 sempit:flex-col sempit:items-start sempit:gap-1.5">
                        <span className="text-2xs leading-snug font-bold tracking-[0.01em] text-[var(--warna-aksen)] tabular-nums">
                          {formatRentang(p.tanggal) ?? 'Informasi'}
                        </span>
                        {p.penting && (
                          <span className="inline-flex items-center gap-1 rounded-mikro bg-kuning-100 px-2 py-0.5 text-2xs font-bold text-kuning-800 ring-1 ring-kuning-800/20">
                            <Ikon nama="peringatan" ukuran={12} />
                            Wajib Hadir
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="m-0 text-dasar font-bold text-[var(--teks-aksen)]">{p.judul}</h3>
                        <p className="m-0 mt-1.5 max-w-[72ch] text-isi leading-relaxed text-teks-redup">{p.isi}</p>
                        {p.kategori && (
                          <span className="mt-2.5 inline-block text-2xs font-semibold tracking-wider text-[var(--teks-aksen-lembut)] uppercase">
                            Kategori: {p.kategori}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Bagian B: Jadwal & Lokasi Tiap Dusun (Bidang Gelap) */}
        <section
          id="jadwal"
          aria-labelledby="judul-jadwal"
          aria-busy={memuat}
          className="muncul bagian-tunda relative border-b border-hijau-gelap bg-hijau-800 bg-[radial-gradient(44rem_26rem_at_96%_104%,rgb(20_184_166_/_0.16),transparent_64%)] py-14 text-white max-sempit:py-10"
        >
          <div className="mx-auto max-w-lebar px-6 max-sempit:px-4">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="judul-jadwal" className="rubrik rubrik-terang text-white">
                  {namaDesa ? `Posyandu Dusun Desa ${namaDesa}` : 'Posyandu Dusun'}
                </h2>
              </div>
              <p className="m-0 text-2xs font-semibold text-white/75">
                Terverifikasi petugas kesehatan desa
              </p>
            </div>

            {memuat ? (
              <div className="rounded-sedang border border-white/15 bg-[color-mix(in_srgb,var(--color-hijau-gelap)_55%,transparent)] p-8 text-center text-padat text-white/80" role="progressbar" aria-label="Memuat daftar posyandu desa">
                <div className="mx-auto mb-3 size-7 rounded-full border-2 border-emas-muda border-t-transparent motion-safe:animate-spin" aria-hidden="true" />
                Memuat daftar posyandu desa…
              </div>
            ) : galat ? (
              <div className="rounded-sedang border border-white/15 bg-[color-mix(in_srgb,var(--color-hijau-gelap)_55%,transparent)] p-6 text-center" role="alert">
                <h3 className="m-0 text-dasar font-bold text-white">Jadwal Belum Dapat Dimuat</h3>
                <p className="mx-auto mt-2 mb-0 max-w-[46ch] text-padat text-white/80">
                  Sambungan ke pangkalan data terputus. Silakan coba kembali atau hubungi kader posyandu dusun setempat.
                </p>
                <button
                  type="button"
                  className="mt-4 inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-kecil border border-white/30 bg-white/10 px-5 text-padat font-semibold text-white shadow-none transition-colors hover:bg-white/20 active:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
                  onClick={() => setPercobaan((n) => n + 1)}
                  disabled={memuat}
                >
                  <Ikon nama="sinkron" ukuran={14} />
                  <span>{memuat ? 'Mencoba…' : 'Coba Lagi'}</span>
                </button>
              </div>
            ) : daftarPos.length === 0 ? (
              <div className="rounded-sedang border border-white/15 bg-[color-mix(in_srgb,var(--color-hijau-gelap)_55%,transparent)] p-6 text-center">
                <h3 className="m-0 text-dasar font-bold text-white">Belum Ada Posyandu Terdata</h3>
                <p className="mx-auto mt-2 mb-0 max-w-[46ch] text-padat text-white/80">
                  Data posyandu dusun akan tampil di sini setelah didaftarkan oleh admin desa.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {daftarPos.map((pos) => {
                  const jadwal = jadwalPerPos.get(pos.id)
                  return (
                    <article
                      key={pos.id}
                      className="flex flex-col justify-between rounded-sedang border border-white/15 bg-[color-mix(in_srgb,var(--color-hijau-gelap)_62%,transparent)] p-5 shadow-kontrol transition-colors duration-200 ease-ui hover:border-emas/40 hover:bg-[color-mix(in_srgb,var(--color-hijau-gelap)_80%,transparent)]"
                    >
                      <header>
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="m-0 text-dasar font-bold tracking-tight text-white">
                            {pos.nama}
                          </h3>
                          {jadwal ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-mikro bg-hijau-100 px-2 py-0.5 text-2xs font-bold text-[var(--teks-aksen)]">
                              <Ikon nama="centang" ukuran={11} />
                              Terjadwal
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center rounded-mikro border border-white/25 px-2 py-0.5 text-2xs font-semibold text-white/90">
                              Menyusul
                            </span>
                          )}
                        </div>
                        <p className="m-0 mt-1 text-padat text-white/70">{wilayahPosyandu(pos)}</p>
                      </header>

                      <div className="mt-4 flex items-start gap-2.5 border-t border-white/10 pt-3.5">
                        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-mikro bg-white/10 text-emas-muda" aria-hidden="true">
                          <Ikon nama="waktu" ukuran={14} />
                        </span>
                        {jadwal ? (
                          <div className="min-w-0 flex-1">
                            <p className="m-0 text-padat leading-snug font-semibold text-white">
                              {jadwal.judul}
                            </p>
                            <p className="m-0 mt-0.5 text-padat tabular-nums text-white/80">
                              {formatJadwal(jadwal.tanggal)}
                            </p>
                          </div>
                        ) : (
                          <div className="min-w-0 flex-1">
                            <p className="m-0 text-padat font-medium text-emas-muda/80">Jadwal bulan ini belum diumumkan</p>
                            <p className="m-0 text-2xs text-emas-muda/70">Konfirmasi langsung ke kader RW setempat</p>
                          </div>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* Bagian C: Layanan Rutin Balita - Format Grid Kartu Layanan Portal Desa */}
        <section
          id="layanan"
          aria-labelledby="judul-layanan"
          className="muncul bagian-tunda border-b border-garis bg-latar py-14 max-sempit:py-10"
        >
          <div className="mx-auto max-w-lebar px-6 max-sempit:px-4">
            <div className="mb-8 text-center sm:mb-10">
              <h2 id="judul-layanan" className="rubrik text-teks">
                Layanan Rutin Posyandu Balita
              </h2>
              <p className="mx-auto mt-3 max-w-[62ch] text-isi leading-relaxed text-teks-redup">
                Seluruh balita usia 0-59 bulan berhak mendapatkan paket lengkap pemantauan pertumbuhan dan perlindungan kesehatan berkala tanpa dipungut biaya.
              </p>
            </div>

            <ol role="list" className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {layanan.map((lay) => (
                <li
                  key={lay.id ?? lay.judul}
                  className="group flex flex-col justify-between rounded-sedang border border-garis bg-kartu p-6 shadow-sm transition-all duration-180 ease-ui hover:-translate-y-0.5 hover:border-hijau-desa/40 hover:shadow-md"
                >
                  <div>
                    <span className="mb-3.5 grid size-11 place-items-center rounded-kecil bg-hijau-desa text-white shadow-sm transition-colors duration-180 ease-ui group-hover:bg-hijau-800" aria-hidden="true">
                      <Ikon nama={lay.ikon} ukuran={20} />
                    </span>
                    <h3 className="m-0 text-dasar font-bold leading-snug text-teks">{lay.judul}</h3>
                    <p className="m-0 mt-2 text-isi leading-relaxed text-teks-redup">{lay.deskripsi}</p>
                  </div>
                  <div className="mt-4 border-t border-garis pt-3">
                    <span className="inline-flex items-center gap-1.5 text-2xs font-bold text-[var(--teks-aksen-lembut)]">
                      <Ikon nama="centang" ukuran={13} className="text-[var(--teks-aksen-lembut)]" />
                      <span>Standar Pelayanan Desa</span>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Bagian D: Edukasi & Pencegahan */}
        <section
          id="edukasi"
          aria-labelledby="judul-edukasi"
          className="muncul bagian-tunda border-b border-garis bg-kartu py-14 max-sempit:py-10"
        >
          <div className="mx-auto max-w-lebar px-6 max-sempit:px-4">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="judul-edukasi" className="rubrik">
                  Edukasi &amp; Pencegahan
                </h2>
              </div>
              <span className="rounded-full border border-emas/40 bg-emas/10 px-3 py-1 text-2xs font-bold text-[var(--teks-aksen)]">
                {edukasi.length} Modul Rujukan Warga
              </span>
            </div>

            {edukasi.length === 0 ? (
              <div className="rounded-sedang border border-dashed border-garis-kuat bg-latar px-5 py-8 text-center text-padat text-teks-samar">
                Belum ada modul edukasi yang tayang.
              </div>
            ) : (
              <>
              <div className="grid gap-5 md:grid-cols-3">
                {edukasiTampil.map((edu) => (
                  <article
                    key={edu.id ?? edu.judul}
                    className="flex flex-col justify-between rounded-sedang border border-garis-kuat/70 bg-kartu p-5 shadow-kontrol-naik transition-all duration-180 ease-ui hover:-translate-y-0.5 hover:border-emas/50 hover:shadow-naik"
                  >
                    <header>
                      {edu.kategori && (
                        <span className="mb-2.5 inline-block rounded-mikro bg-emas/20 px-2 py-0.5 text-2xs font-bold tracking-[0.08em] text-[var(--teks-aksen)] uppercase">
                          {edu.kategori}
                        </span>
                      )}
                      <h3 className="m-0 text-dasar font-bold leading-snug tracking-tight text-[var(--teks-aksen)]">
                        {edu.judul}
                      </h3>
                    </header>
                    <p className="m-0 mt-2.5 line-clamp-4 text-isi leading-relaxed text-teks-redup">
                      {edu.ringkasan}
                    </p>
                    {edu.tautan ? (
                      <footer className="mt-4 border-t border-garis pt-3">
                        <a
                          href={edu.tautan}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-2xs font-bold text-[var(--teks-aksen-lembut)] no-underline hover:text-hijau-tua"
                        >
                          <span>
                            Baca selengkapnya di sumber resmi
                            <span className="sr-only"> tentang {edu.judul} (buka di tab baru)</span>
                          </span>
                          <span aria-hidden="true">↗</span>
                        </a>
                      </footer>
                    ) : edu.bacaan ? (
                      <footer className="mt-4 border-t border-garis pt-3">
                        <p className="m-0 text-2xs leading-snug text-teks-samar">
                          {edu.bacaan}
                        </p>
                      </footer>
                    ) : null}
                  </article>
                ))}
              </div>
              {edukasi.length > 6 && (
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-kecil border border-garis-kuat bg-kartu px-5 py-2 text-padat font-bold text-[var(--teks-aksen)] transition-colors hover:border-hijau-desa/50 hover:bg-latar"
                    onClick={() => setSemuaEdukasi((b) => !b)}
                  >
                    {semuaEdukasi ? 'Tampilkan lebih ringkas' : `Lihat semua ${edukasi.length} modul edukasi`}
                  </button>
                </div>
              )}
              </>
            )}
          </div>
        </section>

        {/* Bagian E: Alur Warga & Panduan Buku KIA */}
        <section
          id="alur"
          aria-labelledby="judul-kontak"
          className="muncul bagian-tunda border-b border-garis bg-latar py-14 max-sempit:py-10"
        >
          <div className="mx-auto max-w-lebar px-6 max-sempit:px-4">
            <div className="relative overflow-hidden rounded-besar border border-hijau-gelap/40 bg-[linear-gradient(118deg,var(--color-hijau-gelap)_0%,#0c3b31_62%,#0e463b_100%)] p-6 text-white shadow-naik sm:p-10">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(40rem_26rem_at_104%_-20%,rgb(20_184_166_/_0.16),transparent_66%)]" aria-hidden="true" />
              <div className="relative z-10 grid gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7">
                  <h2 id="judul-kontak" className="m-0 text-panggung-kecil font-bold tracking-[-0.03em] text-balance text-white">
                    Belum pernah terdata? Cukup bawa Buku KIA dan fotokopi KK.
                  </h2>
                  <p className="m-0 mt-3.5 max-w-[52ch] text-padat leading-relaxed text-pretty text-white/80 sm:text-isi">
                    Pembukaan data balita baru 100% bebas biaya dan dilayani langsung di balai dusun
                    saat hari pelayanan. Tidak perlu mendaftar daring atau mengisi formulir awal.
                  </p>

                  <ol role="list" className="m-0 mt-7 flex list-none flex-wrap items-center gap-x-7 gap-y-3 border-t border-white/15 p-0 pt-5 text-padat text-white/75">
                    <li className="flex items-center gap-2.5">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full border border-white/25 bg-white/12 text-2xs font-bold text-white" aria-hidden="true">1</span>
                      <span className="font-medium text-white">Cek jadwal dusun</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full border border-white/25 bg-white/12 text-2xs font-bold text-white" aria-hidden="true">2</span>
                      <span className="font-medium text-white">Bawa Buku KIA &amp; KK</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full border border-emas/50 bg-emas/20 text-2xs font-bold text-emas-muda" aria-hidden="true">3</span>
                      <span className="font-medium text-white">Datang tanpa biaya</span>
                    </li>
                  </ol>
                </div>

                <div className="lg:col-span-4 lg:col-start-9">
                  <div className="rounded-sedang border border-white/20 bg-hijau-gelap/45 p-6">
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-hijau-300" aria-hidden="true" />
                      <span className="text-2xs font-bold tracking-[0.12em] text-emas-muda uppercase">
                        Kegiatan Terdekat
                      </span>
                    </div>
                    <p className="m-0 mt-3 text-subjudul font-bold leading-snug text-white tabular-nums">
                      {formatJadwal(jadwalTerdekat[0]?.tanggal) ?? 'Lihat papan pengumuman dusun'}
                    </p>
                    <p className="m-0 mt-1 text-padat text-white/75">
                      {jadwalTerdekat[0]?.kategori ?? 'Balai dusun masing-masing'}
                    </p>
                    <button
                      type="button"
                      onClick={() => keBagian('jadwal')}
                      className="mt-5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-kecil bg-kartu px-4 py-2 text-padat font-bold text-[var(--teks-aksen)] transition-colors hover:bg-emas/10"
                    >
                      <Ikon nama="posyandu" ukuran={16} />
                      <span>Buka Daftar Posyandu</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        {/* Bagian F: Unduh Panduan Penggunaan per Peran */}
        <section
          id="panduan"
          aria-labelledby="judul-panduan"
          className="muncul bagian-tunda border-b border-garis bg-kartu py-14 max-sempit:py-10"
        >
          <div className="mx-auto max-w-lebar px-6 max-sempit:px-4">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="judul-panduan" className="rubrik">
                  Panduan Penggunaan Sistem
                </h2>
                <p className="mt-2 mb-0 max-w-[62ch] text-isi leading-relaxed text-teks-redup">
                  Unduh buku panduan resmi Smart Posyandu dalam format PDF sesuai peran petugas.
                </p>
              </div>
              <span className="rounded-full border border-hijau-300/60 bg-hijau-100 px-3 py-1 text-2xs font-bold text-[var(--teks-aksen)]">
                {daftarPanduan.length} Panduan PDF
              </span>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {daftarPanduan.map((item) => {
                const ukuran = formatUkuranBerkas(item.ukuran_byte)
                return (
                  <article
                    key={item.kode}
                    className="flex flex-col justify-between rounded-sedang border border-garis-kuat/70 bg-kartu p-5 shadow-kontrol-naik transition-all duration-180 ease-ui hover:-translate-y-0.5 hover:border-hijau-desa/50 hover:shadow-naik"
                  >
                    <div>
                      <div className="mb-3.5 flex items-center justify-between gap-2">
                        <span
                          className="grid size-11 shrink-0 place-items-center rounded-kecil bg-hijau-100 text-[var(--teks-aksen)]"
                          aria-hidden="true"
                        >
                          <Ikon nama={item.ikon ?? 'unduh'} ukuran={20} />
                        </span>
                        <span className="inline-flex items-center rounded-mikro border border-emas/45 bg-emas/15 px-2.5 py-0.5 text-2xs font-bold tracking-[0.06em] text-[var(--teks-aksen)] uppercase">
                          {item.peran}
                        </span>
                      </div>
                      <h3 className="m-0 text-dasar font-bold leading-snug text-[var(--teks-aksen)]">
                        {item.judul}
                      </h3>
                      <p className="m-0 mt-2 text-padat leading-relaxed text-teks-redup">
                        {item.deskripsi}
                      </p>
                    </div>

                    <footer className="mt-5 flex flex-col gap-2.5 border-t border-garis pt-4">
                      <div className="flex items-center justify-between text-2xs text-teks-samar">
                        <span className="font-semibold text-teks-redup">Dokumen {item.format || 'PDF'}</span>
                        {ukuran && <span className="tabular-nums">{ukuran}</span>}
                      </div>
                      <a
                        href={tautanPanduan(item.kode)}
                        download={item.nama_berkas}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-kecil bg-hijau-800 px-4 py-2 text-padat font-bold text-white no-underline shadow-kontrol transition-colors duration-150 ease-ui hover:bg-hijau-tua hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hijau-800"
                      >
                        <Ikon nama="unduh" ukuran={16} />
                        <span>Unduh Panduan PDF</span>
                      </a>
                    </footer>
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      </main>

      {/* 4. Kaki Halaman (Footer) */}
      <footer className="border-t-2 border-emas/60 bg-kartu">
        <div className="mx-auto max-w-lebar px-6 py-10 max-sempit:px-4 max-sempit:py-8">
          {/* Akses Petugas khusus ponsel (<760 px); di layar lebih lebar tombol
              yang sama ada di bar header. Jangan tampilkan keduanya sekaligus. */}
          <div className="mb-8 flex flex-col items-center gap-2.5 rounded-sedang border border-garis bg-latar/80 p-4 text-center sempit:hidden">
            <p className="m-0 text-2xs font-medium text-teks-redup">
              Khusus kader posyandu, bidan desa, dan pengurus:
            </p>
            <button
              type="button"
              onClick={keLogin}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-kecil bg-emas px-5 py-2.5 text-[0.8rem] font-extrabold uppercase tracking-[0.06em] text-hijau-gelap shadow-kontrol transition-colors duration-150 ease-ui hover:bg-emas-muda active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emas"
            >
              <Ikon nama="masuk" ukuran={16} />
              <span className="whitespace-nowrap">Masuk Petugas</span>
            </button>
          </div>
          {/* Baris Informasi Portal Footer */}
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3">
                <div className="grid size-9 shrink-0 place-items-center rounded-kecil bg-hijau-800 p-1 text-white" aria-hidden="true">
                  <img
                    className="size-full object-contain"
                    src="/logo-96.png"
                    alt=""
                    width="36"
                    height="36"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div>
                  <span className="block text-tombol font-bold text-[var(--teks-aksen)]">
                    Smart Posyandu
                  </span>
                  <span className="block text-2xs font-medium text-teks-samar">
                    {namaDesa ? `Pemerintah Desa ${namaDesa}` : 'Kanal Informasi Warga'}
                  </span>
                </div>
              </div>
              <p className="m-0 mt-3 max-w-[42ch] text-padat leading-relaxed text-teks-redup">
                Sistem pemantauan status gizi balita, jadwal pelayanan terpadu tiap dusun, dan pencegahan stunting berbasis komunitas desa.
              </p>
            </div>

            <div className="lg:col-span-4 lg:col-start-9">
              <nav aria-label="Navigasi cepat">
                <ul role="list" className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-2.5 p-0 text-padat mini:grid-cols-2">
                <li>
                  <a
                    href="#jadwal"
                    onClick={(e) => {
                      e.preventDefault()
                      keBagian('jadwal')
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-teks-redup no-underline underline-offset-4 transition-colors hover:text-[var(--teks-aksen)] hover:underline"
                  >
                    Jadwal &amp; Lokasi Dusun
                  </a>
                </li>
                <li>
                  <a
                    href="#pengumuman"
                    onClick={(e) => {
                      e.preventDefault()
                      keBagian('pengumuman')
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-teks-redup no-underline underline-offset-4 transition-colors hover:text-[var(--teks-aksen)] hover:underline"
                  >
                    Pengumuman Desa
                  </a>
                </li>
                <li>
                  <a
                    href="#layanan"
                    onClick={(e) => {
                      e.preventDefault()
                      keBagian('layanan')
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-teks-redup no-underline underline-offset-4 transition-colors hover:text-[var(--teks-aksen)] hover:underline"
                  >
                    Paket Layanan Rutin
                  </a>
                </li>
                <li>
                  <a
                    href="#alur"
                    onClick={(e) => {
                      e.preventDefault()
                      keBagian('alur')
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-teks-redup no-underline underline-offset-4 transition-colors hover:text-[var(--teks-aksen)] hover:underline"
                  >
                    Alur Datang ke Posyandu
                  </a>
                </li>
                <li>
                  <a
                    href="#panduan"
                    onClick={(e) => {
                      e.preventDefault()
                      keBagian('panduan')
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-teks-redup no-underline underline-offset-4 transition-colors hover:text-[var(--teks-aksen)] hover:underline"
                  >
                    Panduan Penggunaan (PDF)
                  </a>
                </li>
                </ul>
              </nav>
            </div>

          </div>

          {/* Garis Hak Cipta */}
          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-garis pt-6 text-2xs text-teks-samar sempit:flex-row">
            <p className="m-0 max-w-none">
              &copy; 2026 KodeNara. Hak cipta dilindungi.
            </p>
            <a
              href="https://ketenger-baturraden.desa.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline transition-colors hover:text-[var(--teks-aksen)]"
            >
              Situs Resmi Pemerintah Desa <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
