// Uji endpoint unduh panduan PDF di Landing Page (docs/panduan/).
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')
const panduanRouter = require('../src/routes/panduan')

function buatServerUji() {
  const app = express()
  app.use(panduanRouter)
  return new Promise((resolve) => {
    const server = http.createServer(app)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({ server, asal: `http://127.0.0.1:${port}` })
    })
  })
}

test('ringkasanPanduan memuat 3 panduan PDF peran (kader, nakes, admin) dan semuanya tersedia', () => {
  const daftar = panduanRouter.ringkasanPanduan()
  assert.deepEqual(daftar.map((d) => d.kode), ['kader', 'nakes', 'admin'])
  for (const item of daftar) {
    assert.equal(item.format, 'PDF')
    assert.equal(item.tersedia, true, `${item.nama_berkas} harus ada di docs/panduan/`)
    assert.ok(item.ukuran_byte > 100_000, `${item.nama_berkas} ukuran terlalu kecil`)
  }
})

test('GET /panduan dan GET /panduan/:kode menyajikan PDF sah serta menolak path tak dikenal', async () => {
  const { server, asal } = await buatServerUji()
  try {
    const resList = await fetch(`${asal}/panduan`)
    assert.equal(resList.status, 200)
    const bodyList = await resList.json()
    assert.equal(bodyList.panduan.length, 3)

    for (const kode of ['kader', 'nakes', 'admin']) {
      const res = await fetch(`${asal}/panduan/${kode}`)
      assert.equal(res.status, 200)
      assert.match(res.headers.get('content-type') || '', /application\/pdf/)
      assert.match(res.headers.get('content-disposition') || '', /attachment; filename="Panduan-Smart-Posyandu-/)
      const buf = Buffer.from(await res.arrayBuffer())
      assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-')
    }

    const res404 = await fetch(`${asal}/panduan/tidak-ada`)
    assert.equal(res404.status, 404)

    const resTraversal = await fetch(`${asal}/panduan/..%2F..%2Fpackage.json`)
    assert.equal(resTraversal.status, 404)
  } finally {
    await new Promise((r) => server.close(r))
  }
})
