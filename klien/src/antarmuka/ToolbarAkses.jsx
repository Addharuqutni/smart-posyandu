import { useEffect, useId, useRef, useState } from 'react'
import {
  BAWAAN,
  bacaPreferensi,
  langkahUkuran,
  simpanPreferensi,
  terapkanPreferensi,
} from '../logika/aksesibilitas.js'
import Ikon from './Ikon.jsx'

// Widget aksesibilitas kanal publik, mengikuti pola "Accessibility Settings Bar"
// situs desa: satu tombol bulat mengambang di tepi kanan, panel delapan aksi
// (Kontras, Mode Gelap, Perbesar/Standar/Perkecil Font, Stabilo, Garis Panduan,
// Reset). Bedanya di sini panel tetap ada di DOM (bukan dibuat lewat script)
// sehingga bisa dijangkau keyboard dan dibaca pembaca layar.
//
// Preferensi disimpan lewat logika/aksesibilitas.js; skrip pra-paint di
// index.html sudah menerapkannya sebelum komponen ini sempat render.
//
// "Garis panduan" = dua garis horizontal yang mengikuti kursor. Di perangkat
// sentuh fitur ini tidak berguna, jadi aksinya disembunyikan lewat media
// (hover: hover).

function Item({ ikon, teks, aktif, onClick, judul }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={aktif === undefined ? undefined : aktif}
      title={judul}
      className="akses-item flex min-h-[44px] w-full cursor-pointer items-center gap-2.5 rounded-kecil border-0 px-1.5 py-1 text-left text-padat font-bold text-teks shadow-none transition-colors duration-150 ease-ui focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-mikro bg-[var(--aksi-merah)] text-base font-bold text-white"
      >
        {ikon}
      </span>
      <span className="min-w-0 flex-1">{teks}</span>
    </button>
  )
}

