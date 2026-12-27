// Zero-dependency deterministic tar.gz reader/writer used by Orca-M packaging and verification tools.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

const BLOCK_SIZE = 512

function readCString(buffer, offset, length) {
  const slice = buffer.subarray(offset, offset + length)
  const end = slice.indexOf(0)
  return slice.toString('utf8', 0, end === -1 ? slice.length : end)
}

function readTarNumber(buffer, offset, length) {
  const first = buffer[offset]
  if ((first & 0x80) !== 0) {
    let value = BigInt(first & 0x7f)
    for (let i = 1; i < length; i += 1) {
      value = value * 256n + BigInt(buffer[offset + i])
    }
    return Number(value)
  }
  const text = buffer
    .toString('latin1', offset, offset + length)
    .replace(/[\0 ]+$/g, '')
    .replace(/^ +/, '')
  if (text.length === 0) {
    return 0
  }
  if (!/^[0-7]+$/.test(text)) {
    throw new Error(`Invalid tar numeric field ${JSON.stringify(text)}`)
  }
  return Number.parseInt(text, 8)
}

function parsePaxRecords(data) {
  const records = {}
  let index = 0
  while (index < data.length) {
    const space = data.indexOf(0x20, index)
    if (space === -1) {
      break
    }
    const length = Number.parseInt(data.toString('latin1', index, space), 10)
    if (!Number.isFinite(length) || length <= 0 || index + length > data.length) {
      throw new Error('Malformed pax extended header record')
    }
    let record = data.toString('utf8', space + 1, index + length)
    if (record.endsWith('\n')) {
      record = record.slice(0, -1)
    }
    const equals = record.indexOf('=')
    if (equals > 0) {
      records[record.slice(0, equals)] = record.slice(equals + 1)
    }
    index += length
  }
  return records
}

export function normalizeTarPath(rawPath) {
  let path = rawPath.replace(/\\/g, '/')
  while (path.startsWith('./')) {
    path = path.slice(2)
  }
  while (path.endsWith('/')) {
    path = path.slice(0, -1)
  }
  return path
}

export function assertSafeTarPath(path) {
  if (!path || path.startsWith('/') || /^[A-Za-z]:/.test(path)) {
    throw new Error(`Unsafe tar path: ${JSON.stringify(path)}`)
  }
  if (path.split('/').some((segment) => segment === '..' || segment === '')) {
    throw new Error(`Unsafe tar path: ${JSON.stringify(path)}`)
  }
}

export function parseTarEntries(tarBuffer) {
  const entries = []
  let offset = 0
  let pendingPaxPath = null
  let pendingLongName = null
  while (offset + BLOCK_SIZE <= tarBuffer.length) {
    const header = tarBuffer.subarray(offset, offset + BLOCK_SIZE)
    let allZero = true
    for (let i = 0; i < BLOCK_SIZE; i += 1) {
      if (header[i] !== 0) {
        allZero = false
        break
      }
    }
    if (allZero) {
      break
    }
    const rawName = readCString(header, 0, 100)
    const prefix = readCString(header, 345, 155)
    const size = readTarNumber(header, 124, 12)
    const mode = readTarNumber(header, 100, 8)
    const typeFlagByte = header[156]
    const typeFlag = typeFlagByte === 0 ? '0' : String.fromCharCode(typeFlagByte)
    const dataStart = offset + BLOCK_SIZE
    const dataEnd = dataStart + size
    if (dataEnd > tarBuffer.length) {
      throw new Error(`Truncated tar entry ${rawName}`)
    }
    const data = tarBuffer.subarray(dataStart, dataEnd)
    offset = dataStart + Math.ceil(size / BLOCK_SIZE) * BLOCK_SIZE
    if (typeFlag === 'x' || typeFlag === 'g') {
      const pax = parsePaxRecords(data)
      if (typeFlag === 'x' && typeof pax.path === 'string') {
        pendingPaxPath = pax.path
      }
      continue
    }
    if (typeFlag === 'L') {
      pendingLongName = readCString(data, 0, data.length)
      continue
    }
    if (typeFlag === 'K') {
      continue
    }
    const rawPath =
      pendingPaxPath ?? pendingLongName ?? (prefix ? `${prefix}/${rawName}` : rawName)
    pendingPaxPath = null
    pendingLongName = null
    const path = normalizeTarPath(rawPath)
    if (!path) {
      continue
    }
    const trailingSlash = rawPath.endsWith('/') || rawName.endsWith('/')
    let type = 'other'
    if (typeFlag === '5' || (typeFlag === '0' && trailingSlash)) {
      type = 'directory'
    } else if (typeFlag === '0' || typeFlag === '\0') {
      type = 'file'
    } else if (typeFlag === '2') {
      type = 'symlink'
    }
    entries.push({
      path,
      type,
      mode: mode & 0o7777,
      size: type === 'file' ? size : 0,
      linkname: typeFlag === '2' ? readCString(header, 157, 100) : null,
      data: type === 'file' ? Buffer.from(data) : null
    })
  }
  return entries
}

export function readTarGz(filePath) {
  const compressed = readFileSync(filePath)
  const sha256 = createHash('sha256').update(compressed).digest('hex')
  const isGzip = compressed.length >= 2 && compressed[0] === 0x1f && compressed[1] === 0x8b
  const tarBuffer = isGzip ? gunzipSync(compressed, { chunkSize: 1024 * 1024 }) : compressed
  return {
    path: filePath,
    sha256,
    sizeBytes: compressed.length,
    entries: parseTarEntries(tarBuffer)
  }
}

