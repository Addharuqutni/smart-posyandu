// Preferensi aksesibilitas kanal publik: kontras tinggi, mode gelap, ukuran
// teks, stabilo, dan garis panduan. Disimpan di localStorage dan diterapkan
// sebelum paint (lihat skrip kecil di index.html) supaya tidak berkedip.
//
// Ukuran teks tiga langkah mengikuti spesifikasi Portal Desa: 87,5% → 100% → 125%.
export const KUNCI_AKSES = 'posyandu:akses'
export const UKURAN = [87.5, 100, 125]

export const BAWAAN = {
  kontras: false,
  gelap: false,
  ukuran: 100,
  stabilo: false,
  panduan: false,
}

/**
 * Baca preferensi tersimpan; nilai rusak/asing jatuh ke bawaan.
 * Bila belum pernah menyimpan apa pun, tema mengikuti pengaturan sistem
 * (`gelapSistem`) — pilihan manual tetap menang karena ia tersimpan eksplisit.
 */
export function bacaPreferensi(simpan = globalThis.localStorage, gelapSistem = false) {
  try {
    const mentah = JSON.parse(simpan?.getItem(KUNCI_AKSES) ?? 'null')
    if (!mentah || typeof mentah !== 'object') return { ...BAWAAN, gelap: gelapSistem === true }
    return {
      kontras: mentah.kontras === true,
      gelap: mentah.gelap === true,
      ukuran: UKURAN.includes(mentah.ukuran) ? mentah.ukuran : BAWAAN.ukuran,
      stabilo: mentah.stabilo === true,
      panduan: mentah.panduan === true,
    }
  } catch {
    return { ...BAWAAN }
  }
}

export function simpanPreferensi(preferensi, simpan = globalThis.localStorage) {
  try {
    simpan?.setItem(KUNCI_AKSES, JSON.stringify(preferensi))
  } catch {
    // Penyimpanan penuh/diblokir: preferensi tetap berlaku untuk sesi ini.
  }
}

/**
 * Terapkan ke akar dokumen. `akar` bisa diganti stub saat pengujian.
 * Atribut `data-tema` / `data-kontras` dibaca CSS; ukuran teks diset sebagai
 * persentase pada elemen akar.
 */
export function terapkanPreferensi(preferensi, akar = globalThis.document?.documentElement) {
  if (!akar) return
  const p = { ...BAWAAN, ...preferensi }
  if (p.gelap) akar.dataset.tema = 'gelap'
  else delete akar.dataset.tema
  if (p.kontras) akar.dataset.kontras = 'tinggi'
  else delete akar.dataset.kontras
  akar.dataset.stabilo = p.stabilo ? 'aktif' : 'mati'
  akar.dataset.panduan = p.panduan ? 'aktif' : 'mati'
  // `ukuran` menyimpan nilai persen (87.5/100/125), bukan indeks array.
  akar.style.fontSize = `${UKURAN.includes(p.ukuran) ? p.ukuran : 100}%`
}

/** Langkah ukuran berikutnya; A+ / A− berhenti di ujung, tidak berputar. */
export function langkahUkuran(ukuran, arah) {
  const i = UKURAN.indexOf(ukuran)
  const dasar = i === -1 ? UKURAN.indexOf(100) : i
  const berikut = Math.min(UKURAN.length - 1, Math.max(0, dasar + arah))
  return UKURAN[berikut]
}
