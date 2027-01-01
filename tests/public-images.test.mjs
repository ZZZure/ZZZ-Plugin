import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { loadSource } from './helpers/isolated-source.mjs'

test('公共图片请求复用、失败冷却、超时和并发限制，拒绝非图像与未知图标域名', async () => {
  let calls = 0, active = 0, max = 0, now = 0
  const png = Buffer.from('89504e470d0a1a0a00', 'hex')
  const ctx = vm.createContext({ Buffer, Date: { now: () => now }, AbortSignal })
  const image = loadSource(ctx, 'lib/publicImages.ts', {
    'node-fetch': { default: async (url, options) => {
      calls++
      assert.ok(options.signal)
      max = Math.max(++active, max)
      await new Promise(resolve => setImmediate(resolve))
      active--
      return { ok: true, arrayBuffer: async () => url.endsWith('bad') ? Buffer.from('html') : png }
    } }
  })
  const url = 'https://sdk-webstatic.mihoyo.com/upload/ann/a'
  assert.equal(await image.publicIcon('https://example.org/demo'), '')
  await Promise.all([image.publicIcon(url), image.publicIcon(url)])
  assert.match(await image.publicIcon(url), /^data:image\/png/)
  assert.equal(calls, 1)
  assert.equal(await image.publicIcon(url + 'bad'), '')
  assert.equal(await image.publicIcon(url + 'bad'), '')
  assert.equal(calls, 2)
  now = 31000
  await image.publicIcon(url + 'bad')
  assert.equal(calls, 3)
  image.clearImageCache()
  await image.publicIcon(url)
  assert.equal(calls, 4)
  await Promise.all(Array.from({ length: 24 }, (_, i) => image.publicIcon(url + i)))
  assert.equal(max, 8)
})

test('同批缺图共享节点探测，节点缓存过期后重新选择', async () => {
  let now = 0, count = 0
  const assets = loadSource(vm.createContext({ Date: { now: () => now } }), 'lib/assets.ts', {
    '../utils/network.js': { findLowestLatencyUrl: async () => 'node' + ++count },
    './assets/const.js': { URL_LIB: { host: 'node' } }
  })
  assert.deepEqual(await Promise.all([assets.getFatestUrl(), assets.getFatestUrl()]), ['node1', 'node1'])
  assert.equal(await assets.getFatestUrl(), 'node1')
  now += 300001
  assert.equal(await assets.getFatestUrl(), 'node2')
})
