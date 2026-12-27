import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { NODE_RUNTIME_ASSETS } from '../../../src/shared/node-runtime/node-runtime-pin.ts'
import { buildManifest, inspectPackage, writeManifest } from '../build-manifest.mjs'
import { createTarGz } from '../lib/tar-gz.mjs'

const COMMIT = 'a'.repeat(40)

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mcode-packaging-manifest-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function writePackage(dir, target, overrides = {}) {
  const arch = target.includes('arm64') ? 'arm64' : 'x64'
  const marker = overrides.marker ?? NODE_RUNTIME_ASSETS[target].executableSha256
  const commit = overrides.commit ?? COMMIT
  const nodeVersion = overrides.nodeVersion ?? '24.22.3'
  const versionTarget = overrides.versionTarget ?? target
  const serverTarget = overrides.serverTarget ?? target
  const nodeSize = overrides.nodeSize ?? 128
  const entries = [
    {
      path: 'orcad/out/package.json',
      data: Buffer.from(
        `${JSON.stringify({ type: 'commonjs', private: true, version: '1.4.324', commit })}\n`
      )
    },
    {
      path: 'VERSION',
      data: Buffer.from(
        `orca 1.4.324\norcad 0.1.0+deadbeef\nnode ${nodeVersion}\ntarget ${versionTarget}\n`
      )
    },
    { path: 'orcad/.server-target', data: Buffer.from(`${serverTarget}\n`) },
    { path: 'orcad/.runtime-node', data: Buffer.from(`${marker}\n`) },
    { path: `runtimes/node-${marker}/bin/node`, data: Buffer.alloc(nodeSize, 1), mode: 0o755 },
    { path: 'LICENSE', data: Buffer.from('MIT') }
  ]
  if (overrides.omitCliPackage) {
    entries.splice(0, 1)
  }
  const buffer = createTarGz(entries, { mtimeSeconds: 123 })
  const path = join(dir, `mcode-orcad-linux-${arch}-glibc.tar.gz`)
  writeFileSync(path, buffer)
  const unpackedBytes = entries.reduce((sum, entry) => sum + entry.data.length, 0)
  return {
    path,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    sizeBytes: buffer.length,
    unpackedBytes
  }
}

test('buildManifest produces the unified schema with hashes, sizes and download URLs', (t) => {
  const dir = tempDir(t)
  const arm64 = writePackage(dir, 'linux-arm64-glibc')
  const x64 = writePackage(dir, 'linux-x64-glibc')
  const { manifest } = buildManifest({
    packages: {
      'linux-arm64-glibc': arm64.path,
      'linux-x64-glibc': x64.path
    },
    releaseBaseUrl: 'https://releases.example.com/mcode/orcad/',
    expectedOrcaCommit: COMMIT,
    expectedNodeVersion: '24.22.3'
  })
  assert.deepEqual(manifest, {
    schemaVersion: 1,
    orcaCommit: COMMIT,
    nodeVersion: '24.22.3',
    targets: {
      'linux-arm64-glibc': {
        filename: 'mcode-orcad-linux-arm64-glibc.tar.gz',
        sha256: arm64.sha256,
        sizeBytes: arm64.sizeBytes,
        unpackedBytes: arm64.unpackedBytes,
        minGlibc: '2.28',
        downloadUrl:
          'https://releases.example.com/mcode/orcad/mcode-orcad-linux-arm64-glibc.tar.gz'
      },
      'linux-x64-glibc': {
        filename: 'mcode-orcad-linux-x64-glibc.tar.gz',
        sha256: x64.sha256,
        sizeBytes: x64.sizeBytes,
        unpackedBytes: x64.unpackedBytes,
        minGlibc: '2.28',
        downloadUrl: 'https://releases.example.com/mcode/orcad/mcode-orcad-linux-x64-glibc.tar.gz'
      }
    }
  })
  const outPath = join(dir, 'nested', 'orcad-artifact-manifest.json')
  writeManifest(outPath, manifest)
  const text = readFileSync(outPath, 'utf8')
  assert.ok(text.endsWith('\n'))
  assert.deepEqual(JSON.parse(text), manifest)
})

