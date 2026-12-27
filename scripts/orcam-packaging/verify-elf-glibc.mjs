#!/usr/bin/env node
// Zero-dependency ELF64 parser that gates Orca-M orcad packages by architecture and GLIBC symbol floor.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { assertSafeTarPath, readTarGz } from './lib/tar-gz.mjs'

export const DEFAULT_MAX_GLIBC = '2.28'

const ELF_MACHINE_NAMES = new Map([
  [0x03, 'x86'],
  [0x28, 'arm'],
  [0x3e, 'x86_64'],
  [0xb7, 'aarch64']
])

const TARGETS = new Map([
  [
    'linux-arm64-glibc',
    { arch: 'arm64', elfArch: 'aarch64', machine: 0xb7, ripgrepPlatform: 'linux-arm64' }
  ],
  [
    'linux-x64-glibc',
    { arch: 'x64', elfArch: 'x86_64', machine: 0x3e, ripgrepPlatform: 'linux-x64' }
  ]
])

const ARCH_TARGETS = new Map([
  ['arm64', 'linux-arm64-glibc'],
  ['x64', 'linux-x64-glibc']
])

function parseVersion(version) {
  return version.split('.').map((part) => Number.parseInt(part, 10))
}

export function compareVersions(left, right) {
  const a = parseVersion(left)
  const b = parseVersion(right)
  const length = Math.max(a.length, b.length)
  for (let i = 0; i < length; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0)
    if (diff !== 0) {
      return diff < 0 ? -1 : 1
    }
  }
  return 0
}

function toSafeNumber(value, label) {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`ELF ${label} exceeds safe integer range`)
  }
  return Number(value)
}

function readCStringAt(buffer, offset) {
  if (offset < 0 || offset >= buffer.length) {
    throw new Error(`ELF string offset ${offset} is outside the file`)
  }
  let end = offset
  while (end < buffer.length && buffer[end] !== 0) {
    end += 1
  }
  if (end >= buffer.length) {
    throw new Error('ELF string table entry is not NUL-terminated')
  }
  return buffer.toString('utf8', offset, end)
}

