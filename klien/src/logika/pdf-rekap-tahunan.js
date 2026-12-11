// Pembentuk dokumen PDF rekap tahunan per anak (A4 Portrait).
//
// Diimpor secara dinamis (lazy import) hanya saat tombol Unduh PDF ditekan,
// sehingga bundel awal kanal publik tetap ringan dan kader tetap bisa
// menghasilkan PDF saat perangkat sedang luring (offline-first).

import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { labelStatus, labelUkur } from './rentang.js'
import { namaBesar } from './nama.js'
import { usiaRingkas } from './waktu.js'
import {
  namaBerkasPdf,
  ringkasTahunan,
  saringKunjunganTahun,
} from './rekap-tahunan.js'

const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BULAN_PENUH = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const LABEL_KPSP = {
  sesuai: 'Sesuai',
  meragukan: 'Meragukan',
  penyimpangan: 'Penyimpangan',
}

function tanggalPendek(iso) {
  if (!iso) return '-'
  const [t, b, h] = String(iso).slice(0, 10).split('-')
  return `${Number(h)} ${BULAN_PENDEK[Number(b) - 1] ?? b} ${t}`
}

function tanggalLengkap(iso) {
  if (!iso) return '-'
  const [t, b, h] = String(iso).slice(0, 10).split('-')
  return `${Number(h)} ${BULAN_PENUH[Number(b) - 1] ?? b} ${t}`
}

function formatWaktuCetak(d = new Date()) {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d)
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ')
  }
}

function angkaSatuan(nilai, satuan) {
  return nilai == null ? '-' : `${nilai} ${satuan}`
}

function teksYaTidak(nilai) {
  if (nilai === true) return 'Ya'
  if (nilai === false) return 'Tidak'
  return '-'
}

function formatWaliRingkas(wali = [], ibuKandung = null) {
  if (Array.isArray(wali) && wali.length > 0) {
    return wali.map((w) => `${namaBesar(w.nama_lengkap)} (${String(w.hubungan || 'wali').replaceAll('_', ' ')})`).join(', ')
  }
  return ibuKandung ? `${namaBesar(ibuKandung)} (ibu kandung)` : '-'
}

let cacheLogo = undefined
async function muatLogoDataUrl() {
  if (cacheLogo !== undefined) return cacheLogo
  try {
    const jawab = await fetch('/logo-96.png')
    if (!jawab.ok) {
      cacheLogo = null
      return null
    }
    const blob = await jawab.blob()
    cacheLogo = await new Promise((resolve) => {
      const pembaca = new FileReader()
      pembaca.onloadend = () => resolve(typeof pembaca.result === 'string' ? pembaca.result : null)
      pembaca.onerror = () => resolve(null)
      pembaca.readAsDataURL(blob)
    })
    return cacheLogo
  } catch {
    cacheLogo = null
    return null
  }
}

