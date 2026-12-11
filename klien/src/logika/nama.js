// Helper format, inisial, dan pencarian nama balita/wali.
// Input dan pencarian bebas huruf kecil/besar; tampilan selalu HURUF BESAR.

/** Rapikan spasi dan ubah nama menjadi HURUF BESAR untuk tampilan & penyimpanan seragam. */
export function namaBesar(nama) {
  return String(nama ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
}

/** Pencarian nama tak peka huruf besar/kecil dan tahan spasi ganda. */
export function cocokCariNama(nama, kataKunci) {
  const kunci = String(kataKunci ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
  if (!kunci) return true
  const sasaran = String(nama ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
  return sasaran.includes(kunci)
}

/** Inisial nama untuk avatar teks. Dipakai daftar balita dan daftar akun. */
export function inisial(nama) {
  return String(nama ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((bagian) => bagian[0]?.toUpperCase() ?? '')
    .join('')
}