function splitTarPath(path) {
  const bytes = Buffer.byteLength(path, 'utf8')
  if (bytes <= 100) {
    return { name: path, prefix: '' }
  }
  for (let index = path.length - 1; index > 0; index -= 1) {
    if (path[index] !== '/') {
      continue
    }
    const prefix = path.slice(0, index)
    const name = path.slice(index + 1)
    if (
      Buffer.byteLength(prefix, 'utf8') <= 155 &&
      Buffer.byteLength(name, 'utf8') <= 100 &&
      name.length > 0
    ) {
      return { name, prefix }
    }
  }
  throw new Error(`Tar path is too long for a ustar header: ${path}`)
}

function writeString(buffer, value, offset, length) {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > length) {
    throw new Error(`Tar header field overflow for ${JSON.stringify(value)}`)
  }
  bytes.copy(buffer, offset)
}

function writeOctal(buffer, value, offset, length) {
  const text = Math.floor(value).toString(8)
  if (text.length > length - 1) {
    throw new Error(`Tar numeric field overflow (${value})`)
  }
  buffer.write(text.padStart(length - 1, '0'), offset, length - 1, 'latin1')
  buffer[offset + length - 1] = 0
}

function buildTarHeader(entry, mtimeSeconds) {
  const header = Buffer.alloc(BLOCK_SIZE)
  const { name, prefix } = splitTarPath(entry.path)
  writeString(header, name, 0, 100)
  writeOctal(header, entry.mode, 100, 8)
  writeOctal(header, 0, 108, 8)
  writeOctal(header, 0, 116, 8)
  writeOctal(header, entry.size, 124, 12)
  writeOctal(header, mtimeSeconds, 136, 12)
  header.fill(0x20, 148, 156)
  header[156] = entry.type === 'directory' ? 0x35 : 0x30
  writeString(header, entry.linkname ?? '', 157, 100)
  writeString(header, 'ustar\0', 257, 6)
  writeString(header, '00', 263, 2)
  writeString(header, prefix, 345, 155)
  let checksum = 0
  for (let i = 0; i < BLOCK_SIZE; i += 1) {
    checksum += header[i]
  }
  const checksumText = checksum.toString(8).padStart(6, '0')
  writeString(header, `${checksumText}\0 `, 148, 8)
  return header
}

export function createTarGz(entries, options = {}) {
  const tarBuffer = createTarBuffer(entries, options)
  const gzipped = gzipSync(tarBuffer, { level: options.level ?? 9 })
  const gzipMtime = Math.max(0, Math.floor(options.gzipMtimeSeconds ?? 0))
  gzipped.writeUInt32LE(gzipMtime >>> 0, 4)
  gzipped[9] = 0xff
  return gzipped
}

export function createTarBuffer(entries, options = {}) {
  const mtimeSeconds = Math.max(0, Math.floor(options.mtimeSeconds ?? 0))
  const byPath = new Map()
  for (const entry of entries) {
    const path = normalizeTarPath(entry.path)
    assertSafeTarPath(path)
    if (entry.type === 'directory') {
      byPath.set(path, { path, type: 'directory', mode: entry.mode ?? 0o755, size: 0, data: null })
      continue
    }
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data ?? '')
    const mode = entry.mode ?? 0o644
    byPath.set(path, { path, type: 'file', mode: mode & 0o777, size: data.length, data })
    const segments = path.split('/')
    for (let i = 1; i < segments.length; i += 1) {
      const parent = segments.slice(0, i).join('/')
      if (!byPath.has(parent)) {
        byPath.set(parent, {
          path: parent,
          type: 'directory',
          mode: 0o755,
          size: 0,
          data: null
        })
      }
    }
  }
  const sorted = [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  let totalSize = 1024
  for (const entry of sorted) {
    totalSize += BLOCK_SIZE + (entry.type === 'file' ? Math.ceil(entry.size / BLOCK_SIZE) * BLOCK_SIZE : 0)
  }
  const output = Buffer.alloc(totalSize)
  let offset = 0
  for (const entry of sorted) {
    const header = buildTarHeader(entry, mtimeSeconds)
    header.copy(output, offset)
    offset += BLOCK_SIZE
    if (entry.type === 'file') {
      entry.data.copy(output, offset)
      offset += Math.ceil(entry.size / BLOCK_SIZE) * BLOCK_SIZE
    }
  }
  return output
}

export function tarEntriesFromDirectory(rootDir, { prefix = '' } = {}) {
  const entries = []
  const walk = (dir) => {
    const names = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0
    )
    for (const dirent of names) {
      const fullPath = join(dir, dirent.name)
      const relativePath = relative(rootDir, fullPath).split(sep).join('/')
      const path = prefix ? `${prefix}/${relativePath}` : relativePath
      if (dirent.isDirectory()) {
        entries.push({ path, type: 'directory', mode: statSync(fullPath).mode & 0o777 })
        walk(fullPath)
      } else if (dirent.isFile()) {
        const stat = statSync(fullPath)
        entries.push({
          path,
          type: 'file',
          mode: stat.mode & 0o777,
          data: readFileSync(fullPath)
        })
      }
    }
  }
  walk(rootDir)
  return entries
}
