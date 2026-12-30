#!/usr/bin/env node
// Builds an Orca-M offline APK for one Android ABI by injecting the Debian offline bundle,
// orcad payload and offline manifests into a temporary Gradle asset source directory.
// Large artifacts stay under .local/ and are never written into the tracked repository.
import { offlineSlotVersion } from '../../scripts/orcam-packaging/lib/offline-slot-version.mjs'
import { readTarGz } from '../../scripts/orcam-packaging/lib/tar-gz.mjs'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const repoRoot = resolve(import.meta.dirname, '../..')
const localRoot = join(repoRoot, '.local')
const tempRoot = join(localRoot, 'temp')
const artifactsRoot = join(localRoot, 'artifacts')
const androidRoot = join(repoRoot, 'mobile', 'android')

const ABI_CONFIG = Object.freeze({
  'arm64-v8a': Object.freeze({
    target: 'linux-arm64-glibc'
  }),
  x86_64: Object.freeze({
    target: 'linux-x64-glibc'
  })
})

const sha256File = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

// AGP's asset merger ungzips any asset whose extension is `.gz`; `.tgz` keeps the gzip bytes intact
// so the SHA-256 in the offline manifest matches the file inside the APK byte-for-byte.
const offlineAssetFilename = (filename) =>
  filename.endsWith('.tar.gz') ? `${filename.slice(0, -'.tar.gz'.length)}.tgz` : filename

function assertFile(path, description) {
  if (!existsSync(path) || !statSync(path).isFile()) {
    throw new Error(`Missing ${description}: ${path}`)
  }
}

function copyOrLink(source, destination) {
  try {
    linkSync(source, destination)
  } catch {
    copyFileSync(source, destination)
  }
}