test('buildManifest leaves downloadUrl empty without a release base URL', (t) => {
  const dir = tempDir(t)
  const arm64 = writePackage(dir, 'linux-arm64-glibc')
  const x64 = writePackage(dir, 'linux-x64-glibc')
  const { manifest } = buildManifest({
    packages: { 'linux-arm64-glibc': arm64.path, 'linux-x64-glibc': x64.path },
    expectedOrcaCommit: COMMIT
  })
  assert.equal(manifest.targets['linux-arm64-glibc'].downloadUrl, '')
  assert.equal(manifest.targets['linux-x64-glibc'].downloadUrl, '')
  assert.equal(manifest.nodeVersion, '24.22.3')
})

test('buildManifest rejects commit, Node version and target mismatches', (t) => {
  const dir = tempDir(t)
  const arm64 = writePackage(dir, 'linux-arm64-glibc')
  const x64 = writePackage(dir, 'linux-x64-glibc')
  const packages = { 'linux-arm64-glibc': arm64.path, 'linux-x64-glibc': x64.path }
  assert.throws(
    () =>
      buildManifest({
        packages,
        expectedOrcaCommit: 'b'.repeat(40),
        expectedNodeVersion: '24.22.3'
      }),
    /expected b{40}/
  )
  assert.throws(
    () =>
      buildManifest({
        packages,
        expectedOrcaCommit: COMMIT,
        expectedNodeVersion: '24.21.0'
      }),
    /ships Node 24\.22\.3, expected 24\.21\.0/
  )

  const wrongTarget = writePackage(tempDir(t), 'linux-x64-glibc', {
    versionTarget: 'linux-arm64-glibc'
  })
  assert.throws(
    () =>
      inspectPackage(wrongTarget.path, {
        target: 'linux-x64-glibc',
        expectedOrcaCommit: COMMIT
      }),
    /VERSION names target/
  )
  const wrongServerTarget = writePackage(tempDir(t), 'linux-x64-glibc', {
    serverTarget: 'linux-arm64-glibc'
  })
  assert.throws(
    () =>
      inspectPackage(wrongServerTarget.path, {
        target: 'linux-x64-glibc',
        expectedOrcaCommit: COMMIT
      }),
    /\.server-target/
  )
  const wrongMarker = writePackage(tempDir(t), 'linux-x64-glibc', {
    marker: 'c'.repeat(64)
  })
  assert.throws(
    () =>
      inspectPackage(wrongMarker.path, {
        target: 'linux-x64-glibc',
        expectedOrcaCommit: COMMIT
      }),
    /\.runtime-node/
  )
  const missingCli = writePackage(tempDir(t), 'linux-x64-glibc', { omitCliPackage: true })
  assert.throws(
    () =>
      inspectPackage(missingCli.path, {
        target: 'linux-x64-glibc',
        expectedOrcaCommit: COMMIT
      }),
    /missing orcad\/out\/package\.json/
  )
  assert.throws(
    () =>
      buildManifest({
        packages,
        releaseBaseUrl: 'not-a-url',
        expectedOrcaCommit: COMMIT
      }),
    /http/
  )
})

test('buildManifest rejects mixed commits and missing targets', (t) => {
  const dir = tempDir(t)
  const arm64 = writePackage(dir, 'linux-arm64-glibc')
  const x64 = writePackage(dir, 'linux-x64-glibc', { commit: 'd'.repeat(40) })
  assert.throws(
    () =>
      inspectPackage(x64.path, {
        target: 'linux-x64-glibc',
        expectedOrcaCommit: COMMIT
      }),
    /built from orca commit/
  )
  assert.throws(
    () =>
      buildManifest({
        packages: { 'linux-arm64-glibc': arm64.path },
        expectedOrcaCommit: COMMIT
      }),
    /Missing package path for linux-x64-glibc/
  )
})