export function inspectElfBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 64) {
    throw new Error('Not an ELF64 file: shorter than the ELF header')
  }
  if (buffer[0] !== 0x7f || buffer[1] !== 0x45 || buffer[2] !== 0x4c || buffer[3] !== 0x46) {
    throw new Error('Not an ELF file: missing ELF magic')
  }
  if (buffer[4] !== 2) {
    throw new Error(`Unsupported ELF class ${buffer[4]} (expected ELF64)`)
  }
  if (buffer[5] !== 1) {
    throw new Error(`Unsupported ELF data encoding ${buffer[5]} (expected little-endian)`)
  }
  const eType = buffer.readUInt16LE(16)
  const eMachine = buffer.readUInt16LE(18)
  const ePhoff = toSafeNumber(buffer.readBigUInt64LE(32), 'e_phoff')
  const ePhentsize = buffer.readUInt16LE(54)
  const ePhnum = buffer.readUInt16LE(56)
  if (ePhentsize < 56) {
    throw new Error(`Invalid ELF program header entry size ${ePhentsize}`)
  }
  if (ePhnum > 0 && ePhoff + ePhnum * ePhentsize > buffer.length) {
    throw new Error('ELF program header table extends outside the file')
  }
  const loadSegments = []
  let dynamicOffset = null
  let dynamicSize = 0
  let interp = null
  for (let index = 0; index < ePhnum; index += 1) {
    const ph = ePhoff + index * ePhentsize
    const pType = buffer.readUInt32LE(ph)
    const pOffset = toSafeNumber(buffer.readBigUInt64LE(ph + 8), 'p_offset')
    const pVaddr = toSafeNumber(buffer.readBigUInt64LE(ph + 16), 'p_vaddr')
    const pFilesz = toSafeNumber(buffer.readBigUInt64LE(ph + 32), 'p_filesz')
    const pMemsz = toSafeNumber(buffer.readBigUInt64LE(ph + 40), 'p_memsz')
    if (pType === 1) {
      loadSegments.push({ vaddr: pVaddr, offset: pOffset, filesz: pFilesz, memsz: pMemsz })
    } else if (pType === 2) {
      dynamicOffset = pOffset
      dynamicSize = pFilesz
    } else if (pType === 3) {
      const raw = buffer.subarray(pOffset, pOffset + pFilesz)
      const nul = raw.indexOf(0)
      interp = raw.toString('utf8', 0, nul === -1 ? raw.length : nul)
    }
  }
  const vaddrToOffset = (address, label) => {
    for (const segment of loadSegments) {
      if (address >= segment.vaddr && address < segment.vaddr + segment.filesz) {
        return segment.offset + (address - segment.vaddr)
      }
    }
    throw new Error(`ELF ${label} virtual address 0x${address.toString(16)} is not mapped in a PT_LOAD`)
  }
  const result = {
    classBits: 64,
    endian: 'little',
    type: eType,
    machine: eMachine,
    arch: ELF_MACHINE_NAMES.get(eMachine) ?? `0x${eMachine.toString(16)}`,
    interp,
    isDynamic: dynamicOffset !== null,
    isStatic: dynamicOffset === null,
    needed: [],
    soname: null,
    glibcNeeds: [],
    nonNumericGlibcNeeds: [],
    weakHighestGlibc: null,
    highestGlibc: null
  }
  if (dynamicOffset === null) {
    return result
  }
  if (dynamicOffset + dynamicSize > buffer.length) {
    throw new Error('ELF dynamic segment extends outside the file')
  }
  let strtabAddress = null
  let strtabSize = null
  let verneedAddress = null
  let verneedCount = 0
  const neededOffsets = []
  let sonameOffset = null
  for (let cursor = dynamicOffset; cursor + 16 <= dynamicOffset + dynamicSize; cursor += 16) {
    const tag = buffer.readBigUInt64LE(cursor)
    const value = buffer.readBigUInt64LE(cursor + 8)
    if (tag === 0n) {
      break
    }
    if (tag === 1n) {
      neededOffsets.push(toSafeNumber(value, 'DT_NEEDED'))
    } else if (tag === 5n) {
      strtabAddress = toSafeNumber(value, 'DT_STRTAB')
    } else if (tag === 10n) {
      strtabSize = toSafeNumber(value, 'DT_STRSZ')
    } else if (tag === 14n) {
      sonameOffset = toSafeNumber(value, 'DT_SONAME')
    } else if (tag === 0x6ffffffen) {
      verneedAddress = toSafeNumber(value, 'DT_VERNEED')
    } else if (tag === 0x6fffffffn) {
      verneedCount = toSafeNumber(value, 'DT_VERNEEDNUM')
    }
  }
  if (strtabAddress === null) {
    throw new Error('ELF dynamic section has no DT_STRTAB')
  }
  const strtabOffset = vaddrToOffset(strtabAddress, 'DT_STRTAB')
  if (strtabOffset >= buffer.length) {
    throw new Error('ELF string table starts outside the file')
  }
  const strtabEnd =
    strtabSize === null ? buffer.length : Math.min(buffer.length, strtabOffset + strtabSize)
  const readDynamicString = (stringOffset) => {
    const offset = strtabOffset + stringOffset
    if (offset < strtabOffset || offset >= strtabEnd) {
      throw new Error(`ELF dynamic string offset ${stringOffset} is outside DT_STRTAB`)
    }
    return readCStringAt(buffer, offset)
  }
  result.needed = neededOffsets.map(readDynamicString)
  if (sonameOffset !== null) {
    result.soname = readDynamicString(sonameOffset)
  }
  result.isStatic = interp === null && result.needed.length === 0
  if (verneedAddress !== null && verneedCount > 0) {
    let verneedOffset = vaddrToOffset(verneedAddress, 'DT_VERNEED')
    const seenVersions = new Set()
    let guard = 0
    for (let index = 0; index < verneedCount; index += 1) {
      if (verneedOffset + 16 > buffer.length) {
        throw new Error('ELF verneed entry extends outside the file')
      }
      const vnCnt = buffer.readUInt16LE(verneedOffset + 2)
      const vnFile = buffer.readUInt32LE(verneedOffset + 4)
      const vnAux = buffer.readUInt32LE(verneedOffset + 8)
      const vnNext = buffer.readUInt32LE(verneedOffset + 12)
      const library = readDynamicString(vnFile)
      let auxOffset = verneedOffset + vnAux
      for (let auxIndex = 0; auxIndex < vnCnt; auxIndex += 1) {
        guard += 1
        if (guard > 100000 || auxOffset + 16 > buffer.length) {
          throw new Error('ELF vernaux entry extends outside the file')
        }
        const flags = buffer.readUInt16LE(auxOffset + 4)
        const nameOffset = buffer.readUInt32LE(auxOffset + 8)
        const auxNext = buffer.readUInt32LE(auxOffset + 12)
        const name = readDynamicString(nameOffset)
        const key = `${library}\0${name}\0${flags}`
        if (!seenVersions.has(key)) {
          seenVersions.add(key)
          const need = { name, library, weak: (flags & 0x2) !== 0 }
          result.glibcNeeds.push(need)
        }
        if (auxNext === 0) {
          break
        }
        auxOffset += auxNext
      }
      if (vnNext === 0) {
        break
      }
      verneedOffset += vnNext
    }
  }
  for (const need of result.glibcNeeds) {
    if (!need.name.startsWith('GLIBC_')) {
      continue
    }
    const match = /^GLIBC_(\d+(?:\.\d+)*)$/.exec(need.name)
    if (!match) {
      result.nonNumericGlibcNeeds.push(need)
      continue
    }
    if (need.weak) {
      if (result.weakHighestGlibc === null || compareVersions(match[1], result.weakHighestGlibc) > 0) {
        result.weakHighestGlibc = match[1]
      }
      continue
    }
    if (result.highestGlibc === null || compareVersions(match[1], result.highestGlibc) > 0) {
      result.highestGlibc = match[1]
    }
  }
  return result
}

