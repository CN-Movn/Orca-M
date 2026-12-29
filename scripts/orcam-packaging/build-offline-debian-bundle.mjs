#!/usr/bin/env node
// Builds the per-ABI offline Debian Bookworm bundle (base rootfs + flat apt repo + bsdutils)
// embedded into Orca-M offline APKs under assets/orcam-offline/.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { createTarGz, readTarGz } from './lib/tar-gz.mjs'

export const DEBIAN_BOOKWORM_ROOTFS = Object.freeze({
  'arm64-v8a': Object.freeze({
    arch: 'arm64',
    sha256: '53bb9e501f1803aca595be8d902a62cea6bf4d996ce6f7dfe16c1c97be343e6c',
    sizeBytes: 28_117_255
  }),
  x86_64: Object.freeze({
    arch: 'amd64',
    sha256: '597c6c618d36213af657a6a8444a5d87801f9a219682b206ad21ccb8f3e57bbd',
    sizeBytes: 28_232_643
  })
})

export const DEBIAN_BSDUTILS = Object.freeze({
  'arm64-v8a': Object.freeze({
    sha256: 'd3aef8318c0d72d06141968a764a544a4f41a7cc10e4a87fd2ef932d6557b5ef',
    sizeBytes: 94_216
  }),
  x86_64: Object.freeze({
    sha256: '6cae172b006a4603e710e046c3acba8d98d36748894cbe3eeda31d415fec331e',
    sizeBytes: 94_412
  })
})

// OpenCode's musl binaries link libstdc++/libgcc; Debian only ships the glibc builds.
export const ALPINE_MUSL_RUNTIME = Object.freeze({
  'arm64-v8a': Object.freeze({
    libstdcxx: Object.freeze({
      filename: 'musl-libstdcxx-arm64-v8a.so',
      sha256: '1ea5e2a290a59dcb1952dfce49288614c88b436d58119948c17eacc9c02140b8',
      sizeBytes: 2_361_696,
      apkUrl:
        'https://dl-cdn.alpinelinux.org/alpine/v3.17/main/aarch64/libstdc++-12.2.1_git20220924-r4.apk',
      apkSha256: '57b51627a9694bcf3c2a664b57e5d3626b3b0d74e0a030ba24a93b2160836c70',
      apkSizeBytes: 767_340,
      apkEntry: 'usr/lib/libstdc++.so.6.0.30'
    }),
    libgcc: Object.freeze({
      filename: 'musl-libgcc-arm64-v8a.so',
      sha256: '6b424cf79aa3c814757096a7f7e2cb3c5d54dd5cb60f77523b9cb98ff82f15c1',
      sizeBytes: 132_808,
      apkUrl:
        'https://dl-cdn.alpinelinux.org/alpine/v3.17/main/aarch64/libgcc-12.2.1_git20220924-r4.apk',
      apkSha256: '4247daeec6d4f005c2c5e420c49b12f3deadb5640f0eb58e8e1a3c8cd0a32206',
      apkSizeBytes: 43_319,
      apkEntry: 'usr/lib/libgcc_s.so.1'
    })
  }),
  x86_64: Object.freeze({
    libstdcxx: Object.freeze({
      filename: 'musl-libstdcxx-x86_64.so',
      sha256: '3d302ea75eee195ed28e974e8f79a75db6abd5f4b86e807afdf157c0d273babb',
      sizeBytes: 2_398_664,
      apkUrl:
        'https://dl-cdn.alpinelinux.org/alpine/v3.17/main/x86_64/libstdc++-12.2.1_git20220924-r4.apk',
      apkSha256: '495a88687dbc7a63e44c6555f1b6aca6ba80f772d359623f4da5edc362afae08',
      apkSizeBytes: 800_687,
      apkEntry: 'usr/lib/libstdc++.so.6.0.30'
    }),
    libgcc: Object.freeze({
      filename: 'musl-libgcc-x86_64.so',
      sha256: '129f75c688ae122d337692697ff1d9f29bc5c601ddb8e9e5da8b25574b075711',
      sizeBytes: 120_672,
      apkUrl:
        'https://dl-cdn.alpinelinux.org/alpine/v3.17/main/x86_64/libgcc-12.2.1_git20220924-r4.apk',
      apkSha256: '2c0282ec5c2d78fe94b1e0ab676d6fe675e6656796b8a92e29ce4b17234add6a',
      apkSizeBytes: 54_809,
      apkEntry: 'usr/lib/libgcc_s.so.1'
    })
  })
})