/** Gambar grafik garis berat badan berbasis vektor langsung di halaman PDF. */
function gambarGrafikBerat(doc, titik, { x, y, lebar, tinggi, warnaUtama }) {
  const n = titik.length
  if (n < 2) return y

  doc.setDrawColor(214, 224, 234)
  doc.setFillColor(250, 252, 254)
  doc.roundedRect(x, y, lebar, tinggi, 2, 2, 'FD')

  const padKiri = 14
  const padKanan = 6
  const padAtas = 9
  const padBawah = 11
  const plotX = x + padKiri
  const plotY = y + padAtas
  const plotW = lebar - padKiri - padKanan
  const plotH = tinggi - padAtas - padBawah

  const nilai = titik.map((t) => t.berat)
  const mentahMin = Math.min(...nilai)
  const mentahMaks = Math.max(...nilai)
  const rentang = mentahMaks - mentahMin
  const pad = rentang < 0.5 ? 0.5 : rentang * 0.18
  const yMin = Math.max(0, Math.floor((mentahMin - pad) * 2) / 2)
  const yMaks = Math.ceil((mentahMaks + pad) * 2) / 2
  const ySpan = Math.max(yMaks - yMin, 1)

  // Judul satuan sumbu Y
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(91, 110, 130)
  doc.text('Berat (kg)', x + 3, y + 5.2)

  // Garis grid horizontal (4 tingkat)
  const garis = [0, 0.33, 0.67, 1]
  for (const p of garis) {
    const gy = plotY + (1 - p) * plotH
    const labelY = (yMin + p * ySpan).toFixed(1)
    doc.setDrawColor(223, 231, 238)
    doc.setLineWidth(0.2)
    doc.line(plotX, gy, plotX + plotW, gy)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(91, 110, 130)
    doc.text(labelY, plotX - 2, gy + 1.2, { align: 'right' })
  }

  // Koordinat titik
  const koordinat = titik.map((t, i) => ({
    px: plotX + (i * plotW) / (n - 1),
    py: plotY + ((yMaks - t.berat) / ySpan) * plotH,
    berat: t.berat,
    tanggal: t.tanggal,
  }))

  // Garis penghubung
  doc.setDrawColor(...warnaUtama)
  doc.setLineWidth(0.75)
  for (let i = 0; i < koordinat.length - 1; i += 1) {
    doc.line(koordinat[i].px, koordinat[i].py, koordinat[i + 1].px, koordinat[i + 1].py)
  }

  // Titik dan label nilai
  const langkahLabel = Math.max(1, Math.ceil(n / 6))
  for (let i = 0; i < koordinat.length; i += 1) {
    const k = koordinat[i]
    doc.setFillColor(...warnaUtama)
    doc.setDrawColor(255, 255, 255)
    doc.setLineWidth(0.4)
    doc.circle(k.px, k.py, 1.35, 'FD')

    const tampilkan = i === 0 || i === n - 1 || i % langkahLabel === 0
    if (tampilkan) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.8)
      doc.setTextColor(...warnaUtama)
      doc.text(`${k.berat}`, k.px, k.py - 2.3, { align: 'center' })

      const [, bln] = k.tanggal.split('-')
      const teksX = BULAN_PENDEK[Number(bln) - 1] ?? k.tanggal.slice(5)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      doc.setTextColor(91, 110, 130)
      const rata = i === 0 ? 'left' : i === n - 1 ? 'right' : 'center'
      doc.text(teksX, k.px, plotY + plotH + 4.8, { align: rata })
    }
  }

  return y + tinggi
}

/**
 * Bangkitkan dan unduh PDF rekap tahunan perkembangan satu anak.
 *
 * @param {object} opsi
 * @param {'kader'|'wali'} opsi.mode
 * @param {string|number} opsi.tahun Tahun kalender, mis. '2026'
 * @param {object} opsi.balita Identitas balita
 * @param {object|null} [opsi.posyandu] Objek posyandu (untuk mode kader)
 * @param {Array<object>} [opsi.wali] Daftar wali
 * @param {string|null} [opsi.ibuKandung] Fallback nama ibu kandung
 * @param {Array<object>} opsi.kunjungan Seluruh kunjungan balita (akan disaring ke `tahun`)
 * @param {string|null} [opsi.dicetakOleh] Nama petugas (mode kader)
 * @param {{judul: string, saran?: string}|null} [opsi.catatanAwam] Penjelasan gizi awam (mode wali)
 */
