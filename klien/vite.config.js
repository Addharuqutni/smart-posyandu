import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { skripAksesAwal } from './src/logika/akses-awal.js'

// Konfigurasi dipusat di `.env` root proyek, dipakai bersama server.
// Tanpa `envDir`, Vite hanya mencari `.env` di dalam folder klien/, sehingga
// VITE_API tidak terbaca bila berkasnya di root.
const akar = fileURLToPath(new URL('..', import.meta.url))

// Path API yang diteruskan ke server Node saat pengembangan.
//
// Saat VITE_API kosong (bawaan, dan bentuk yang benar untuk produksi), klien
// memanggil path relatif ke origin yang sama. Di VPS itu ditangani Nginx. Di
// mesin pengembang origin-nya Vite, yang tanpa proksi ini menjawab setiap
// `/konten-publik` dengan index.html -- `fetch` lalu gagal saat `.json()`, dan
// layar menampilkan galat koneksi padahal server sehat.
//
// Daftar ini dijaga oleh `server/tests/proksi.test.js`, yang membandingkannya
// dengan rute yang benar-benar didaftarkan Express, sehingga path baru tidak
// bisa lolos tanpa disadari.
const JALUR_API = [
  'masuk', 'keluar', 'saya', 'akun-saya', 'sinkron', 'balita', 'kunjungan',
  'validasi', 'pengguna', 'sesi', 'rekap', 'ekspor.csv', 'ekspor.xlsx', 'kualitas',
  'cadangan', 'posyandu', 'konten-publik', 'aktivitas', 'wali', 'sehat', 'metrik', 'waktu', 'impor', 'panduan',
]

// PORT_SERVER hanya untuk pengembangan lokal saat 3000 dipakai proses lain.
const PORT_SERVER = process.env.PORT_SERVER || 3000
const proksi = Object.fromEntries(
  JALUR_API.map((j) => [`/${j}`, `http://127.0.0.1:${PORT_SERVER}`]),
)

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    // Preferensi aksesibilitas harus terbaca sebelum paint pertama; skrip
    // kecil ini disisipkan ke <head> index.html saat dev dan bangun.
    {
      name: 'akses-awal',
      transformIndexHtml: (html) =>
        html.replace('</head>', `    <script>${skripAksesAwal()}</script>\n  </head>`),
    },
  ],
  envDir: akar,
  esbuild: {
    legalComments: 'none',
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        // Pisahkan runtime React ke chunk tetap agar pembaruan kode aplikasi
        // tidak memaksa ponsel warga & tablet kader mengunduh ulang React.
        manualChunks(id) {
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react'
          }
          return undefined
        },
      },
    },
  },
  // Host disamakan dengan API (VITE_API di .env) supaya cookie SameSite=Strict
  // tidak dianggap lintas-situs saat pengembangan di http.
  server: { host: '127.0.0.1', port: Number(process.env.PORT_KLIEN || 5173), proxy: proksi },
})
