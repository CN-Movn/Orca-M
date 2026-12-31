#!/usr/bin/env node
// Wraps upstream headless orcad + orca CLI + pinned Node 24 + native slot builds into Orca-M packages.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { NODE_RUNTIME_PIN } from '../../src/shared/node-runtime/node-runtime-pin.ts'
import {
  MANIFEST_TARGETS,
  buildManifest,
  inspectPackage,
  normalizeOrcadArchiveModes,
  resolveGitHead,
  writeManifest
} from './build-manifest.mjs'
import { createTarGz, readTarGz, tarEntriesFromDirectory } from './lib/tar-gz.mjs'

const ROOT = resolve(import.meta.dirname, '../..')
const DEFAULT_OUT_DIR = join(ROOT, '.local', 'artifacts')
const DEFAULT_TEMP_DIR = join(ROOT, '.local', 'temp')

function log(message) {
  console.log(`[orcam-packaging] ${message}`)
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function run(program, args, { cwd = ROOT, env = process.env } = {}) {
  const result = spawnSync(program, args, { cwd, env, stdio: 'inherit', timeout: null })
  if (result.error) {
    throw result.error
  }
  if (result.code !== 0) {
    throw new Error(`${program} ${args.join(' ')} exited with ${result.code}`)
  }
  return result
}

function runNode(args, env = process.env) {
  return run(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', ...args], { env })
}

function parseCliArgs(argv) {
  const options = {
    targets: null,
    outDir: DEFAULT_OUT_DIR,
    releaseBaseUrl: '',
    orcaCommit: null,
    sourceDateEpoch: null,
    skipPackages: false,
    skipMobileWeb: false,
    skipPrebuilds: false,
    skipTemplate: false,
    noManifest: false,
    withAgentBrowser: false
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
    if (arg === '--targets') {
      options.targets = next()
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    } else if (arg === '--out-dir') {
      options.outDir = next()
    } else if (arg === '--release-base-url') {
      options.releaseBaseUrl = next()
    } else if (arg === '--orca-commit') {
      options.orcaCommit = next()
    } else if (arg === '--source-date-epoch') {
      options.sourceDateEpoch = next()
    } else if (arg === '--skip-packages') {
      options.skipPackages = true
    } else if (arg === '--skip-mobile-web') {
      options.skipMobileWeb = true
    } else if (arg === '--skip-prebuilds') {
      options.skipPrebuilds = true
    } else if (arg === '--skip-template') {
      options.skipTemplate = true
    } else if (arg === '--no-manifest') {
      options.noManifest = true
    } else if (arg === '--with-agent-browser') {
      options.withAgentBrowser = true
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
    'Usage: build-orcad-packages.mjs [options]',
    '  --targets <a,b>             server targets (default: current native linux-<arch>-glibc)',
    '  --out-dir <dir>             artifact output directory (default: .local/artifacts)',
    '  --release-base-url <url>    add downloadUrl to generated orcad-artifact-manifest.json',
    '  --source-date-epoch <sec>   fixed tar mtime (default: SOURCE_DATE_EPOCH or git HEAD commit time)',
    '  --orca-commit <sha>         expected package commit (default: git rev-parse HEAD)',
    '  --skip-packages             reuse already built workspace packages',
    '  --skip-mobile-web           error instead of running pnpm run build:mobile-web when missing',
    '  --skip-prebuilds            reuse verified out/orcad-prebuilds for the current host slot',
    '  --skip-template             reuse existing out/orcad-template',
    '  --no-manifest               do not write orcad-artifact-manifest.json',
    '  --with-agent-browser        include the optional agent-browser binary (omitted by default)',
    '',
    'The upstream pipeline runs: build-workspace-packages -> build-orcad-prebuilds (native slot)',
    '-> build-orcad-template (headless orcad + orca CLI) -> pinned Node 24 runtime staging -> tar.gz.'
  ].join('\n')
}

function defaultSourceDateEpoch() {
  if (process.env.SOURCE_DATE_EPOCH && /^\d+$/.test(process.env.SOURCE_DATE_EPOCH)) {
    return Number(process.env.SOURCE_DATE_EPOCH)
  }
  const result = spawnSync('git', ['log', '-1', '--format=%ct'], { cwd: ROOT, encoding: 'utf8' })
  const value = Number.parseInt((result.stdout ?? '').trim(), 10)
  return result.status === 0 && Number.isFinite(value) && value >= 0 ? value : 0
}

function resolveTargets(requested) {
  if (!requested || requested.length === 0) {
    return [`linux-${process.arch}-glibc`]
  }
  const unique = [...new Set(requested)]
  for (const target of unique) {
    if (!MANIFEST_TARGETS[target]) {
      throw new Error(
        `Unsupported target ${JSON.stringify(target)}; expected ${Object.keys(MANIFEST_TARGETS).join(', ')}`
      )
    }
    if (process.platform !== 'linux' || target !== `linux-${process.arch}-glibc`) {
      throw new Error(
        `Target ${target} must be built on its native linux-${MANIFEST_TARGETS[target].arch} runner (host is ${process.platform}-${process.arch})`
      )
    }
  }
  return unique
}

function ensureMobileWeb({ skipMobileWeb }) {
  const marker = join(ROOT, 'out', 'mobile-web', 'manifest.json')
  if (existsSync(marker)) {
    return
  }
  if (skipMobileWeb) {
    throw new Error(
      'out/mobile-web is missing and --skip-mobile-web was set; run `.github/actions/build-mobile-web-bundle` or `pnpm run build:mobile-web` first'
    )
  }
  log('out/mobile-web is missing; running pnpm run build:mobile-web')
  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  run(pnpm, ['run', 'build:mobile-web'])
  if (!existsSync(marker)) {
    throw new Error(
      'pnpm run build:mobile-web finished but out/mobile-web/manifest.json is still missing'
    )
  }
}

async function assemblePackage({ target, templateDir, outDir, sourceDateEpoch }) {
  const artifacts =
    await import('../../src/shared/remote-runtime/orcad-distribution/orcad-artifacts.ts')
  const { computeOrcadFullVersion } =
    await import('../../config/scripts/orcad-distribution/server-bundle/orcad-artifact-version.mjs')
  const nodeDownloads =
    await import('../../config/scripts/orcad-distribution/prebuilds/pinned-node-downloads.mjs')
  const pinModule = await import('../../src/shared/node-runtime/node-runtime-pin.ts')

  const templateManifestPath = join(templateDir, artifacts.ORCAD_TEMPLATE_MANIFEST_FILENAME)
  if (!existsSync(templateManifestPath)) {
    throw new Error(`${templateManifestPath} is missing; build the template first`)
  }
  const templateManifest = JSON.parse(readFileSync(templateManifestPath, 'utf8'))
  if (![3, 4, 5].includes(templateManifest.schemaVersion)) {
    throw new Error(
      `Unsupported template manifest schemaVersion ${String(templateManifest.schemaVersion)}`
    )
  }
  if (templateManifest.runtime !== undefined && templateManifest.runtime !== 'node') {
    throw new Error(`Template runtime must be node, got ${String(templateManifest.runtime)}`)
  }
  const targetManifest = templateManifest.targets?.[target]
  if (!targetManifest) {
    throw new Error(`${templateDir} has no ${target} slot`)
  }
  const packageJson = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const runtimeAsset = pinModule.pinnedNodeRuntimeAsset(target)
  const stagingRoot = join(DEFAULT_TEMP_DIR, `orcad-pack-${target}-${process.pid}-${Date.now()}`)
  const slotDir = join(stagingRoot, 'orcad')
  const copyVerified = (source, destination, expectedSha256, executable) => {
    if (!existsSync(source)) {
      throw new Error(`Template is missing ${source}`)
    }
    mkdirSync(dirname(destination), { recursive: true })
    copyFileSync(source, destination)
    const actual = sha256File(destination)
    if (actual !== expectedSha256) {
      throw new Error(`${source} hashed ${actual}; template manifest expects ${expectedSha256}`)
    }
    if (executable) {
      chmodSync(destination, 0o755)
    }
  }
  try {
    rmSync(stagingRoot, { recursive: true, force: true })
    mkdirSync(slotDir, { recursive: true })
    const mobileWebAssets = Object.keys(templateManifest.commonSha256 ?? {}).filter((name) =>
      name.startsWith('out/mobile-web/')
    )
    const commonFiles = [
      ...new Set([...artifacts.orcadTemplateCommonFilenames(mobileWebAssets), ...mobileWebAssets])
    ]
    for (const filename of commonFiles) {
      const expected = templateManifest.commonSha256?.[filename]
      if (!expected) {
        throw new Error(`Template manifest omits ${filename}`)
      }
      copyVerified(
        join(templateDir, ...filename.split('/')),
        join(slotDir, ...filename.split('/')),
        expected,
        artifacts.isOrcadExecutableArtifact(filename)
      )
    }
    for (const filename of artifacts.orcadTemplateTargetFilenames(target)) {
      const expected = targetManifest.files?.[filename]
      if (!expected) {
        throw new Error(`Template manifest omits ${target} ${filename}`)
      }
      copyVerified(
        join(templateDir, artifacts.ORCAD_TEMPLATE_TARGETS_DIR, target, ...filename.split('/')),
        join(slotDir, ...filename.split('/')),
        expected,
        artifacts.isOrcadExecutableArtifact(filename)
      )
    }
    const { browserName = null, browserSha256 } = targetManifest
    if (browserName) {
      copyVerified(
        join(templateDir, artifacts.ORCAD_TEMPLATE_TARGETS_DIR, target, browserName),
        join(slotDir, browserName),
        browserSha256,
        true
      )
    }
    const version = computeOrcadFullVersion(slotDir, {
      target,
      agentBrowserFilename: browserName
    })
    writeFileSync(join(slotDir, artifacts.ORCAD_VERSION_FILENAME), `${version}\n`)

    const nodeSource = await nodeDownloads.ensurePinnedNodeExecutable({ target })
    const nodeRelativePath = [
      'runtimes',
      `node-${runtimeAsset.executableSha256}`,
      'bin',
      'node'
    ].join('/')
    const nodeDestination = join(stagingRoot, ...nodeRelativePath.split('/'))
    mkdirSync(dirname(nodeDestination), { recursive: true })
    copyFileSync(nodeSource, nodeDestination)
    if (sha256File(nodeDestination) !== runtimeAsset.executableSha256) {
      throw new Error(`Copied Node runtime ${nodeDestination} does not match the pin`)
    }
    chmodSync(nodeDestination, 0o755)

    const cacheDir = nodeDownloads.pinnedNodeCacheDir()
    const nodeArchive = await nodeDownloads.fetchPinnedFile({
      url: pinModule.nodeRuntimeReleaseUrl(runtimeAsset.source, runtimeAsset.archive),
      destination: join(cacheDir, runtimeAsset.archive),
      sha256: runtimeAsset.archiveSha256
    })
    const archiveTopLevel = pinModule
      .nodeRuntimeExecutablePath(target, runtimeAsset.archive)
      .replace(/\/bin\/node$/, '')
    const nodeArchiveContents = readTarGz(nodeArchive)
    const licenseEntry = nodeArchiveContents.entries.find(
      (entry) => entry.path === `${archiveTopLevel}/LICENSE` && entry.type === 'file'
    )
    if (!licenseEntry) {
      throw new Error(`${nodeArchive} has no ${archiveTopLevel}/LICENSE`)
    }
    writeFileSync(join(stagingRoot, 'runtimes', 'NODE-LICENSE'), licenseEntry.data)
    copyFileSync(join(ROOT, 'LICENSE'), join(stagingRoot, 'LICENSE'))
    writeFileSync(
      join(stagingRoot, 'VERSION'),
      `orca ${packageJson.version}\norcad ${version}\nnode ${NODE_RUNTIME_PIN.version}\ntarget ${target}\n`
    )

    const entries = normalizeOrcadArchiveModes(tarEntriesFromDirectory(stagingRoot))
    const unpackedBytes = entries
      .filter((entry) => entry.type === 'file')
      .reduce((sum, entry) => sum + entry.data.length, 0)
    const archiveBuffer = createTarGz(entries, {
      mtimeSeconds: sourceDateEpoch,
      level: 9
    })
    const outFilename = MANIFEST_TARGETS[target].filename
    const archivePath = join(outDir, outFilename)
    mkdirSync(outDir, { recursive: true })
    const temporaryArchive = `${archivePath}.tmp-${process.pid}`
    writeFileSync(temporaryArchive, archiveBuffer)
    renameSync(temporaryArchive, archivePath)
    return {
      target,
      filename: outFilename,
      archivePath,
      sha256: createHash('sha256').update(archiveBuffer).digest('hex'),
      sizeBytes: archiveBuffer.length,
      unpackedBytes,
      orcadVersion: version,
      runtimeMarker: runtimeAsset.executableSha256
    }
  } finally {
    rmSync(stagingRoot, { recursive: true, force: true })
  }
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2))
  if (options.help) {
    console.log(usage())
    return
  }
  const targets = resolveTargets(options.targets)
  const outDir = resolve(options.outDir)
  const sourceDateEpoch =
    options.sourceDateEpoch !== null
      ? Number.parseInt(options.sourceDateEpoch, 10)
      : defaultSourceDateEpoch()
  if (!Number.isFinite(sourceDateEpoch) || sourceDateEpoch < 0) {
    throw new Error(`Invalid --source-date-epoch ${JSON.stringify(options.sourceDateEpoch)}`)
  }
  const env = {
    ...process.env,
    ORCAD_OMIT_AGENT_BROWSER: options.withAgentBrowser
      ? '0'
      : (process.env.ORCAD_OMIT_AGENT_BROWSER ?? '1')
  }

  if (!options.skipPackages) {
    log('building workspace packages (upstream build-workspace-packages)')
    runNode(['config/scripts/workspace-package-build/build-workspace-packages.mjs'], env)
  }
  ensureMobileWeb({ skipMobileWeb: options.skipMobileWeb })
  if (!options.skipPrebuilds) {
    for (const target of targets) {
      log(`building upstream native prebuild slot ${target}`)
      runNode(
        [
          'config/scripts/orcad-distribution/prebuilds/build-orcad-prebuilds.mjs',
          `--slot=${target}`
        ],
        env
      )
    }
  }
  if (!options.skipTemplate) {
    log(`building upstream orcad template for ${targets.join(', ')}`)
    runNode(
      [
        'config/scripts/orcad-distribution/template/build-orcad-template.mjs',
        '--targets',
        targets.join(',')
      ],
      env
    )
  }
  const templateDir = join(ROOT, 'out', 'orcad-template')
  const expectedCommit = options.orcaCommit ?? resolveGitHead()
  for (const target of targets) {
    log(
      `assembling ${MANIFEST_TARGETS[target].filename} (orcad + orca CLI + Node ${NODE_RUNTIME_PIN.version})`
    )
    const result = await assemblePackage({ target, templateDir, outDir, sourceDateEpoch })
    inspectPackage(result.archivePath, {
      target,
      expectedOrcaCommit: expectedCommit,
      expectedNodeVersion: NODE_RUNTIME_PIN.version
    })
    log(
      `packed ${result.archivePath} · ${result.sizeBytes} B (${(result.sizeBytes / 1048576).toFixed(2)} MiB) · unpacked ${result.unpackedBytes} B · sha256 ${result.sha256}`
    )
  }
  if (!options.noManifest) {
    const packages = {
      'linux-arm64-glibc': join(outDir, MANIFEST_TARGETS['linux-arm64-glibc'].filename),
      'linux-x64-glibc': join(outDir, MANIFEST_TARGETS['linux-x64-glibc'].filename)
    }
    if (existsSync(packages['linux-arm64-glibc']) && existsSync(packages['linux-x64-glibc'])) {
      const { manifest } = buildManifest({
        packages,
        releaseBaseUrl: options.releaseBaseUrl,
        expectedOrcaCommit: expectedCommit,
        expectedNodeVersion: NODE_RUNTIME_PIN.version
      })
      const manifestPath = writeManifest(join(outDir, 'orcad-artifact-manifest.json'), manifest)
      log(`wrote ${manifestPath}`)
    } else {
      log(
        'orcad-artifact-manifest.json skipped: both linux-arm64-glibc and linux-x64-glibc archives must exist in the output directory'
      )
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await main()
  } catch (error) {
    console.error(`[orcam-packaging] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
