import { describe, expect, it } from 'vitest'
import {
  daftarTahunKunjungan,
  namaBerkasPdf,
  normalisasiKunjungan,
  ringkasTahunan,
  saringKunjunganTahun,
} from './rekap-tahunan.js'

describe('logika rekap tahunan PDF', () => {
  const kunjunganRiwayat = [
    {
      tanggal_kunjungan: '2025-11-10',
      usia_bulan: 12,
      pengukuran: { berat_kg: 9.0, tinggi_cm: 74.0, status_bb_u: 'normal' },
    },
    {
      tanggal_kunjungan: '2026-06-15',
      usia_bulan: 19,
      pengukuran: { berat_kg: 10.6, tinggi_cm: 80.5, status_bb_u: 'normal', naik_berat_badan: 'T' },
      kpsp: 'sesuai',
      divalidasi_oleh: 'nakes-1',
    },
    {
      tanggal_kunjungan: '2026-02-12',
      usia_bulan: 15,
      pengukuran: { berat_kg: 9.7, tinggi_cm: 76.2, status_bb_u: 'normal', naik_berat_badan: 'T' },
      divalidasi_oleh: 'nakes-1',
    },
    {
      tanggal_kunjungan: '2026-04-14',
      usia_bulan: 17,
      pengukuran: null,
    },
  ]

  const kunjunganWali = [
    {
      tanggal_kunjungan: '2026-03-10',
      usia_bulan: 10,
      berat_kg: 8.5,
      tinggi_cm: 72.0,
      lingkar_kepala_cm: 44.5,
      lingkar_lengan_atas_cm: 14.0,
      status_bb_u: 'normal',
    },
    {
      tanggal_kunjungan: '2026-09-10',
      usia_bulan: 16,
      berat_kg: 9.9,
      tinggi_cm: 77.5,
      lingkar_kepala_cm: 46.0,
      lingkar_lengan_atas_cm: 14.8,
      status_bb_u: 'normal',
    },
  ]

  it('mengekstrak daftar tahun unik terurut dari terbaru ke terlama', () => {
    expect(daftarTahunKunjungan(kunjunganRiwayat)).toEqual(['2026', '2025'])
    expect(daftarTahunKunjungan([])).toEqual([])
  })

  it('menyaring dan mengurutkan kunjungan per tahun (format Riwayat bersarang)', () => {
    const baris2026 = saringKunjunganTahun(kunjunganRiwayat, '2026', '2024-11-10')
    expect(baris2026.map((b) => b.tanggal_kunjungan)).toEqual([
      '2026-02-12',
      '2026-04-14',
      '2026-06-15',
    ])
    expect(baris2026[1].ada_pengukuran).toBe(false)
    expect(baris2026[2].berat_kg).toBe(10.6)
    expect(baris2026[2].kpsp).toBe('sesuai')
  })

  it('menghitung ringkasan pertumbuhan tahunan dari format CekAnak datar', () => {
    const baris = saringKunjunganTahun(kunjunganWali, '2026')
    const ringkas = ringkasTahunan(baris)
    expect(ringkas.jumlahKunjungan).toBe(2)
    expect(ringkas.jumlahDiukur).toBe(2)
    expect(ringkas.beratAwal).toBe(8.5)
    expect(ringkas.beratAkhir).toBe(9.9)
    expect(ringkas.selisihBerat).toBe(1.4)
    expect(ringkas.tinggiAwal).toBe(72.0)
    expect(ringkas.tinggiAkhir).toBe(77.5)
    expect(ringkas.selisihTinggi).toBe(5.5)
    expect(ringkas.titikGrafik).toHaveLength(2)
  })

  it('menghitung usia bulan otomatis bila tidak tersedia di objek kunjungan', () => {
    const norm = normalisasiKunjungan(
      { tanggal_kunjungan: '2026-05-10', pengukuran: { berat_kg: 11.2 } },
      '2024-05-10',
    )
    expect(norm.usia_bulan).toBe(24)
  })

  it('membentuk nama berkas PDF yang rapi dan aman', () => {
    expect(namaBerkasPdf({ awalan: 'rekap-tahunan', namaBalita: 'M. Rizki / Putra!', tahun: 2026 }))
      .toBe('rekap-tahunan-m-rizki-putra-2026.pdf')
    expect(namaBerkasPdf({ awalan: 'perkembangan', namaBalita: '', tahun: '2025' }))
      .toBe('perkembangan-balita-2025.pdf')
  })
})
