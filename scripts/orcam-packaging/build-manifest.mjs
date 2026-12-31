#!/usr/bin/env node
// Builds orcad-artifact-manifest.json from built Orca-M orcad packages after validating metadata.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  NODE_RUNTIME_ASSETS,
  NODE_RUNTIME_PIN
} from '../../src/shared/node-runtime/node-runtime-pin.ts'
import { assertSafeTarPath, readTarGz } from './lib/tar-gz.mjs'
import { isOrcadExecutableArtifact } from '../../src/shared/remote-runtime/orcad-distribution/orcad-artifacts.ts'

const NODE_RUNTIME_PATH = /(?:^|\/)runtimes\/node-[^/]+\/bin\/node$/

/** Windows chmod/stat drops POSIX execute bits, so tar modes are set from the slot's file roles. */
export function normalizeOrcadArchiveModes(entries) {
  return entries.map((entry) => ({
    ...entry,
    mode:
      entry.type === 'directory' ||
      (entry.mode & 0o111) !== 0 ||
      isOrcadExecutableArtifact(entry.path) ||
      NODE_RUNTIME_PATH.test(entry.path)
        ? 0o755
        : 0o644
  }))
}

export function orcadArchiveEntryNeedsExecutable(entry) {
  return (
    entry.type === 'file' &&
    (isOrcadExecutableArtifact(entry.path) || NODE_RUNTIME_PATH.test(entry.path))
  )
}

export const MANIFEST_SCHEMA_VERSION = 1
export const MIN_GLIBC = '2.28'

export const MANIFEST_TARGETS = Object.freeze({
  'linux-arm64-glibc': Object.freeze({
    arch: 'arm64',
    filename: 'orcam-orcad-linux-arm64-glibc.tar.gz'
  }),
  'linux-x64-glibc': Object.freeze({
    arch: 'x64',
    filename: 'orcam-orcad-linux-x64-glibc.tar.gz'
  })
})

const MANIFEST_TARGET_ORDER = ['linux-arm64-glibc', 'linux-x64-glibc']

function parseVersionFile(text) {
  const fields = {}
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) {
      continue
    }
    const space = line.indexOf(' ')
    if (space === -1) {
      continue
    }
    fields[line.slice(0, space)] = line.slice(space + 1).trim()
  }
  return fields
}

export function resolveGitHead(root = resolve(import.meta.dirname, '../..')) {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8'
  })
  const commit = (result.stdout ?? '').trim()
  if (result.status !== 0 || !/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error(
      `Could not resolve the checkout commit with git rev-parse HEAD (${(result.stderr ?? '').trim() || 'no output'})`
    )
  }
  return commit
}

