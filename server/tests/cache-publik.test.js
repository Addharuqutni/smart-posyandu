const test = require('node:test')
const assert = require('node:assert/strict')
const cachePublik = require('../src/domain/cache-publik')

test('cache publik menyimpan hasil dan menghindari kueri ulang selama TTL', async () => {
  cachePublik.kosongkan()
  let dipanggil = 0
  const pemuat = async () => ({ n: ++dipanggil })
  const a = await cachePublik.ambil('konten:semua', pemuat, 5000)
  const b = await cachePublik.ambil('konten:semua', pemuat, 5000)
  assert.deepEqual(a, { n: 1 })
  assert.deepEqual(b, { n: 1 })
  assert.equal(dipanggil, 1)
})

test('kosongkan(awalan) hanya menghapus kunci yang cocok', async () => {
  cachePublik.kosongkan()
  let k = 0
  let p = 0
  await cachePublik.ambil('konten:semua', async () => ++k, 5000)
  await cachePublik.ambil('posyandu:publik', async () => ++p, 5000)
  cachePublik.kosongkan('konten:')
  assert.equal(await cachePublik.ambil('konten:semua', async () => ++k, 5000), 2)
  assert.equal(await cachePublik.ambil('posyandu:publik', async () => ++p, 5000), 1)
})