function resolveTarget(target, arch) {
  if (arch) {
    const derived = ARCH_TARGETS.get(arch)
    if (!derived) {
      throw new Error(`Unsupported arch ${arch}; expected arm64 or x64`)
    }
    target = target ?? derived
  }
  const info = TARGETS.get(target)
  if (!info) {
    throw new Error(
      `Unsupported target ${JSON.stringify(target)}; expected one of ${[...TARGETS.keys()].join(', ')}`
    )
  }
  return { target, ...info }
}

function requiredBinaries(targetInfo, markerSha256) {
  const nodePath = markerSha256
    ? `runtimes/node-${markerSha256}/bin/node`
    : 'runtimes/node-<sha256>/bin/node'
  return [
    { id: 'node', path: nodePath, nodeMarker: !markerSha256 },
    {
      id: 'pty.node',
      path: 'orcad/node_modules/node-pty/build/Release/pty.node'
    },
    {
      id: 'journal-file-lock',
      path: 'orcad/node_modules/node-pty/build/Release/journal-file-lock'
    },
    {
      id: 'watcher.node',
      path: 'orcad/node_modules/@parcel/watcher/watcher.node'
    },
    { id: 'orca-provider-exec', path: 'orcad/bin/orca-provider-exec' },
    { id: 'orca-terminal-host', path: 'orcad/bin/orca-terminal-host' },
    { id: 'orca-worktree-cow-clone', path: 'orcad/bin/orca-worktree-cow-clone' },
    { id: 'rg', path: `orcad/ripgrep/${targetInfo.ripgrepPlatform}/rg` }
  ]
}

function sourceFromTar(tarPath) {
  const { entries, sha256, sizeBytes } = readTarGz(tarPath)
  const files = new Map()
  for (const entry of entries) {
    if (entry.type === 'file') {
      assertSafeTarPath(entry.path)
      files.set(entry.path, entry.data)
    } else if (entry.type === 'symlink') {
      assertSafeTarPath(entry.path)
    }
  }
  return {
    kind: 'tar',
    source: tarPath,
    sha256,
    sizeBytes,
    files,
    readText(path) {
      const data = files.get(path)
      return data ? data.toString('utf8') : null
    }
  }
}

function sourceFromDirectory(dirPath) {
  const root = resolve(dirPath)
  const files = new Map()
  const walk = (dir) => {
    for (const dirent of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, dirent.name)
      if (dirent.isSymbolicLink()) {
        continue
      }
      if (dirent.isDirectory()) {
        walk(fullPath)
      } else if (dirent.isFile()) {
        const relativePath = fullPath.slice(root.length + 1).split(sep).join('/')
        files.set(relativePath, fullPath)
      }
    }
  }
  walk(root)
  return {
    kind: 'directory',
    source: root,
    files,
    readText(path) {
      if (!files.has(path)) {
        return null
      }
      return readFileSync(files.get(path), 'utf8')
    },
    readBuffer(path) {
      if (!files.has(path)) {
        return null
      }
      return readFileSync(files.get(path))
    }
  }
}

function isElfMagic(buffer) {
  return (
    buffer !== null &&
    buffer.length >= 4 &&
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46
  )
}