export function inspectPackage(
  packagePath,
  { target, expectedOrcaCommit = null, expectedNodeVersion = NODE_RUNTIME_PIN.version } = {}
) {
  const targetInfo = MANIFEST_TARGETS[target]
  if (!targetInfo) {
    throw new Error(
      `Unsupported manifest target ${JSON.stringify(target)}; expected one of ${MANIFEST_TARGET_ORDER.join(', ')}`
    )
  }
  const archive = readTarGz(packagePath)
  const files = new Map()
  let unpackedBytes = 0
  for (const entry of archive.entries) {
    assertSafeTarPath(entry.path)
    if (entry.type === 'symlink') {
      throw new Error(
        `${packagePath} contains symlink ${entry.path}; Orca-M orcad packages must be plain files`
      )
    }
    if (entry.type === 'file') {
      if (orcadArchiveEntryNeedsExecutable(entry) && (entry.mode & 0o111) === 0) {
        throw new Error(
          `${packagePath} entry ${entry.path} is missing executable mode (${entry.mode.toString(8)})`
        )
      }
      files.set(entry.path, entry)
      unpackedBytes += entry.size
    }
  }
  const cliPackageEntry = files.get('orcad/out/package.json')
  if (!cliPackageEntry) {
    throw new Error(`${packagePath} is missing orcad/out/package.json`)
  }
  let cliPackage
  try {
    cliPackage = JSON.parse(cliPackageEntry.data.toString('utf8'))
  } catch (error) {
    throw new Error(
      `${packagePath} orcad/out/package.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`
    )
  }
  const orcaCommit = cliPackage?.commit
  if (typeof orcaCommit !== 'string' || !/^[0-9a-f]{40}$/.test(orcaCommit)) {
    throw new Error(
      `${packagePath} orcad/out/package.json has invalid commit ${JSON.stringify(orcaCommit)}`
    )
  }
  if (expectedOrcaCommit !== null && orcaCommit !== expectedOrcaCommit) {
    throw new Error(
      `${packagePath} was built from orca commit ${orcaCommit}, expected ${expectedOrcaCommit}`
    )
  }
  const versionEntry = files.get('VERSION')
  if (!versionEntry) {
    throw new Error(`${packagePath} is missing top-level VERSION`)
  }
  const versionFields = parseVersionFile(versionEntry.data.toString('utf8'))
  const nodeVersion = versionFields.node
  if (!nodeVersion) {
    throw new Error(`${packagePath} VERSION has no "node <version>" line`)
  }
  if (expectedNodeVersion !== null && nodeVersion !== expectedNodeVersion) {
    throw new Error(`${packagePath} ships Node ${nodeVersion}, expected ${expectedNodeVersion}`)
  }
  if (versionFields.target !== target) {
    throw new Error(
      `${packagePath} VERSION names target ${JSON.stringify(versionFields.target)}, expected ${target}`
    )
  }
  const serverTargetEntry = files.get('orcad/.server-target')
  if (!serverTargetEntry) {
    throw new Error(`${packagePath} is missing orcad/.server-target`)
  }
  const serverTarget = serverTargetEntry.data.toString('utf8').trim()
  if (serverTarget !== target) {
    throw new Error(
      `${packagePath} orcad/.server-target is ${JSON.stringify(serverTarget)}, expected ${target}`
    )
  }
  const runtimeMarkerEntry = files.get('orcad/.runtime-node')
  if (!runtimeMarkerEntry) {
    throw new Error(`${packagePath} is missing orcad/.runtime-node`)
  }
  const runtimeMarker = runtimeMarkerEntry.data.toString('utf8').trim()
  const expectedMarker = NODE_RUNTIME_ASSETS[target]?.executableSha256
  if (!expectedMarker) {
    throw new Error(`No pinned Node runtime asset for ${target}`)
  }
  if (runtimeMarker !== expectedMarker) {
    throw new Error(
      `${packagePath} orcad/.runtime-node is ${runtimeMarker}, expected pinned ${expectedMarker}`
    )
  }
  const runtimeNodePath = `runtimes/node-${runtimeMarker}/bin/node`
  const runtimeNode = files.get(runtimeNodePath)
  if (!runtimeNode || runtimeNode.size === 0) {
    throw new Error(`${packagePath} is missing ${runtimeNodePath}`)
  }
  return {
    target,
    filename: targetInfo.filename,
    sourcePath: resolve(packagePath),
    sha256: archive.sha256,
    sizeBytes: archive.sizeBytes,
    unpackedBytes,
    minGlibc: MIN_GLIBC,
    orcaCommit,
    nodeVersion,
    orcaVersion: versionFields.orca ?? null,
    orcadVersion: versionFields.orcad ?? null,
    cliPackageVersion: cliPackage.version ?? null,
    runtimeMarker,
    fileCount: files.size
  }
}

function normalizeReleaseBaseUrl(releaseBaseUrl) {
  if (!releaseBaseUrl) {
    return ''
  }
  const trimmed = String(releaseBaseUrl).trim().replace(/\/+$/g, '')
  if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    throw new Error(
      `--release-base-url must be an http:// or https:// URL, got ${JSON.stringify(releaseBaseUrl)}`
    )
  }
  return trimmed
}

