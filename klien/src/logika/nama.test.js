import { describe, expect, it } from 'vitest'
import { cocokCariNama, inisial, namaBesar } from './nama.js'

describe('helper format dan pencarian nama balita', () => {
  it('namaBesar mengubah huruf kecil/campuran dan spasi ganda menjadi HURUF BESAR rapi', () => {
    expect(namaBesar('budi santoso')).toBe('BUDI SANTOSO')
    expect(namaBesar('  Muhammad   Rizki  ')).toBe('MUHAMMAD RIZKI')
    expect(namaBesar('SITI AMINAH')).toBe('SITI AMINAH')
    expect(namaBesar(null)).toBe('')
  })

  it('cocokCariNama menerima huruf kecil, huruf besar, campuran, dan spasi ekstra', () => {
    expect(cocokCariNama('BUDI SANTOSO', 'budi')).toBe(true)
    expect(cocokCariNama('BUDI SANTOSO', 'BUDI')).toBe(true)
    expect(cocokCariNama('budi santoso', 'BuDi   SaNtOsO')).toBe(true)
    expect(cocokCariNama('Muhammad  Rizki', '  rizki ')).toBe(true)
    expect(cocokCariNama('BUDI SANTOSO', '')).toBe(true)
    expect(cocokCariNama('BUDI SANTOSO', 'siti')).toBe(false)
  })

  it('inisial mengambil dua huruf awal dalam huruf besar', () => {
    expect(inisial('budi santoso')).toBe('BS')
    expect(inisial('  ani  ')).toBe('A')
    expect(inisial('')).toBe('')
  })
})
