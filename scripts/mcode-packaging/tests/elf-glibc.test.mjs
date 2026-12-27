import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createTarGz } from '../lib/tar-gz.mjs'
import { inspectElfBuffer, verifyPackage } from '../verify-elf-glibc.mjs'

const BASE_VADDR = 0x400000

function writeProgramHeader(buf, offset, header) {
  buf.writeUInt32LE(header.type, offset)
  buf.writeUInt32LE(header.flags ?? 4, offset + 4)
  buf.writeBigUInt64LE(BigInt(header.offset), offset + 8)
  buf.writeBigUInt64LE(BigInt(header.vaddr), offset + 16)
  buf.writeBigUInt64LE(BigInt(header.vaddr), offset + 24)
  buf.writeBigUInt64LE(BigInt(header.filesz), offset + 32)
  buf.writeBigUInt64LE(BigInt(header.memsz ?? header.filesz), offset + 40)
  buf.writeBigUInt64LE(0x1000n, offset + 48)
}

function buildElf({
  machine = 0x3e,
  needed = ['libc.so.6'],
  versions = [['GLIBC_2.28', false]],
  library = 'libc.so.6'
} = {}) {
  let strtab = '\0'
  const stringOffsets = new Map()
  const addString = (value) => {
    if (!stringOffsets.has(value)) {
      stringOffsets.set(value, Buffer.byteLength(strtab, 'utf8'))
      strtab += `${value}\0`
    }
    return stringOffsets.get(value)
  }
  const neededOffsets = needed.map(addString)
  const versionEntries = versions.map(([name, weak]) => ({
    nameOffset: addString(name),
    weak: Boolean(weak)
  }))
  const libraryOffset = addString(library)
  const strtabBuffer = Buffer.from(strtab, 'utf8')
  const strtabOffset = 256
  const verneedOffset = 512
  const dynamicOffset = 1024
  const dynamicEntries = []
  for (const offset of neededOffsets) {
    dynamicEntries.push([1n, BigInt(offset)])
  }
  dynamicEntries.push([5n, BigInt(BASE_VADDR + strtabOffset)])
  dynamicEntries.push([10n, BigInt(strtabBuffer.length)])
  if (versionEntries.length > 0) {
    dynamicEntries.push([0x6ffffffen, BigInt(BASE_VADDR + verneedOffset)])
    dynamicEntries.push([0x6fffffffn, 1n])
  }
  dynamicEntries.push([0n, 0n])
  const dynamicBuffer = Buffer.alloc(dynamicEntries.length * 16)
  dynamicEntries.forEach(([tag, value], index) => {
    dynamicBuffer.writeBigUInt64LE(tag, index * 16)
    dynamicBuffer.writeBigUInt64LE(value, index * 16 + 8)
  })
  const totalSize = Math.max(dynamicOffset + dynamicBuffer.length, 2048)
  const buf = Buffer.alloc(totalSize)
  buf[0] = 0x7f
  buf[1] = 0x45
  buf[2] = 0x4c
  buf[3] = 0x46
  buf[4] = 2
  buf[5] = 1
  buf[6] = 1
  buf.writeUInt16LE(3, 16)
  buf.writeUInt16LE(machine, 18)
  buf.writeUInt32LE(1, 20)
  buf.writeBigUInt64LE(64n, 32)
  buf.writeUInt16LE(64, 52)
  buf.writeUInt16LE(56, 54)
  buf.writeUInt16LE(2, 56)
  writeProgramHeader(buf, 64, {
    type: 1,
    flags: 5,
    offset: 0,
    vaddr: BASE_VADDR,
    filesz: totalSize
  })
  writeProgramHeader(buf, 64 + 56, {
    type: 2,
    flags: 6,
    offset: dynamicOffset,
    vaddr: BASE_VADDR + dynamicOffset,
    filesz: dynamicBuffer.length
  })
  strtabBuffer.copy(buf, strtabOffset)
  dynamicBuffer.copy(buf, dynamicOffset)
  if (versionEntries.length > 0) {
    buf.writeUInt16LE(1, verneedOffset)
    buf.writeUInt16LE(versionEntries.length, verneedOffset + 2)
    buf.writeUInt32LE(libraryOffset, verneedOffset + 4)
    buf.writeUInt32LE(16, verneedOffset + 8)
    buf.writeUInt32LE(0, verneedOffset + 12)
    versionEntries.forEach((entry, index) => {
      const aux = verneedOffset + 16 + index * 16
      buf.writeUInt32LE(0, aux)
      buf.writeUInt16LE(entry.weak ? 2 : 0, aux + 4)
      buf.writeUInt16LE(index + 1, aux + 6)
      buf.writeUInt32LE(entry.nameOffset, aux + 8)
      buf.writeUInt32LE(index + 1 < versionEntries.length ? 16 : 0, aux + 12)
    })
  }
  return buf
}

function createTempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mcode-packaging-elf-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function writeSyntheticPackage(t, target, options = {}) {
  const arch = target.includes('arm64') ? 'arm64' : 'x64'
  const machine = options.machine ?? (arch === 'arm64' ? 0xb7 : 0x3e)
  const marker = options.marker ?? 'b'.repeat(64)
  const elf = buildElf({ machine, versions: options.versions, needed: options.needed })
  const files = [
    `runtimes/node-${marker}/bin/node`,
    'orcad/node_modules/node-pty/build/Release/pty.node',
    'orcad/node_modules/node-pty/build/Release/journal-file-lock',
    'orcad/node_modules/@parcel/watcher/watcher.node',
    'orcad/bin/orca-provider-exec',
    'orcad/bin/orca-terminal-host',
    'orcad/bin/orca-worktree-cow-clone',
    `orcad/ripgrep/linux-${arch}/rg`
  ].filter((file) => file !== options.missing)
  const entries = [{ path: 'orcad/.runtime-node', data: Buffer.from(`${marker}\n`) }]
  for (const file of files) {
    entries.push({ path: file, data: options.dataByPath?.[file] ?? elf, mode: 0o755 })
  }
  const archivePath = join(createTempDir(t), 'pkg.tar.gz')
  writeFileSync(archivePath, createTarGz(entries, { mtimeSeconds: 1 }))
  return archivePath
}

test('inspectElfBuffer parses arch, needed libraries and highest non-weak GLIBC', () => {
  const x64 = inspectElfBuffer(buildElf({ machine: 0x3e }))
  assert.equal(x64.arch, 'x86_64')
  assert.equal(x64.isStatic, false)
  assert.deepEqual(x64.needed, ['libc.so.6'])
  assert.equal(x64.highestGlibc, '2.28')

  const arm64 = inspectElfBuffer(buildElf({ machine: 0xb7, versions: [['GLIBC_2.17', false]] }))
  assert.equal(arm64.arch, 'aarch64')
  assert.equal(arm64.highestGlibc, '2.17')

  const mixed = inspectElfBuffer(
    buildElf({
      versions: [
        ['GLIBC_2.28', false],
        ['GLIBC_2.34', true],
        ['GLIBC_2.7', false]
      ]
    })
  )
  assert.equal(mixed.highestGlibc, '2.28')
  assert.equal(mixed.weakHighestGlibc, '2.34')
})

test('inspectElfBuffer reports static binaries and non-numeric GLIBC markers', () => {
  const staticElf = inspectElfBuffer(buildElf({ needed: [], versions: [] }))
  assert.equal(staticElf.isStatic, true)
  assert.equal(staticElf.highestGlibc, null)
  const privateMarker = inspectElfBuffer(buildElf({ versions: [['GLIBC_PRIVATE', false]] }))
  assert.equal(privateMarker.nonNumericGlibcNeeds.length, 1)
  assert.throws(() => inspectElfBuffer(Buffer.from('not elf')), /shorter than the ELF header/)
  const wrongClass = buildElf()
  wrongClass[4] = 1
  assert.throws(() => inspectElfBuffer(wrongClass), /Unsupported ELF class/)
})

test('verifyPackage passes x64 and arm64 packages with GLIBC <= 2.28', (t) => {
  const x64 = verifyPackage({
    packagePath: writeSyntheticPackage(t, 'linux-x64-glibc'),
    target: 'linux-x64-glibc'
  })
  assert.equal(x64.ok, true, JSON.stringify(x64.violations))
  assert.equal(x64.binaries.length, 8)
  assert.equal(x64.highestGlibc, '2.28')
  assert.equal(x64.missing.length, 0)

  const arm64 = verifyPackage({
    packagePath: writeSyntheticPackage(t, 'linux-arm64-glibc'),
    target: 'linux-arm64-glibc'
  })
  assert.equal(arm64.ok, true, JSON.stringify(arm64.violations))
  assert.equal(arm64.binaries.every((item) => item.arch === 'aarch64'), true)
  assert.equal(arm64.highestGlibc, '2.28')
})

test('verifyPackage rejects wrong architecture, GLIBC > 2.28 and missing binaries', (t) => {
  const wrongArch = verifyPackage({
    packagePath: writeSyntheticPackage(t, 'linux-x64-glibc', { machine: 0xb7 }),
    target: 'linux-x64-glibc'
  })
  assert.equal(wrongArch.ok, false)
  assert.ok(wrongArch.violations.some((violation) => violation.reason.includes('expected x86_64')))

  const tooNew = verifyPackage({
    packagePath: writeSyntheticPackage(t, 'linux-x64-glibc', {
      versions: [['GLIBC_2.28', false], ['GLIBC_2.29', false]]
    }),
    target: 'linux-x64-glibc'
  })
  assert.equal(tooNew.ok, false)
  assert.ok(tooNew.violations.some((violation) => violation.reason.includes('GLIBC_2.29')))

  const missing = verifyPackage({
    packagePath: writeSyntheticPackage(t, 'linux-x64-glibc', { missing: 'orcad/bin/orca-terminal-host' }),
    target: 'linux-x64-glibc'
  })
  assert.equal(missing.ok, false)
  assert.ok(missing.missing.includes('orca-terminal-host'))
})
