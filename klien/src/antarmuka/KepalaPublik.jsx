import { useEffect } from 'react'
import ToolbarAkses from './ToolbarAkses.jsx'

/**
 * Kepala kanal publik: bar identitas desa + pintu masuk. Toolbar aksesibilitas
 * kini widget mengambang (ToolbarAkses), jadi tinggi lengket cukup diukur dari
 * bar kepala — offset jangkar dan panel sticky ikut nilai ini.
 *
 * Dipakai Beranda dan Cek Perkembangan Anak supaya kepala, tema, dan
 * pengukuran `--tinggi-lengket` tidak bisa hilang di salah satu halaman.
 * `aksi` adalah isi sisi kanan bar (tautan/tombol khusus halaman).
 */
export default function KepalaPublik({ aksi }) {
  useEffect(() => {
    const kepala = document.getElementById('kepala-lengket')
    if (!kepala) return
    // Bar kepala ikut membesar saat ukuran teks diubah lewat widget, jadi
    // ukur ulang tiap kali ukurannya berubah.
    const ukur = () =>
      document.documentElement.style.setProperty(
        '--tinggi-lengket',
        `${Math.ceil(kepala.getBoundingClientRect().height)}px`,
      )
    ukur()
    const ro = new ResizeObserver(ukur)
    ro.observe(kepala)
    return () => ro.disconnect()
  }, [])

  return (
    <>
      <header
        id="kepala-lengket"
        className="sticky top-0 z-40 shadow-sm [padding-top:env(safe-area-inset-top)]"
      >
        <a
          href="#judul-utama"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-kecil focus:bg-kartu focus:px-4 focus:py-2.5 focus:text-padat focus:font-bold focus:text-[var(--teks-aksen)] focus:shadow-timbul"
        >
          Langsung ke isi utama
        </a>

        <div className="border-b border-emas/40 bg-[image:var(--latar-topbar-desa)] text-white">
          <div className="mx-auto flex min-h-12 max-w-lebar items-center justify-between gap-3 px-6 py-2 max-sempit:px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              {/* Logo lambang desa punya detail garis tipis; di bawah 28 px
                  lambangnya jadi gumpalan. Kotak 36 px memberi ruang 32 px. */}
              <div className="grid size-9 shrink-0 place-items-center rounded-mikro bg-white/15 p-0.5 ring-1 ring-white/30">
                <img
                  className="size-full object-contain"
                  src="/logo-96.png"
                  alt="Logo Smart Posyandu"
                  width="36"
                  height="36"
                  decoding="async"
                />
              </div>
              <div className="min-w-0">
                <span className="block truncate text-base font-normal leading-[1.2] tracking-[-0.01em] text-white">
                  Smart Posyandu
                </span>
                {/* Bukan kapital ber-tracking: 9,9 px + 1,4 px jarak huruf
                    membuat baris ini paling lebar sekaligus paling susah dibaca,
                    dan terpotong saat ukuran teks 125% di layar 320 px. */}
                <span className="block text-[0.72rem] font-normal leading-[1.35] text-emas-muda">
                  Kanal Warga Desa Ketenger
                </span>
              </div>
            </div>

            {aksi && <div className="flex shrink-0 items-center gap-1.5">{aksi}</div>}
          </div>
        </div>
      </header>

      {/* Widget aksesibilitas: tombol bulat + panel, mengambang di kanan. */}
      <ToolbarAkses />
    </>
  )
}
