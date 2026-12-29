// 回归测试：单连接下载必须校验实际收到长度（截断/超发不能当成品，.part 保留供续传）。
// 运行：node --test tests/downloader-length.test.mjs（需要 undici 依赖，与正式构建一致）
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { downloadFile, closeDownloader } from '../app/downloader.mjs'

after(async () => { await closeDownloader({ destroy: true }) })

function tmpTarget() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dlw-dl-test-'))
  return path.join(dir, 'file.bin')
}

// 裸 TCP 服务器：handler(reqText, socket) 自行写原始 HTTP 响应，可模拟截断/超发
function serve(handler) {
  return new Promise((resolve) => {
    const server = net.createServer((socket) => {
      let buf = ''
      socket.on('data', (d) => {
        buf += d.toString('latin1')
        if (buf.includes('\r\n\r\n')) handler(buf, socket)
      })
      socket.on('error', () => {})
    })
    server.listen(0, '127.0.0.1', () => {
      resolve({ url: `http://127.0.0.1:${server.address().port}/file.bin`, close: () => server.close() })
    })
  })
}

test('正常下载：长度一致时成功落盘', async () => {
  const { url, close } = await serve((req, socket) => {
    socket.end('HTTP/1.1 200 OK\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello')
  })
  const target = tmpTarget()
  try {
    const bytes = await downloadFile(url, target, { threads: 1 })
    assert.equal(bytes, 5)
    assert.equal(fs.readFileSync(target, 'utf8'), 'hello')
  } finally { close() }
})

test('截断：Content-Length 10 只发 5 字节就断开，不能当成品，.part 保留', async () => {
  const { url, close } = await serve((req, socket) => {
    if (/range: bytes=5-/i.test(req)) {
      // 续传请求也只给 2 字节就断，始终补不齐
      socket.end('HTTP/1.1 206 Partial Content\r\nContent-Range: bytes 5-9/10\r\nContent-Length: 5\r\nConnection: close\r\n\r\nab')
    } else {
      socket.end('HTTP/1.1 200 OK\r\nContent-Length: 10\r\nConnection: close\r\n\r\nhello')
    }
  })
  const target = tmpTarget()
  try {
    await assert.rejects(() => downloadFile(url, target, { threads: 1 }))
    assert.equal(fs.existsSync(target), false)
    assert.equal(fs.existsSync(target + '.part'), true)
    assert.ok(fs.statSync(target + '.part').size <= 10)
  } finally { close() }
})

test('续传补齐：截断后按 Range 补齐剩余字节则成功', async () => {
  const { url, close } = await serve((req, socket) => {
    if (/range: bytes=5-/i.test(req)) {
      socket.end('HTTP/1.1 206 Partial Content\r\nContent-Range: bytes 5-9/10\r\nContent-Length: 5\r\nConnection: close\r\n\r\nworld')
    } else {
      socket.end('HTTP/1.1 200 OK\r\nContent-Length: 10\r\nConnection: close\r\n\r\nhello')
    }
  })
  const target = tmpTarget()
  try {
    const bytes = await downloadFile(url, target, { threads: 1 })
    assert.equal(bytes, 10)
    assert.equal(fs.readFileSync(target, 'utf8'), 'helloworld')
  } finally { close() }
})

test('超发：清单大小 5 却发 10 字节，立刻中止且不落成品', async () => {
  const { url, close } = await serve((req, socket) => {
    socket.end('HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n0123456789')
  })
  const target = tmpTarget()
  try {
    await assert.rejects(() => downloadFile(url, target, { threads: 1, size: 5 }))
    assert.equal(fs.existsSync(target), false)
    if (fs.existsSync(target + '.part')) assert.ok(fs.statSync(target + '.part').size <= 5)
  } finally { close() }
})