export function buildManifest({
  packages,
  releaseBaseUrl = '',
  expectedOrcaCommit = null,
  expectedNodeVersion = NODE_RUNTIME_PIN.version
}) {
  if (!packages || typeof packages !== 'object') {
    throw new Error('buildManifest needs packages keyed by manifest target')
  }
  for (const target of MANIFEST_TARGET_ORDER) {
    if (!packages[target]) {
      throw new Error(`Missing package path for ${target}`)
    }
  }
  const baseUrl = normalizeReleaseBaseUrl(releaseBaseUrl)
  const expectedCommit = expectedOrcaCommit ?? resolveGitHead()
  const inspected = MANIFEST_TARGET_ORDER.map((target) =>
    inspectPackage(packages[target], {
      target,
      expectedOrcaCommit: expectedCommit,
      expectedNodeVersion
    })
  )
  const orcaCommit = inspected[0].orcaCommit
  const nodeVersion = inspected[0].nodeVersion
  for (const item of inspected) {
    if (item.orcaCommit !== orcaCommit) {
      throw new Error(
        `Mixed orca commits across packages: ${item.target} has ${item.orcaCommit}, expected ${orcaCommit}`
      )
    }
    if (item.nodeVersion !== nodeVersion) {
      throw new Error(
        `Mixed Node versions across packages: ${item.target} has ${item.nodeVersion}, expected ${nodeVersion}`
      )
    }
  }
  const targets = {}
  for (const item of inspected) {
    targets[item.target] = {
      filename: item.filename,
      sha256: item.sha256,
      sizeBytes: item.sizeBytes,
      unpackedBytes: item.unpackedBytes,
      minGlibc: item.minGlibc,
      downloadUrl: baseUrl ? `${baseUrl}/${item.filename}` : ''
    }
  }
  return {
    manifest: {
      schemaVersion: MANIFEST_SCHEMA_VERSION,
      orcaCommit,
      nodeVersion,
      targets
    },
    packages: inspected
  }
}

export function writeManifest(outPath, manifest) {
  const resolved = resolve(outPath)
  mkdirSync(dirname(resolved), { recursive: true })
  writeFileSync(resolved, `${JSON.stringify(manifest, null, 2)}\n`)
  return resolved
}

function parseCliArgs(argv) {
  const root = resolve(import.meta.dirname, '../..')
  const defaults = join(root, '.local', 'artifacts')
  const options = {
    arm64: join(defaults, MANIFEST_TARGETS['linux-arm64-glibc'].filename),
    x64: join(defaults, MANIFEST_TARGETS['linux-x64-glibc'].filename),
    out: null,
    outDir: defaults,
    releaseBaseUrl: '',
    orcaCommit: null,
    nodeVersion: NODE_RUNTIME_PIN.version,
    json: false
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
      options.arm64 = next()
    } else if (arg === '--x64') {
      options.x64 = next()
    } else if (arg === '--out') {
      options.out = next()
    } else if (arg === '--out-dir') {
      options.outDir = next()
    } else if (arg === '--release-base-url') {
      options.releaseBaseUrl = next()
    } else if (arg === '--orca-commit') {
      options.orcaCommit = next()
    } else if (arg === '--node-version') {
      options.nodeVersion = next()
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
    'Usage: build-manifest.mjs [--arm64 <tar.gz>] [--x64 <tar.gz>] [options]',
    '  --out <file>                  output manifest path (default <out-dir>/orcad-artifact-manifest.json)',
    '  --out-dir <dir>               default output dir (.local/artifacts)',
    '  --release-base-url <url>      adds <url>/<filename> as each target downloadUrl',
    '  --orca-commit <sha>           expected orcaCommit (default: git rev-parse HEAD)',
    '  --node-version <version>      expected Node version (default: pinned 24.22.3)',
    '  --json                        print the generated manifest'
  ].join('\n')
}

function main() {
  const options = parseCliArgs(process.argv.slice(2))
  if (options.help) {
    console.log(usage())
    return
  }
  const { manifest, packages } = buildManifest({
    packages: {
      'linux-arm64-glibc': options.arm64,
      'linux-x64-glibc': options.x64
    },
    releaseBaseUrl: options.releaseBaseUrl,
    expectedOrcaCommit: options.orcaCommit ?? resolveGitHead(),
    expectedNodeVersion: options.nodeVersion
  })
  const outPath = writeManifest(
    options.out ?? join(options.outDir, 'orcad-artifact-manifest.json'),
    manifest
  )
  if (options.json) {
    console.log(JSON.stringify(manifest, null, 2))
  } else {
    console.log(`[orcam-packaging] wrote ${outPath}`)
    console.log(
      `[orcam-packaging] orcaCommit ${manifest.orcaCommit} · node ${manifest.nodeVersion}`
    )
    for (const item of packages) {
      console.log(
        `  ${item.target}: ${item.filename} · ${item.sizeBytes} B (${(item.sizeBytes / 1048576).toFixed(2)} MiB) · unpacked ${item.unpackedBytes} B · sha256 ${item.sha256}`
      )
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main()
  } catch (error) {
    console.error(`[orcam-packaging] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