export function verifyPackage({ packagePath, dir, target, arch, maxGlibc = DEFAULT_MAX_GLIBC }) {
  const targetInfo = resolveTarget(target, arch)
  const source = dir ? sourceFromDirectory(dir) : sourceFromTar(packagePath)
  const markerRaw = source.readText('orcad/.runtime-node')
  const markerSha256 = markerRaw ? markerRaw.trim() : null
  const required = requiredBinaries(targetInfo, markerSha256)
  const missing = []
  const violations = []
  const inspections = []
  const requiredIdByPath = new Map()
  const resolvedRequired = []
  for (const item of required) {
    if (item.nodeMarker) {
      const candidates = [...source.files.keys()].filter((path) =>
        /^runtimes\/node-[0-9a-f]{64}\/bin\/node$/.test(path)
      )
      if (candidates.length === 0) {
        missing.push(item.id)
        violations.push({ path: item.path, reason: 'required runtime node binary is missing' })
        continue
      }
      if (candidates.length > 1) {
        violations.push({
          path: 'runtimes/',
          reason: `multiple runtime node binaries found: ${candidates.join(', ')}`
        })
      }
      resolvedRequired.push({ id: item.id, path: candidates[0] })
      requiredIdByPath.set(candidates[0], item.id)
    } else {
      resolvedRequired.push(item)
      requiredIdByPath.set(item.path, item.id)
      if (!source.files.has(item.path)) {
        missing.push(item.id)
        violations.push({ path: item.path, reason: 'required native binary is missing' })
      }
    }
  }
  const allPaths = new Set([...source.files.keys(), ...resolvedRequired.map((item) => item.path)])
  for (const path of [...allPaths].sort()) {
    const data =
      source.kind === 'tar' ? (source.files.get(path) ?? null) : (source.readBuffer(path) ?? null)
    if (!source.files.has(path)) {
      continue
    }
    if (!isElfMagic(data)) {
      if (requiredIdByPath.has(path)) {
        violations.push({ path, reason: 'required binary is not an ELF file' })
        inspections.push({
          id: requiredIdByPath.get(path),
          path,
          error: 'not an ELF file',
          violations: ['not an ELF file']
        })
      }
      continue
    }
    const id = requiredIdByPath.get(path) ?? null
    try {
      const info = inspectElfBuffer(data)
      const entryViolations = []
      if (info.arch !== targetInfo.elfArch) {
        entryViolations.push(`architecture ${info.arch}, expected ${targetInfo.elfArch}`)
      }
      if (info.nonNumericGlibcNeeds.length > 0) {
        entryViolations.push(
          `non-numeric GLIBC needs: ${info.nonNumericGlibcNeeds.map((need) => need.name).join(', ')}`
        )
      }
      const needs = info.glibcNeeds.filter((need) => need.name.startsWith('GLIBC_'))
      for (const need of needs) {
        const match = /^GLIBC_(\d+(?:\.\d+)*)$/.exec(need.name)
        if (!match || need.weak) {
          continue
        }
        if (compareVersions(match[1], maxGlibc) > 0) {
          entryViolations.push(
            `requires ${need.name} from ${need.library} (> ${maxGlibc})`
          )
        }
      }
      inspections.push({
        id,
        path,
        arch: info.arch,
        machine: info.machine,
        elfType: info.type,
        interp: info.interp,
        isStatic: info.isStatic,
        needed: info.needed,
        highestGlibc: info.highestGlibc,
        weakHighestGlibc: info.weakHighestGlibc,
        glibcNeeds: info.glibcNeeds.filter((need) => need.name.startsWith('GLIBC_')),
        violations: entryViolations
      })
      for (const reason of entryViolations) {
        violations.push({ path, reason })
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      inspections.push({ id, path, error: reason, violations: [reason] })
      violations.push({ path, reason })
    }
  }
  inspections.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const highest = inspections.reduce((current, item) => {
    if (!item.highestGlibc) {
      return current
    }
    if (current === null || compareVersions(item.highestGlibc, current) > 0) {
      return item.highestGlibc
    }
    return current
  }, null)
  return {
    ok: violations.length === 0,
    target: targetInfo.target,
    arch: targetInfo.arch,
    expectedElfArch: targetInfo.elfArch,
    maxGlibc,
    source: source.source,
    kind: source.kind,
    sha256: source.sha256 ?? null,
    sizeBytes: source.sizeBytes ?? null,
    highestGlibc: highest,
    requiredIds: required.map((item) => item.id),
    missing,
    violations,
    binaries: inspections
  }
}

function parseCliArgs(argv) {
  const options = {
    jobs: [],
    maxGlibc: DEFAULT_MAX_GLIBC,
    json: false,
    target: null,
    packagePath: null,
    dir: null,
    arch: null
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    const next = () => {
      const value = argv[index + 1]
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${arg}`)
      }
      index += 1
      return value
    }
    if (arg === '--arm64') {
      options.jobs.push({ target: 'linux-arm64-glibc', packagePath: next() })
    } else if (arg === '--x64') {
      options.jobs.push({ target: 'linux-x64-glibc', packagePath: next() })
    } else if (arg === '--package') {
      options.packagePath = next()
    } else if (arg === '--dir') {
      options.dir = next()
    } else if (arg === '--target') {
      options.target = next()
    } else if (arg === '--arch') {
      options.arch = next()
    } else if (arg === '--max-glibc') {
      options.maxGlibc = next()
    } else if (arg === '--json') {
      options.json = true
    } else if (arg === '--help' || arg === '-h') {
      options.help = true
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }
  return options
}

function usage() {
  return [
    'Usage:',
    '  verify-elf-glibc.mjs --arm64 <tar.gz> --x64 <tar.gz> [--json]',
    '  verify-elf-glibc.mjs --package <tar.gz> --target linux-arm64-glibc [--max-glibc 2.28]',
    '  verify-elf-glibc.mjs --dir <extracted-dir> --target linux-arm64-glibc',
    '  verify-elf-glibc.mjs [--json]   # defaults to .local/artifacts/orcam-orcad-linux-*.tar.gz'
  ].join('\n')
}

function printHuman(result) {
  console.log(
    `[orcam-packaging] ELF/glibc verification: ${result.target} (${result.expectedElfArch}, GLIBC <= ${result.maxGlibc})`
  )
  console.log(`  source: ${result.source}`)
  for (const item of result.binaries) {
    if (item.error) {
      console.log(`  FAIL ${item.path}: ${item.error}`)
      continue
    }
    const label = item.id ? item.id.padEnd(26) : '(extra)'.padEnd(26)
    const arch = (item.arch ?? '?').padEnd(8)
    const glibc = item.isStatic
      ? 'static'
      : item.highestGlibc
        ? `GLIBC_${item.highestGlibc}`
        : 'no-glibc'
    const status = item.violations.length === 0 ? 'OK  ' : 'FAIL'
    console.log(`  ${status} ${label} ${arch} ${glibc.padEnd(12)} ${item.path}`)
  }
  if (result.missing.length > 0) {
    console.log(`  missing: ${result.missing.join(', ')}`)
  }
  if (result.ok) {
    console.log(
      `OK — ${result.binaries.length} ELF binaries checked; highest GLIBC ${result.highestGlibc ?? 'none'} <= ${result.maxGlibc}`
    )
  } else {
    console.log(`FAIL — ${result.violations.length} violation(s):`)
    for (const violation of result.violations) {
      console.log(`  - ${violation.path}: ${violation.reason}`)
    }
  }
}

function isDirectInvocation() {
  if (!process.argv[1]) {
    return false
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href
}

function main() {
  const options = parseCliArgs(process.argv.slice(2))
  if (options.help) {
    console.log(usage())
    return
  }
  if (options.packagePath || options.dir) {
    const target = options.target ?? (options.arch ? ARCH_TARGETS.get(options.arch) : null)
    if (!target) {
      throw new Error('--package/--dir needs --target linux-<arch>-glibc or --arch arm64|x64')
    }
    options.jobs.push({
      target,
      packagePath: options.packagePath,
      dir: options.dir
    })
  }
  if (options.jobs.length === 0) {
    const root = resolve(import.meta.dirname, '../..')
    options.jobs.push(
      {
        target: 'linux-arm64-glibc',
        packagePath: join(root, '.local', 'artifacts', 'orcam-orcad-linux-arm64-glibc.tar.gz')
      },
      {
        target: 'linux-x64-glibc',
        packagePath: join(root, '.local', 'artifacts', 'orcam-orcad-linux-x64-glibc.tar.gz')
      }
    )
  }
  const results = []
  for (const job of options.jobs) {
    results.push(
      verifyPackage({
        packagePath: job.packagePath,
        dir: job.dir,
        target: job.target,
        maxGlibc: options.maxGlibc
      })
    )
  }
  if (options.json) {
    console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2))
  } else {
    results.forEach((result, index) => {
      if (index > 0) {
        console.log('')
      }
      printHuman(result)
    })
  }
  if (results.some((result) => !result.ok)) {
    process.exitCode = 1
  }
}

if (isDirectInvocation()) {
  try {
    main()
  } catch (error) {
    console.error(`[orcam-packaging] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
