// 回归测试：回退加密不得把明文密钥写到密文旁边，且往返解密正常。
// 运行：node --test tests/secrets-fallback.test.mjs
// 说明：在非 Windows / 无 Electron safeStorage 的环境走 AES 回退路径；
// Windows 正常路径（safeStorage/DPAPI）不经过 localKey，不受本测试覆盖。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setRootPath } from '../app/paths.mjs'
import { refreshSecretsRoot, setSecret, getSecret } from '../app/secrets.mjs'

test('回退路径：不生成 dlw-secrets.key，token 往返一致', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dlw-secrets-test-'))
  setRootPath(dir)
  refreshSecretsRoot()
  setSecret('account:test', 'token-123')
  assert.equal(getSecret('account:test'), 'token-123')
  // safeStorage/DPAPI 可用时也不会生成 key 文件；回退时同样不许生成
  assert.equal(fs.existsSync(path.join(dir, 'dlw-secrets.key')), false)
  const store = fs.readFileSync(path.join(dir, 'dlw-secrets.json'), 'utf8')
  assert.equal(store.includes('token-123'), false)
})