export default function ToolbarAkses() {
  const [preferensi, setPreferensi] = useState(() =>
    bacaPreferensi(globalThis.localStorage, globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches),
  )
  const [buka, setBuka] = useState(false)
  const [panduanY, setPanduanY] = useState(null)
  const [pesan, setPesan] = useState('')
  const terakhir = useRef(null)
  const tombolUtama = useRef(null)
  const idPanel = useId()

  useEffect(() => {
    terapkanPreferensi(preferensi)
    simpanPreferensi(preferensi)
  }, [preferensi])

  // Tutup dengan Escape; kembalikan fokus ke tombol pembuka supaya pengguna
  // keyboard tidak kehilangan posisi.
  useEffect(() => {
    if (!buka) return
    const tekan = (e) => {
      if (e.key !== 'Escape') return
      setBuka(false)
      tombolUtama.current?.focus()
    }
    document.addEventListener('keydown', tekan)
    return () => document.removeEventListener('keydown', tekan)
  }, [buka])

  // Garis panduan: ikuti kursor, bisa digeser panah atas/bawah. Listener hanya
  // dipasang saat aktif, jadi tidak ada biaya saat fitur mati.
  useEffect(() => {
    if (!preferensi.panduan) {
      setPanduanY(null)
      return
    }
    const gerak = (e) => setPanduanY(e.clientY)
    const tekan = (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      e.preventDefault()
      terakhir.current = (terakhir.current ?? window.innerHeight / 2) + (e.key === 'ArrowDown' ? 16 : -16)
      setPanduanY(terakhir.current)
    }
    window.addEventListener('mousemove', gerak)
    window.addEventListener('keydown', tekan)
    return () => {
      window.removeEventListener('mousemove', gerak)
      window.removeEventListener('keydown', tekan)
    }
  }, [preferensi.panduan])

  const ubah = (nama, nilai) => {
    setPreferensi((p) => ({ ...p, [nama]: nilai }))
    setPesan(`${nama} ${nilai === true || (typeof nilai === 'number' && nilai > 1) ? 'diaktifkan' : 'dimatikan'}.`)
  }

  const setUkuran = (arah) => {
    const baru = langkahUkuran(preferensi.ukuran, arah)
    setPreferensi((p) => ({ ...p, ukuran: baru }))
    setPesan(`Ukuran teks ${baru}%.`)
  }

  const reset = () => {
    setPreferensi({ ...BAWAAN })
    setPesan('Preferensi aksesibilitas dikembalikan ke bawaan.')
  }

  return (
    <>
      {/* Tombol pembuka: menempel di tepi kanan, tetap terlihat saat panel
          ditutup. `aria-expanded` + `aria-controls` menghubungkannya ke panel. */}
      <button
        ref={tombolUtama}
        type="button"
        onClick={() => setBuka((v) => !v)}
        aria-expanded={buka}
        aria-controls={idPanel}
        title="Pengaturan aksesibilitas"
        className="fixed top-1/2 right-0 z-50 flex size-11 -translate-y-1/2 cursor-pointer max-sempit:top-auto max-sempit:bottom-4 max-sempit:translate-y-0 items-center justify-center rounded-l-full bg-[var(--aksi-merah)] text-white shadow-timbul transition-transform duration-150 ease-ui hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teks-aksen)] active:scale-95"
      >
        <Ikon nama="akses" ukuran={22} />
        <span className="sr-only">Pengaturan aksesibilitas</span>
      </button>

      {/* Panel: tetap di DOM; `hidden` saat tertutup supaya tidak ikut fokus
          keyboard maupun pembaca layar. */}
      <section
        id={idPanel}
        aria-label="Pengaturan aksesibilitas"
        hidden={!buka}
        className="fixed top-1/2 right-0 z-50 max-h-[calc(100dvh-2rem)] w-[min(17rem,calc(100vw-3.5rem))] -translate-y-1/2 overflow-y-auto rounded-l-sedang border border-garis bg-kartu p-2 shadow-timbul max-sempit:top-auto max-sempit:bottom-[4.5rem] max-sempit:max-h-[calc(100dvh-6rem)] max-sempit:translate-y-0 max-sempit:rounded-sedang max-sempit:pb-2"
      >
        <div className="mb-1.5 flex items-center justify-between gap-2 pl-1.5">
          <p className="m-0 text-2xs font-bold tracking-[0.1em] text-teks-samar uppercase">
            Aksesibilitas
          </p>
          <button
            type="button"
            onClick={() => { setBuka(false); tombolUtama.current?.focus() }}
            title="Tutup pengaturan aksesibilitas"
            className="-mr-0.5 inline-flex size-11 cursor-pointer items-center justify-center rounded-kecil border-0 bg-transparent text-teks shadow-none hover:bg-latar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teks-aksen)]"
          >
            <Ikon nama="tutup" ukuran={18} />
            <span className="sr-only">Tutup pengaturan aksesibilitas</span>
          </button>
        </div>
        <Item
          ikon={<Ikon nama="kontras" ukuran={20} />}
          teks="Kontras"
          aktif={preferensi.kontras}
          onClick={() => ubah('kontras', !preferensi.kontras)}
          judul="Kontras tinggi: border tebal, tanpa bayangan"
        />
        <Item
          ikon={<Ikon nama="bulan" ukuran={20} />}
          teks="Mode Gelap"
          aktif={preferensi.gelap}
          onClick={() => ubah('gelap', !preferensi.gelap)}
          judul="Tema gelap; pilihan ini menang atas pengaturan sistem"
        />
        <Item
          ikon={<span aria-hidden="true">A+</span>}
          teks="Perbesar Font"
          onClick={() => setUkuran(1)}
          judul="Perbesar teks"
        />
        <Item
          ikon={<span aria-hidden="true">Aa</span>}
          teks="Font Standar"
          onClick={() => { setPreferensi((p) => ({ ...p, ukuran: 100 })); setPesan('Ukuran teks 100%.') }}
          judul="Ukuran teks normal"
        />
        <Item
          ikon={<span aria-hidden="true">A−</span>}
          teks="Perkecil Font"
          onClick={() => setUkuran(0)}
          judul="Perkecil teks"
        />
        <Item
          ikon={<Ikon nama="penanda" ukuran={20} />}
          teks="Stabilo"
          aktif={preferensi.stabilo}
          onClick={() => ubah('stabilo', !preferensi.stabilo)}
          judul="Sorot judul dan tautan"
        />
        <span className="hidden [@media(hover:hover)]:block">
          <Item
            ikon={<Ikon nama="garis" ukuran={20} />}
            teks="Garis Panduan"
            aktif={preferensi.panduan}
            onClick={() => ubah('panduan', !preferensi.panduan)}
            judul="Garis bantu baca mengikuti kursor"
          />
        </span>
        <Item
          ikon={<Ikon nama="sinkron" ukuran={20} />}
          teks="Reset"
          onClick={reset}
          judul="Kembalikan semua pengaturan"
        />
      </section>

      {/* Pengumuman perubahan untuk pembaca layar. */}
      <p aria-live="polite" role="status" className="sr-only">
        {pesan}
      </p>

      {/* Dua garis: membingkai tinggi satu baris teks (~1.9rem), mengikuti kursor. */}
      {preferensi.panduan && panduanY !== null && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 z-50" style={{ top: panduanY }}>
          <div className="h-0.5 w-full bg-emas" />
          <div className="h-0.5 w-full bg-emas" style={{ marginTop: 'calc(1.9rem - 0.125rem)' }} />
        </div>
      )}
    </>
  )
}