function parseCliArgs(argv) {
  const options = {
    abi: null,
    bundleDir: null,
    orcadArchive: null,
    orcadManifest: null,
    out: null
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
    if (arg === '--require-release-signing') {
      options.requireSigning = true
    } else if (arg === '--abi') {
      options.abi = next()
    } else if (arg === '--bundle-dir') {
      options.bundleDir = resolve(next())
    } else if (arg === '--orcad-archive') {
      options.orcadArchive = resolve(next())
    } else if (arg === '--orcad-manifest') {
      options.orcadManifest = resolve(next())
    } else if (arg === '--out') {
      options.out = resolve(next())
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
    'Usage: build-orcam-offline-apk.mjs --abi arm64-v8a|x86_64 [options]',
    '  --require-release-signing  fail if the release key is missing',
    '  --bundle-dir <dir>      offline Debian bundle (default .local/artifacts/offline-debian/<abi>)',
    '  --orcad-archive <file>  orcad tarball for the ABI (default .local/artifacts/orcam-orcad-linux-<target>-glibc.tar.gz)',
    '  --orcad-manifest <file> manifest source (default .local/artifacts/orcad-artifact-manifest.json)',
    '  --out <file>            output APK (default .local/artifacts/Orca-M-v<version>-<abi>.apk)'
  ].join('\n')
}

function prepareAssets({ abi, config, bundleDir, orcadManifestPath, orcadArchive, assetsDir }) {
  const manifest = JSON.parse(readFileSync(orcadManifestPath, 'utf8'))
  const target = manifest.targets?.[config.target]
  if (!target) {
    throw new Error(`orcad manifest has no target ${config.target}`)
  }
  const orcadSource = orcadArchive ?? join(artifactsRoot, target.filename)
  assertFile(orcadSource, `orcad archive for ${config.target}`)
  const orcadSize = statSync(orcadSource).size
  if (orcadSize !== target.sizeBytes) {
    throw new Error(
      `orcad archive size mismatch for ${config.target}: ${orcadSize} != ${target.sizeBytes}`
    )
  }
  const { sha256, entries } = readTarGz(orcadSource)
  if (sha256 !== target.sha256) {
    throw new Error(`orcad archive sha256 mismatch for ${config.target}`)
  }

  const marker = entries
    .find((entry) => entry.path === 'orcad/.version')
    ?.data.toString()
    .trim()
  if (marker !== offlineSlotVersion(entries, config.target)) {
    throw new Error(
      'Stale orcad slot identity. Rebuild mobile-web and run scripts/orcam-packaging/refresh-offline-web.mjs'
    )
  }

  const bundle = JSON.parse(readFileSync(join(bundleDir, 'offline-bundle.json'), 'utf8'))
  if (bundle.abi !== abi) {
    throw new Error(`Offline bundle ABI mismatch: bundle=${bundle.abi}, requested=${abi}`)
  }
  for (const [field, fileField, shaField, sizeField] of [
    ['rootfs', 'baseFilename', 'baseSha256', 'baseSizeBytes'],
    ['offline repo', 'repoFilename', 'repoSha256', 'repoSizeBytes'],
    ['bsdutils', 'bsdutilsFilename', 'bsdutilsSha256', 'bsdutilsSizeBytes'],
    ['musl libstdc++', 'muslLibstdcxxFilename', 'muslLibstdcxxSha256', 'muslLibstdcxxSizeBytes'],
    ['musl libgcc', 'muslLibgccFilename', 'muslLibgccSha256', 'muslLibgccSizeBytes']
  ]) {
    const path = join(bundleDir, bundle[fileField])
    assertFile(path, `offline ${field}`)
    if (statSync(path).size !== bundle[sizeField] || sha256File(path) !== bundle[shaField]) {
      throw new Error(`Offline ${field} verification failed for ${path}`)
    }
  }

  const offlineDir = join(assetsDir, 'orcam-offline')
  mkdirSync(offlineDir, { recursive: true })

  const offlineManifest = structuredClone(manifest)
  for (const targetInfo of Object.values(offlineManifest.targets)) {
    targetInfo.filename = offlineAssetFilename(targetInfo.filename)
    targetInfo.downloadUrl = `asset://orcam-offline/${targetInfo.filename}`
  }
  writeFileSync(
    join(offlineDir, 'orcad-artifact-manifest.json'),
    `${JSON.stringify(offlineManifest, null, 2)}\n`
  )

  writeFileSync(
    join(offlineDir, 'debian-rootfs-manifest.json'),
    `${JSON.stringify(
      {
        schemaVersion: 1,
        targets: {
          [abi]: {
            baseFilename: bundle.baseFilename,
            baseSha256: bundle.baseSha256,
            baseSizeBytes: bundle.baseSizeBytes,
            repoFilename: bundle.repoFilename,
            repoSha256: bundle.repoSha256,
            repoSizeBytes: bundle.repoSizeBytes,
            bsdutilsFilename: bundle.bsdutilsFilename,
            bsdutilsSha256: bundle.bsdutilsSha256,
            bsdutilsSizeBytes: bundle.bsdutilsSizeBytes,
            muslLibstdcxxFilename: bundle.muslLibstdcxxFilename,
            muslLibstdcxxSha256: bundle.muslLibstdcxxSha256,
            muslLibstdcxxSizeBytes: bundle.muslLibstdcxxSizeBytes,
            muslLibgccFilename: bundle.muslLibgccFilename,
            muslLibgccSha256: bundle.muslLibgccSha256,
            muslLibgccSizeBytes: bundle.muslLibgccSizeBytes
          }
        }
      },
      null,
      2
    )}\n`
  )

  copyOrLink(orcadSource, join(offlineDir, offlineAssetFilename(target.filename)))
  copyOrLink(join(bundleDir, bundle.baseFilename), join(offlineDir, bundle.baseFilename))
  copyOrLink(join(bundleDir, bundle.repoFilename), join(offlineDir, bundle.repoFilename))
  copyOrLink(join(bundleDir, bundle.bsdutilsFilename), join(offlineDir, bundle.bsdutilsFilename))
  copyOrLink(
    join(bundleDir, bundle.muslLibstdcxxFilename),
    join(offlineDir, bundle.muslLibstdcxxFilename)
  )
  copyOrLink(
    join(bundleDir, bundle.muslLibgccFilename),
    join(offlineDir, bundle.muslLibgccFilename)
  )
}

function writeInitScript(path) {
  const contents = `
allprojects { project ->
    // Keep Windows Ninja object paths below MAX_PATH, including autolinked codegen sources.
    if (System.getenv('ORCAM_CMAKE_ROOT')) {
        ['com.android.application', 'com.android.library'].each { pluginId ->
            project.plugins.withId(pluginId) {
                project.androidComponents.finalizeDsl { dsl ->
                    if (pluginId == 'com.android.application' || dsl.externalNativeBuild.cmake.path) {
                        def dir = pluginId == 'com.android.application' ? 'a' : Integer.toHexString(project.path.hashCode())
                        dsl.externalNativeBuild.cmake.buildStagingDirectory = new File(System.getenv('ORCAM_CMAKE_ROOT'), dir)
                        // CMake parses backslash escapes in unquoted paths such as the pnpm virtual store.
                        def normalizeCmakePaths = { args ->
                            if (args != null) {
                                for (int i = 0; i < args.size(); i++) {
                                    if (args[i] instanceof String) {
                                        args[i] = args[i].replace('\\\\', '/')
                                    }
                                }
                            }
                        }
                        normalizeCmakePaths(dsl.defaultConfig.externalNativeBuild.cmake.arguments)
                        dsl.defaultConfig.externalNativeBuild.cmake.arguments.addAll([
                            '-DCMAKE_OBJECT_PATH_MAX=240', '-DCMAKE_JOB_POOLS=limited=2',
                            '-DCMAKE_JOB_POOL_COMPILE=limited', '-DCMAKE_JOB_POOL_LINK=limited'
                        ])
                    }
                }
            }
        }
    }
    project.plugins.withId('com.android.application') {
        def offlineAssetsDir = System.getenv('ORCAM_OFFLINE_ASSETS_DIR')
        if (offlineAssetsDir) {
            project.android.sourceSets.main.assets.srcDirs += project.file(offlineAssetsDir)
        }
        def offlineAbi = System.getenv('ORCAM_OFFLINE_ABI')
        if (offlineAbi) {
            project.android.defaultConfig.ndk.abiFilters.clear()
            project.android.defaultConfig.ndk.abiFilters.add(offlineAbi)
        }
        // Embedded archives are already gzip-compressed; store them uncompressed for streaming AssetManager access.
        project.android.androidResources.noCompress.addAll(['tgz', 'deb'])
    }
}
`
  writeFileSync(path, contents)
}

export function verifyApk(apk) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
  if (!sdk) {
    throw new Error('Set ANDROID_HOME to an Android SDK with Build Tools')
  }
  const tools = join(sdk, 'build-tools')
  const versionCollator = new Intl.Collator('en', { numeric: true })
  const jar = readdirSync(tools)
    .filter((version) => /^\d+\.\d+\.\d+$/.test(version))
    .sort((a, b) => versionCollator.compare(b, a))
    .map((version) => join(tools, version, 'lib', 'apksigner.jar'))
    .find((path) => existsSync(path))
  if (!jar) {
    throw new Error('Android Build Tools apksigner.jar missing')
  }
  const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java'
  const result = spawnSync(java, ['-jar', jar, 'verify', '--verbose', '--print-certs', apk], {
    encoding: 'utf8',
    windowsHide: true
  })
  if (result.error) {
    throw result.error
  }
  console.log(result.stdout)
  if (
    result.status !== 0 ||
    !/^Verified using v2 scheme [^\r\n]*: true\s*$/m.test(result.stdout) ||
    !/^Verified using v3 scheme [^\r\n]*: true\s*$/m.test(result.stdout)
  ) {
    throw new Error('APK requires valid v2 and v3 signatures. ' + result.stderr)
  }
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
  const config = ABI_CONFIG[options.abi]
  if (!config) {
    throw new Error(`Unsupported ABI ${options.abi}; expected arm64-v8a or x86_64`)
  }

  const bundleDir = options.bundleDir ?? join(artifactsRoot, 'offline-debian', options.abi)
  const orcadManifestPath =
    options.orcadManifest ?? join(artifactsRoot, 'orcad-artifact-manifest.json')
  const { version } = JSON.parse(readFileSync(join(repoRoot, 'mobile/app.json'), 'utf8')).expo
  const outPath = options.out ?? join(artifactsRoot, `Orca-M-v${version}-${options.abi}.apk`)

  const buildRoot = join(tempRoot, `orcam-offline-build-${options.abi}-${process.pid}`)
  const assetsDir = join(buildRoot, 'assets')
  const lockfile = join(buildRoot, 'offline-abi.init.gradle')
  mkdirSync(tempRoot, { recursive: true })
  mkdirSync(buildRoot, { recursive: true })
  try {
    console.log(`[orcam-offline] staging ${options.abi} assets in ${relative(repoRoot, assetsDir)}`)
    prepareAssets({
      abi: options.abi,
      config,
      bundleDir,
      orcadManifestPath,
      orcadArchive: options.orcadArchive,
      assetsDir
    })
    writeInitScript(lockfile)

    const requireSigning =
      options.requireSigning || process.env.ORCA_ANDROID_REQUIRE_RELEASE_SIGNING === 'true'
    const gradleFile = readFileSync(join(androidRoot, 'app', 'build.gradle'), 'utf8')
    if (
      !gradleFile.includes('ORCA_ANDROID_SIGNING_PROPERTIES') ||
      !gradleFile.includes('signingConfig orcaReleaseSigningConfig(signingConfigs)')
    ) {
      throw new Error('Run Expo prebuild --clean for Android to apply the release signing plugin')
    }
    const gradleEnv = {
      ...process.env,
      ORCA_ANDROID_REQUIRE_RELEASE_SIGNING: String(requireSigning),
      GRADLE_USER_HOME: join(localRoot, 'cache', 'gradle'),
      TEMP: tempRoot,
      TMP: tempRoot,
      ORCA_BACKGROUND_LAUNCH: '1',
      ORCAM_CMAKE_ROOT: process.platform === 'win32' ? tempRoot : '',
      ORCAM_OFFLINE_ASSETS_DIR: assetsDir,
      ORCAM_OFFLINE_ABI: options.abi
    }
    const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew'
    const args = [
      ':app:assembleRelease',
      '--no-daemon',
      '--max-workers=2',
      '--console=plain',
      `-PreactNativeArchitectures=${options.abi}`,
      '-I',
      lockfile
    ]
    console.log(`[orcam-offline] building ${options.abi} release APK with Gradle`)
    const result = spawnSync(gradlew, args, {
      cwd: androidRoot,
      env: gradleEnv,
      stdio: 'inherit',
      shell: process.platform === 'win32'
    })
    if (result.status !== 0) {
      throw new Error(`Gradle assembleRelease failed with exit code ${result.status}`)
    }

    const builtApk = join(
      androidRoot,
      'app',
      'build',
      'outputs',
      'apk',
      'release',
      'app-release.apk'
    )
    assertFile(builtApk, 'built release APK')
    verifyApk(builtApk)
    mkdirSync(dirname(outPath), { recursive: true })
    copyFileSync(builtApk, outPath)
    const size = statSync(outPath).size
    const sha256 = sha256File(outPath)
    writeFileSync(`${outPath}.sha256`, `${sha256}  ${basename(outPath)}\n`)
    console.log(`[orcam-offline] wrote ${outPath}`)
    console.log(
      `[orcam-offline] size ${size} bytes (${(size / 1048576).toFixed(2)} MiB) sha256 ${sha256}`
    )
  } finally {
    rmSync(buildRoot, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`[orcam-offline] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
}
