import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import {
  createTarGz,
  normalizeTarPath,
  parseTarEntries,
  readTarGz,
  tarEntriesFromDirectory
} from '../lib/tar-gz.mjs'

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mcode-packaging-tar-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('createTarGz/readTarGz round-trips files and directories deterministically', (t) => {
  const dir = tempDir(t)
  const entries = [
    { path: 'runtimes/', type: 'directory' },
    {
      path: `runtimes/node-${'a'.repeat(64)}/bin/node`,
      data: Buffer.from('fake-node-binary'),
      mode: 0o755
    },
    { path: 'orcad/out/package.json', data: Buffer.from('{"commit":"x"}'), mode: 0o644 },
    { path: 'LICENSE', data: Buffer.from('MIT') },
    { path: 'VERSION', data: Buffer.from('orca 1.4.324\nnode 24.22.3\n') }
  ]
  const first = createTarGz(entries, { mtimeSeconds: 1700000000, level: 9 })
  const second = createTarGz(entries, { mtimeSeconds: 1700000000, level: 9 })
  assert.equal(first.equals(second), true, 'same entries/mtime must produce identical gzip bytes')
  const archivePath = join(dir, 'pkg.tar.gz')
  writeFileSync(archivePath, first)
  const archive = readTarGz(archivePath)
  assert.equal(archive.sizeBytes, first.length)
  assert.equal(archive.sha256.length, 64)
  const byPath = new Map(archive.entries.map((entry) => [entry.path, entry]))
  assert.equal(byPath.get('LICENSE').data.toString('utf8'), 'MIT')
  assert.equal(byPath.get('orcad/out/package.json').data.toString('utf8'), '{"commit":"x"}')
  const nodeEntry = byPath.get(`runtimes/node-${'a'.repeat(64)}/bin/node`)
  assert.equal(nodeEntry.data.toString('utf8'), 'fake-node-binary')
  assert.equal(nodeEntry.mode, 0o755)
  assert.equal(byPath.get('runtimes').type, 'directory')
  assert.equal(archive.entries.filter((entry) => entry.type === 'file').length, 4)
})

test('tar writer handles long paths and readers parse ustar prefix fields', () => {
  const longPath = `orcad/${'very-long-segment/'.repeat(8)}file.txt`
  assert.ok(Buffer.byteLength(longPath) > 100)
  const gz = createTarGz([{ path: longPath, data: Buffer.from('long') }], { mtimeSeconds: 0 })
  const entries = parseTarEntries(gunzipSync(gz))
  const longEntry = entries.find((entry) => entry.type === 'file')
  assert.equal(longEntry.path, longPath)
  assert.equal(longEntry.data.toString('utf8'), 'long')
})

test('tarEntriesFromDirectory mirrors a staging tree and normalizes paths', (t) => {
  const dir = tempDir(t)
  mkdirSync(join(dir, 'orcad', 'bin'), { recursive: true })
  writeFileSync(join(dir, 'orcad', 'bin', 'tool'), 'tool')
  writeFileSync(join(dir, 'VERSION'), 'v')
  const entries = tarEntriesFromDirectory(dir)
  const files = entries.filter((entry) => entry.type === 'file').map((entry) => entry.path).sort()
  assert.deepEqual(files, ['VERSION', 'orcad/bin/tool'])
  assert.equal(normalizeTarPath('./orcad/'), 'orcad')
  assert.equal(normalizeTarPath('orcad///'), 'orcad')
})

test('tar reader rejects malformed numeric headers', () => {
  const block = Buffer.alloc(512)
  block.write('bad-entry', 0, 'latin1')
  block.fill(0x39, 124, 136)
  assert.throws(() => parseTarEntries(block), /Invalid tar numeric field/)
})