export const REQUIRED_RUNTIME_PACKAGES = Object.freeze([
  'bash',
  'git',
  'curl',
  'wget',
  'jq',
  'openssh-client',
  'ripgrep',
  'ca-certificates',
  'adb',
  'python3',
  'python3-pil',
  'bsdutils',
  'musl',
  'libstdc++6'
])

const INDEX_BASE = 'https://deb.debian.org/debian/dists/bookworm/main/binary'
const DEBIAN_MIRROR = 'https://deb.debian.org/debian'
const DOCKER_TOKEN_URL =
  'https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/debian:pull'
const DOCKER_BLOB_BASE = 'https://registry-1.docker.io/v2/library/debian/blobs/'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function fetchOk(url, options = {}) {
  let lastError
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, options)
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`)
      }
      return response
    } catch (error) {
      lastError = error
      if (attempt < 2) {
        await new Promise((resolveDelay) => setTimeout(resolveDelay, 1000 * (attempt + 1)))
      }
    }
  }
  throw lastError
}

async function downloadVerified(url, destination, expectedSha256, expectedSizeBytes, headers = {}) {
  if (existsSync(destination)) {
    const existing = readFileSync(destination)
    if (existing.length === expectedSizeBytes && sha256(existing) === expectedSha256) {
      return existing
    }
  }
  mkdirSync(dirname(destination), { recursive: true })
  const partial = `${destination}.partial`
  const response = await fetchOk(url, { headers })
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length !== expectedSizeBytes || sha256(bytes) !== expectedSha256) {
    throw new Error(`Checksum or size mismatch downloading ${url}`)
  }
  writeFileSync(partial, bytes)
  renameSync(partial, destination)
  return bytes
}

function parsePackagesIndex(text) {
  const packages = new Map()
  for (const block of text.split(/\n\n+/)) {
    if (!block.trim()) {
      continue
    }
    const fields = {}
    const rawLines = []
    let currentKey = null
    for (const line of block.split(/\r?\n/)) {
      if (!line) {
        continue
      }
      rawLines.push(line)
      if (line.startsWith(' ')) {
        if (currentKey) {
          fields[currentKey] += `\n${line.slice(1)}`
        }
        continue
      }
      const colon = line.indexOf(':')
      if (colon === -1) {
        continue
      }
      currentKey = line.slice(0, colon)
      fields[currentKey] = line.slice(colon + 1).trim()
    }
    if (!fields.Package) {
      continue
    }
    packages.set(fields.Package, {
      fields,
      rawLines,
      package: fields.Package,
      version: fields.Version,
      depends: fields.Depends || '',
      preDepends: fields['Pre-Depends'] || fields.PreDepends || '',
      provides: fields.Provides || '',
      filename: fields.Filename,
      size: Number(fields.Size),
      sha256: fields.SHA256
    })
  }
  return packages
}

function dependencyAlternatives(field) {
  const groups = []
  for (const rawGroup of field.split(',')) {
    const group = rawGroup.trim()
    if (!group) {
      continue
    }
    const names = group
      .split('|')
      .map((part) => /^([a-zA-Z0-9+._-]+)/.exec(part.trim())?.[1])
      .filter(Boolean)
    if (names.length > 0) {
      groups.push(names)
    }
  }
  return groups
}

export function resolvePackages(packages, requiredPackages = REQUIRED_RUNTIME_PACKAGES) {
  const providers = new Map()
  for (const entry of packages.values()) {
    for (const provided of entry.provides.split(',')) {
      const name = provided.trim().split(/\s/)[0]
      if (name && !providers.has(name)) {
        providers.set(name, entry.package)
      }
    }
  }
  const selected = new Map()
  const visit = (name, chain) => {
    if (selected.has(name)) {
      return
    }
    const entry = packages.get(name)
    if (!entry) {
      throw new Error(`Missing Debian package ${name} (dependency chain: ${chain.join(' > ')})`)
    }
    selected.set(name, entry)
    for (const alternatives of [
      ...dependencyAlternatives(entry.preDepends),
      ...dependencyAlternatives(entry.depends)
    ]) {
      const target =
        alternatives.find((candidate) => packages.has(candidate)) ||
        alternatives.map((candidate) => providers.get(candidate)).find(Boolean)
      if (!target) {
        throw new Error(`No provider for ${alternatives.join('|')} required by ${name}`)
      }
      if (!selected.has(target)) {
        visit(target, [...chain, name])
      }
    }
  }
  for (const name of requiredPackages) {
    visit(name, [])
  }
  return [...selected.values()]
}

function debianBlockWithFlatFilename(entry) {
  const basename = entry.filename.split('/').pop()
  return entry.rawLines
    .map((line) => (line.startsWith('Filename:') ? `Filename: ./${basename}` : line))
    .join('\n')
}

async function fetchBaseRootfs(abi, cacheDir) {
  const info = DEBIAN_BOOKWORM_ROOTFS[abi]
  const destination = join(cacheDir, `debian-bookworm-slim-${abi}.tgz`)
  if (existsSync(destination)) {
    const existing = readFileSync(destination)
    if (existing.length === info.sizeBytes && sha256(existing) === info.sha256) {
      return destination
    }
  }
  const tokenResponse = await fetchOk(DOCKER_TOKEN_URL)
  const { token } = await tokenResponse.json()
  if (!token) {
    throw new Error('Docker registry token response did not include a token')
  }
  await downloadVerified(
    `${DOCKER_BLOB_BASE}sha256:${info.sha256}`,
    destination,
    info.sha256,
    info.sizeBytes,
    { Authorization: `Bearer ${token}` }
  )
  return destination
}

async function fetchPackagesIndex(arch, cacheDir) {
  const cachePath = join(cacheDir, `Packages-bookworm-${arch}.gz`)
  if (!existsSync(cachePath)) {
    const response = await fetchOk(`${INDEX_BASE}-${arch}/Packages.gz`)
    mkdirSync(cacheDir, { recursive: true })
    writeFileSync(cachePath, Buffer.from(await response.arrayBuffer()))
  }
  return parsePackagesIndex(gunzipSync(readFileSync(cachePath)).toString('utf8'))
}

export async function buildOfflineDebianBundle({
  abi,
  outDir = resolve(import.meta.dirname, '../..', '.local', 'artifacts', 'offline-debian', abi),
  cacheDir = resolve(import.meta.dirname, '../..', '.local', 'cache', 'offline-debian', abi),
  log = console.log
}) {
  const rootfsInfo = DEBIAN_BOOKWORM_ROOTFS[abi]
  const bsdutilsInfo = DEBIAN_BSDUTILS[abi]
  if (!rootfsInfo || !bsdutilsInfo) {
    throw new Error(`Unsupported ABI ${abi}; expected arm64-v8a or x86_64`)
  }
  mkdirSync(outDir, { recursive: true })
  mkdirSync(cacheDir, { recursive: true })

  log(
    `[orcam-offline] fetching official Debian Bookworm ${rootfsInfo.arch} rootfs blob (${rootfsInfo.sizeBytes} B)`
  )
  const baseCache = await fetchBaseRootfs(abi, cacheDir)
  const baseFilename = `debian-bookworm-slim-${abi}.tgz`
  writeFileSync(join(outDir, baseFilename), readFileSync(baseCache))

  log(`[orcam-offline] resolving Debian Bookworm ${rootfsInfo.arch} packages for offline apt repo`)
  const packages = await fetchPackagesIndex(rootfsInfo.arch, cacheDir)
  const selected = resolvePackages(packages)
  const bsdutilsEntry = selected.find((entry) => entry.package === 'bsdutils')
  if (
    !bsdutilsEntry ||
    bsdutilsEntry.sha256.toLowerCase() !== bsdutilsInfo.sha256 ||
    bsdutilsEntry.size !== bsdutilsInfo.sizeBytes
  ) {
    throw new Error(`Resolved bsdutils for ${abi} does not match the pinned digest`)
  }

  const repoEntries = []
  let totalDebBytes = 0
  for (let index = 0; index < selected.length; index += 1) {
    const entry = selected[index]
    const basename = entry.filename.split('/').pop()
    if (!basename.endsWith(`_${rootfsInfo.arch}.deb`) && !basename.endsWith('_all.deb')) {
      throw new Error(`Package ${basename} does not match target architecture ${rootfsInfo.arch}`)
    }
    const debCache = join(cacheDir, 'debs', basename)
    const bytes = await downloadVerified(
      `${DEBIAN_MIRROR}/${entry.filename}`,
      debCache,
      entry.sha256.toLowerCase(),
      entry.size
    )
    repoEntries.push({ path: basename, type: 'file', mode: 0o644, data: bytes })
    totalDebBytes += bytes.length
    if ((index + 1) % 25 === 0 || index + 1 === selected.length) {
      log(`[orcam-offline] ${rootfsInfo.arch} packages: ${index + 1}/${selected.length}`)
    }
  }

  const packagesText = `${selected.map(debianBlockWithFlatFilename).join('\n\n')}\n`
  const packagesGz = gzipSync(Buffer.from(packagesText, 'utf8'), { level: 9 })
  repoEntries.push(
    { path: 'Packages', type: 'file', mode: 0o644, data: Buffer.from(packagesText, 'utf8') },
    { path: 'Packages.gz', type: 'file', mode: 0o644, data: packagesGz }
  )
  const repoFilename = `debian-offline-repo-${abi}.tgz`
  const repoBytes = createTarGz(repoEntries, { level: 9 })
  writeFileSync(join(outDir, repoFilename), repoBytes)

  const bsdutilsFilename = `bsdutils-${abi}.deb`
  const bsdutilsSource = join(cacheDir, 'debs', bsdutilsEntry.filename.split('/').pop())
  writeFileSync(join(outDir, bsdutilsFilename), readFileSync(bsdutilsSource))

  const muslInfo = ALPINE_MUSL_RUNTIME[abi]
  if (!muslInfo) {
    throw new Error(`Unsupported ABI ${abi} for Alpine musl runtime libraries`)
  }
  const musl = {}
  for (const [key, info] of Object.entries(muslInfo)) {
    const apkCache = join(cacheDir, 'alpine', info.apkUrl.split('/').pop())
    await downloadVerified(info.apkUrl, apkCache, info.apkSha256, info.apkSizeBytes)
    const archive = readTarGz(apkCache)
    const entry = archive.entries.find(
      (candidate) => candidate.path === info.apkEntry && candidate.type === 'file'
    )
    if (!entry || !entry.data) {
      throw new Error(`Alpine package ${info.apkUrl} did not contain ${info.apkEntry}`)
    }
    if (entry.data.length !== info.sizeBytes || sha256(entry.data) !== info.sha256) {
      throw new Error(`Extracted musl library ${info.filename} does not match the pinned digest`)
    }
    writeFileSync(join(outDir, info.filename), entry.data)
    musl[key] = info
  }

  const bundle = {
    schemaVersion: 1,
    abi,
    debianArch: rootfsInfo.arch,
    baseFilename,
    baseSha256: rootfsInfo.sha256,
    baseSizeBytes: rootfsInfo.sizeBytes,
    repoFilename,
    repoSha256: sha256(repoBytes),
    repoSizeBytes: repoBytes.length,
    bsdutilsFilename,
    bsdutilsSha256: bsdutilsInfo.sha256,
    bsdutilsSizeBytes: bsdutilsInfo.sizeBytes,
    muslLibstdcxxFilename: musl.libstdcxx.filename,
    muslLibstdcxxSha256: musl.libstdcxx.sha256,
    muslLibstdcxxSizeBytes: musl.libstdcxx.sizeBytes,
    muslLibgccFilename: musl.libgcc.filename,
    muslLibgccSha256: musl.libgcc.sha256,
    muslLibgccSizeBytes: musl.libgcc.sizeBytes,
    packages: selected.map((entry) => entry.package).sort(),
    totalDebBytes
  }
  writeFileSync(join(outDir, 'offline-bundle.json'), `${JSON.stringify(bundle, null, 2)}\n`)
  log(
    `[orcam-offline] ${abi}: rootfs ${(bundle.baseSizeBytes / 1048576).toFixed(2)} MiB, ` +
      `repo ${(bundle.repoSizeBytes / 1048576).toFixed(2)} MiB (${selected.length} packages, ` +
      `${(totalDebBytes / 1048576).toFixed(2)} MiB debs), bsdutils ${bundle.bsdutilsSizeBytes} B`
  )
  return bundle
}

function parseCliArgs(argv) {
  const options = { abi: null, outDir: null, cacheDir: null }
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
    if (arg === '--abi') {
      options.abi = next()
    } else if (arg === '--out-dir') {
      options.outDir = next()
    } else if (arg === '--cache-dir') {
      options.cacheDir = next()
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
    'Usage: build-offline-debian-bundle.mjs --abi arm64-v8a|x86_64 [options]',
    '  --out-dir <dir>     default .local/artifacts/offline-debian/<abi>',
    '  --cache-dir <dir>   default .local/cache/offline-debian/<abi>'
  ].join('\n')
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2))
  if (options.help) {
    console.log(usage())
    return
  }
  if (!options.abi) {
    throw new Error('--abi is required (arm64-v8a or x86_64)')
  }
  await buildOfflineDebianBundle({
    abi: options.abi,
    ...(options.outDir ? { outDir: resolve(options.outDir) } : {}),
    ...(options.cacheDir ? { cacheDir: resolve(options.cacheDir) } : {})
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`[orcam-offline] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
}