export async function unduhPdfRekapTahunan({
  mode = 'kader',
  tahun,
  balita,
  posyandu = null,
  wali = [],
  ibuKandung = null,
  kunjungan = [],
  dicetakOleh = null,
  catatanAwam = null,
}) {
  const modeWali = mode === 'wali'
  const warnaUtama = modeWali ? [20, 83, 45] : [15, 61, 104] // Hijau posyandu vs Biru petugas
  const warnaAksen = modeWali ? [236, 253, 245] : [234, 242, 248]
  const warnaKepalaTabel = modeWali ? [22, 101, 52] : [18, 83, 138]

  const barisTahun = saringKunjunganTahun(kunjungan, tahun, balita?.tanggal_lahir)
  const ringkas = ringkasTahunan(barisTahun)
  const logo = await muatLogoDataUrl()

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const lebarHalaman = doc.internal.pageSize.getWidth()
  const tinggiHalaman = doc.internal.pageSize.getHeight()
  const margin = 14
  const lebarKonten = lebarHalaman - margin * 2

  // --- 1. KOP DOKUMEN -------------------------------------------------------
  doc.setFillColor(...warnaUtama)
  doc.rect(0, 0, lebarHalaman, 28, 'F')

  let teksX = margin
  if (logo) {
    try {
      doc.addImage(logo, 'PNG', margin, 5, 17, 17)
      teksX = margin + 21
    } catch {
      // Lanjutkan tanpa logo bila browser menolak data URL
    }
  }

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text(
    modeWali
      ? `LAPORAN PERKEMBANGAN ANAK — TAHUN ${tahun}`
      : `REKAP PERKEMBANGAN TAHUNAN BALITA — TAHUN ${tahun}`,
    teksX,
    12.5,
  )

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  const namaPosyandu = posyandu
    ? [posyandu.nama, posyandu.dusun, posyandu.desa, posyandu.kecamatan, posyandu.kabupaten]
        .filter(Boolean)
        .join(' · ')
    : (balita?.nama_posyandu || 'Smart Posyandu')
  doc.text(`Smart Posyandu  |  ${namaPosyandu}`, teksX, 18.5)
  doc.setFontSize(8)
  doc.setTextColor(220, 232, 245)
  doc.text(
    modeWali
      ? 'Layanan Orang Tua & Wali — Menampilkan hasil penimbangan yang telah disetujui petugas'
      : 'Dokumen Rekap Perkembangan Balita — Ringkasan pengukuran dan pemantauan gizi tahunan',
    teksX,
    23.5,
  )

  let y = 34

  // --- 2. IDENTITAS ANAK ----------------------------------------------------
  const waliUtama = Array.isArray(wali) ? wali[0] : null
  const teksWali = formatWaliRingkas(wali, ibuKandung ?? balita?.nama_ibu_kandung)
  const infoKiri = [
    ['Nama Anak', namaBesar(balita?.nama_lengkap) || '-'],
    ['Jenis Kelamin', balita?.jenis_kelamin === 'laki-laki' ? 'Laki-laki' : 'Perempuan'],
    ['Tanggal Lahir', tanggalLengkap(balita?.tanggal_lahir)],
    ['Usia Saat Ini', usiaRingkas(balita?.tanggal_lahir) || '-'],
  ]
  const infoKanan = [
    ['Orang Tua / Wali', teksWali],
    ['Posyandu', posyandu?.nama || balita?.nama_posyandu || '-'],
  ]
  if (!modeWali) {
    infoKanan.push(['Nomor Kontak', waliUtama?.nomor_kontak || '-'])
    infoKanan.push(['Alamat', waliUtama?.alamat || '-'])
  } else {
    infoKanan.push(['Periode Rekap', `Januari – Desember ${tahun}`])
    infoKanan.push(['Status Privasi', 'Tanpa NIK, kontak & alamat'])
  }

  const tinggiIdentitas = 28
  doc.setFillColor(...warnaAksen)
  doc.setDrawColor(209, 220, 230)
  doc.roundedRect(margin, y, lebarKonten, tinggiIdentitas, 2, 2, 'FD')

  const kolomKananX = margin + lebarKonten * 0.48
  const cetakPasangan = (daftar, awalX, maksLebarNilai) => {
    let py = y + 6.5
    for (const [kunci, nilai] of daftar) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(91, 110, 130)
      doc.text(kunci, awalX, py)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(25, 39, 52)
      const terpotong = doc.splitTextToSize(String(nilai), maksLebarNilai)[0] || '-'
      doc.text(terpotong, awalX + 27, py)
      py += 5.8
    }
  }
  cetakPasangan(infoKiri, margin + 4, lebarKonten * 0.48 - 34)
  cetakPasangan(infoKanan, kolomKananX, lebarKonten * 0.52 - 31)

  y += tinggiIdentitas + 5

  // --- 3. RINGKASAN TAHUNAN (4 KARTU ANGKA) ---------------------------------
  const statusAkhir = labelUkur(ringkas.ukurTerakhir) ?? 'Belum dinilai'
  const teksTrenBerat = ringkas.selisihBerat != null
    ? `${ringkas.selisihBerat >= 0 ? '+' : ''}${ringkas.selisihBerat} kg`
    : (ringkas.beratAkhir != null ? '1 pengukuran' : '-')
  const teksTinggi = ringkas.tinggiAkhir != null
    ? `${ringkas.tinggiAkhir} cm`
    : '-'
  const subTinggi = ringkas.selisihTinggi != null
    ? `Awal ${ringkas.tinggiAwal} cm (${ringkas.selisihTinggi >= 0 ? '+' : ''}${ringkas.selisihTinggi} cm)`
    : (ringkas.tinggiAwal != null ? 'Tercatat di tahun ini' : 'Belum diukur')

  const kartu = [
    {
      label: `Kunjungan (${tahun})`,
      nilai: `${ringkas.jumlahKunjungan} kali`,
      sub: `${ringkas.jumlahDiukur} kali ditimbang`,
    },
    {
      label: 'Berat Terakhir',
      nilai: ringkas.beratAkhir != null ? `${ringkas.beratAkhir} kg` : '-',
      sub: ringkas.beratAwal != null && ringkas.jumlahDiukur >= 2
        ? `Awal ${ringkas.beratAwal} kg (${teksTrenBerat})`
        : teksTrenBerat,
    },
    {
      label: 'Tinggi Terakhir',
      nilai: teksTinggi,
      sub: subTinggi,
    },
    {
      label: 'Status Gizi Terakhir',
      nilai: statusAkhir,
      sub: ringkas.ukurTerakhir ? `Per ${tanggalPendek(ringkas.ukurTerakhir.tanggal_kunjungan)}` : 'Belum ada data',
    },
  ]

  const gapKartu = 3
  const lebarKartu = (lebarKonten - gapKartu * 3) / 4
  const tinggiKartu = 18
  kartu.forEach((item, idx) => {
    const kx = margin + idx * (lebarKartu + gapKartu)
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(209, 220, 230)
    doc.roundedRect(kx, y, lebarKartu, tinggiKartu, 1.8, 1.8, 'FD')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    doc.setTextColor(91, 110, 130)
    doc.text(item.label, kx + 3, y + 4.8)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.2)
    doc.setTextColor(...warnaUtama)
    const teksNilai = doc.splitTextToSize(item.nilai, lebarKartu - 6)[0] || '-'
    doc.text(teksNilai, kx + 3, y + 10.8)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    doc.setTextColor(100, 116, 139)
    const teksSub = doc.splitTextToSize(item.sub, lebarKartu - 6)[0] || ''
    doc.text(teksSub, kx + 3, y + 15.4)
  })
  y += tinggiKartu + 5

  // Catatan interpretasi awam untuk mode orang tua/wali
  if (modeWali && catatanAwam?.judul) {
    const barisSaran = catatanAwam.saran
      ? doc.splitTextToSize(catatanAwam.saran, lebarKonten - 8)
      : []
    const tinggiKotak = 9 + barisSaran.length * 3.8
    doc.setFillColor(246, 250, 247)
    doc.setDrawColor(187, 222, 200)
    doc.roundedRect(margin, y, lebarKonten, tinggiKotak, 1.8, 1.8, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(20, 83, 45)
    doc.text(`Catatan Gizi: ${catatanAwam.judul}`, margin + 4, y + 5.2)
    if (barisSaran.length) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.8)
      doc.setTextColor(55, 65, 81)
      doc.text(barisSaran, margin + 4, y + 9.4)
    }
    y += tinggiKotak + 5
  }

  // --- 4. GRAFIK BERAT BADAN TAHUNAN ----------------------------------------
  if (ringkas.titikGrafik.length >= 2) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(...warnaUtama)
    doc.text(`Grafik Perkembangan Berat Badan (${tahun})`, margin, y + 3)
    y += 5
    y = gambarGrafikBerat(doc, ringkas.titikGrafik, {
      x: margin,
      y,
      lebar: lebarKonten,
      tinggi: 42,
      warnaUtama,
    }) + 6
  }

  // --- 5. TABEL RIWAYAT PENGUKURAN ------------------------------------------
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...warnaUtama)
  doc.text(`Riwayat Pengukuran Tahun ${tahun}`, margin, y + 3)
  y += 5

  if (barisTahun.length === 0) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(9)
    doc.setTextColor(100, 116, 139)
    doc.text(`Belum ada kunjungan yang tercatat pada tahun ${tahun}.`, margin, y + 5)
    y += 10
  } else if (modeWali) {
    const bodyWali = barisTahun.map((k, idx) => [
      String(idx + 1),
      tanggalPendek(k.tanggal_kunjungan),
      k.usia_bulan != null ? `${k.usia_bulan} bln` : '-',
      angkaSatuan(k.berat_kg, 'kg'),
      angkaSatuan(k.tinggi_cm, 'cm'),
      angkaSatuan(k.lingkar_kepala_cm, 'cm'),
      angkaSatuan(k.lingkar_lengan_atas_cm, 'cm'),
      labelUkur(k) ?? 'Belum dinilai',
    ])

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, bottom: 18 },
      head: [['No', 'Tanggal', 'Usia', 'Berat', 'Tinggi', 'L. Kepala', 'LiLA', 'Status Gizi']],
      body: bodyWali,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.3,
        textColor: [30, 41, 59],
        lineColor: [209, 220, 230],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: warnaKepalaTabel,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 24 },
        2: { halign: 'center', cellWidth: 16 },
        3: { halign: 'right', cellWidth: 20 },
        4: { halign: 'right', cellWidth: 21 },
        5: { halign: 'right', cellWidth: 22 },
        6: { halign: 'right', cellWidth: 19 },
        7: { halign: 'center' },
      },
    })
    y = doc.lastAutoTable.finalY + 6
  } else {
    const bodyKader = barisTahun.map((k, idx) => {
      const statusValidasi = !k.ada_pengukuran
        ? 'Tidak hadir'
        : k.divalidasi_oleh
          ? 'Tervalidasi'
          : 'Menunggu'
      return [
        String(idx + 1),
        tanggalPendek(k.tanggal_kunjungan),
        k.usia_bulan != null ? `${k.usia_bulan} bln` : '-',
        k.berat_kg != null ? `${k.berat_kg}` : '-',
        k.tinggi_cm != null ? `${k.tinggi_cm}` : '-',
        k.lingkar_kepala_cm != null ? `${k.lingkar_kepala_cm}` : '-',
        k.lingkar_lengan_atas_cm != null ? `${k.lingkar_lengan_atas_cm}` : '-',
        labelUkur(k) ?? '-',
        labelStatus(k.status_tb_u) ?? '-',
        labelStatus(k.status_bb_tb) ?? '-',
        k.naik_berat_badan ?? '-',
        statusValidasi,
      ]
    })

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, bottom: 18 },
      head: [[
        'No', 'Tanggal', 'Usia', 'BB (kg)', 'TB (cm)', 'LK (cm)', 'LiLA',
        'BB/U', 'TB/U', 'BB/TB', 'Naik', 'Validasi',
      ]],
      body: bodyKader,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        cellPadding: 1.9,
        textColor: [30, 41, 59],
        lineColor: [209, 220, 230],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: warnaKepalaTabel,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { cellWidth: 21 },
        2: { halign: 'center', cellWidth: 13 },
        3: { halign: 'right', cellWidth: 13 },
        4: { halign: 'right', cellWidth: 13 },
        5: { halign: 'right', cellWidth: 13 },
        6: { halign: 'right', cellWidth: 12 },
        7: { halign: 'center', cellWidth: 20 },
        8: { halign: 'center', cellWidth: 18 },
        9: { halign: 'center', cellWidth: 20 },
        10: { halign: 'center', cellWidth: 10 },
        11: { halign: 'center', cellWidth: 21 },
      },
    })
    y = doc.lastAutoTable.finalY + 6

    // --- 6. TABEL PEMERIKSAAN & PROGRAM (KHUSUS KADER) ----------------------
    const denganPemeriksaan = barisTahun.filter(
      (k) => Boolean(k.kpsp) || k.kelas_ibu_balita != null || k.mbg != null,
    )
    if (denganPemeriksaan.length > 0) {
      if (y > tinggiHalaman - 42) {
        doc.addPage()
        y = 18
      }
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.setTextColor(...warnaUtama)
      doc.text(`Pemeriksaan & Program Tahun ${tahun}`, margin, y + 3)
      y += 5

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: 18 },
        head: [['Tanggal', 'KPSP', 'Kelas Ibu Balita', 'MBG']],
        body: denganPemeriksaan.map((k) => [
          tanggalPendek(k.tanggal_kunjungan),
          LABEL_KPSP[k.kpsp] ?? '-',
          teksYaTidak(k.kelas_ibu_balita),
          teksYaTidak(k.mbg),
        ]),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 2.2,
          textColor: [30, 41, 59],
          lineColor: [209, 220, 230],
          lineWidth: 0.2,
        },
        headStyles: {
          fillColor: warnaKepalaTabel,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 36 },
          1: { halign: 'center' },
          2: { halign: 'center' },
          3: { halign: 'center' },
        },
      })
    }
  }

  // --- 7. FOOTER DI SETIAP HALAMAN -----------------------------------------
  const totalHalaman = doc.getNumberOfPages()
  const waktuCetak = formatWaktuCetak(new Date())
  for (let h = 1; h <= totalHalaman; h += 1) {
    doc.setPage(h)
    doc.setDrawColor(214, 224, 234)
    doc.setLineWidth(0.25)
    doc.line(margin, tinggiHalaman - 12, lebarHalaman - margin, tinggiHalaman - 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(100, 116, 139)
    const kiri = modeWali
      ? `Smart Posyandu · Diunduh ${waktuCetak}`
      : `Smart Posyandu · Dicetak oleh ${dicetakOleh || 'Petugas'} pada ${waktuCetak}`
    doc.text(kiri, margin, tinggiHalaman - 7.5)
    doc.text(`Halaman ${h} dari ${totalHalaman}`, lebarHalaman - margin, tinggiHalaman - 7.5, {
      align: 'right',
    })
  }

  const namaBerkas = namaBerkasPdf({
    awalan: modeWali ? 'perkembangan' : 'rekap-tahunan',
    namaBalita: balita?.nama_lengkap,
    tahun,
  })
  doc.save(namaBerkas)
  return { namaBerkas, jumlahBaris: barisTahun.length }
}
