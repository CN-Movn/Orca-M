#!/usr/bin/env node
// One-command ARM64 phone acceptance smoke for Orca-M orcad packages via adb + PRoot.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { verifyPackage } from './verify-elf-glibc.mjs'

const ROOT = resolve(import.meta.dirname, '../..')
const GUEST_PROBE_PATH = join(import.meta.dirname, 'arm64-device-smoke-guest.sh')
const DEFAULT_ARTIFACT = join(ROOT, '.local', 'artifacts', 'orcam-orcad-linux-arm64-glibc.tar.gz')
const DEFAULT_REPORT = join(ROOT, '.local', 'artifacts', 'arm64-device-smoke-report.md')
const DEFAULT_MANIFEST = join(ROOT, '.local', 'artifacts', 'orcad-artifact-manifest.json')

const GATE_DEFINITIONS = [
  { id: 'cold_start', label: '1. 冷启（PRoot 到 readiness 再到 CLI）' },
  { id: 'sqlite_wal_kill9', label: '2. SQLite WAL kill -9 恢复' },
  { id: 'pty_resize_winch', label: '3. PTY resize / SIGWINCH' },
  { id: 'watcher', label: '4. @parcel/watcher 原生事件' },
  { id: 'cli_worktree_mailbox', label: '5. CLI worktree + mailbox 闭环' },
  { id: 'pss_memory', label: '6. PSS 内存采样' }
]

const ADAPTATION_DEFINITIONS = [
  { id: 'precreate_journal_db', label: '预创建 agent-session-domain.db（普通文件，非软链）' },
  { id: 'synthetic_proc_stat', label: '合成 /proc/stat 含准确 btime' },
  { id: 'app_uid_proot', label: 'app-uid（非 shell 域）+ PRoot --link2symlink / -0 参数' }
]

function parseCliArgs(argv) {
  const options = {
    packagePath: DEFAULT_ARTIFACT,
    serial: null,
    appPackage: process.env.ORCAM_ANDROID_PACKAGE ?? 'com.movn.orcam',
    appUidMode: 'run-as',
    workDir: null,
    rootfs: process.env.ORCAM_DEVICE_ROOTFS ?? null,
    prootDir: process.env.ORCAM_DEVICE_PROOT_DIR ?? null,
    report: DEFAULT_REPORT,
    coldRuns: 5,
    maxIdlePssMb: 1024,
    timeoutSec: 900,
    help: false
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
    if (arg === '--package') {
      options.packagePath = next()
    } else if (arg === '--serial') {
      options.serial = next()
    } else if (arg === '--app-package') {
      options.appPackage = next()
    } else if (arg === '--app-uid-mode') {
      options.appUidMode = next()
    } else if (arg === '--work-dir') {
      options.workDir = next()
    } else if (arg === '--rootfs') {
      options.rootfs = next()
    } else if (arg === '--proot-dir') {
      options.prootDir = next()
    } else if (arg === '--report') {
      options.report = next()
    } else if (arg === '--cold-runs') {
      options.coldRuns = Number.parseInt(next(), 10)
    } else if (arg === '--max-idle-pss-mb') {
      options.maxIdlePssMb = Number.parseInt(next(), 10)
    } else if (arg === '--timeout') {
      options.timeoutSec = Number.parseInt(next(), 10)
    } else if (arg === '--help' || arg === '-h') {
      options.help = true
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }
  if (!['run-as', 'shell'].includes(options.appUidMode)) {
    throw new Error('--app-uid-mode must be run-as or shell')
  }
  if (!Number.isFinite(options.coldRuns) || options.coldRuns < 1) {
    options.coldRuns = 5
  }
  if (!Number.isFinite(options.maxIdlePssMb) || options.maxIdlePssMb < 1) {
    options.maxIdlePssMb = 1024
  }
  if (!Number.isFinite(options.timeoutSec) || options.timeoutSec < 30) {
    options.timeoutSec = 900
  }
  return options
}

function usage() {
  return [
    'Usage: arm64-device-smoke.mjs [options]',
    '  --package <tar.gz>          ARM64 orcad package (.local/artifacts/orcam-orcad-linux-arm64-glibc.tar.gz)',
    '  --serial <adb-serial>       select one adb device (default: first online device)',
    '  --app-package <pkg>         Android package run via adb run-as (default: com.movn.orcam)',
    '  --app-uid-mode run-as|shell run-as app uid (default) or shell-domain diagnostics only',
    '  --work-dir <device path>    app-private work dir (default: /data/user/0/<pkg>/files/orcam-orcad-smoke)',
    '  --rootfs <device path>      existing guest Debian glibc rootfs (auto-detected under app files)',
    '  --proot-dir <device path>   dir containing proot binary + loader (auto-detected under app files)',
    '  --cold-runs <n>             cold-start iterations (default: 5)',
    '  --max-idle-pss-mb <n>       idle orcad PSS budget (default: 1024)',
    '  --timeout <sec>             device smoke timeout (default: 900)',
    '  --report <file>             markdown report path (.local/artifacts/arm64-device-smoke-report.md)',
    '  --help',
    '',
    'Requires: adb device with arm64-v8a ABI, a debuggable APK for run-as, existing app-private Debian rootfs',
    'and app-private PRoot assets. Never run orcad data on /sdcard (FUSE blocks AF_UNIX sockets).'
  ].join('\n')
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function assertSafeToken(name, value, pattern = /^[A-Za-z0-9_./@:-]+$/) {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error(`Unsafe ${name}: ${JSON.stringify(value)}`)
  }
  return value
}

function adb(serial, args, { input, timeout = 60000, maxBuffer = 64 * 1024 * 1024 } = {}) {
  const result = spawnSync('adb', ['-s', serial, ...args], {
    input,
    timeout,
    maxBuffer,
    encoding: 'utf8'
  })
  return {
    status: result.status,
    stdout: result.stdout ? String(result.stdout) : '',
    stderr: result.stderr ? String(result.stderr) : '',
    error: result.error ?? null
  }
}

function adbExec(serial, command, options = {}) {
  return adb(serial, ['exec-out', command], options)
}

function getProp(serial, name) {
  const result = adb(serial, ['exec-out', 'getprop', name], { timeout: 15000 })
  return (result.stdout ?? '').trim()
}

function runAsCommand(appPackage, command) {
  return `run-as ${appPackage} sh -c '${command}'`
}

function shellCommand(command) {
  return `sh -c '${command}'`
}

function deviceCommand(options, command) {
  assertSafeToken('device command', command, /^[A-Za-z0-9_./@: >-]+$/)
  if (options.appUidMode === 'run-as') {
    assertSafeToken('app package', options.appPackage, /^[A-Za-z0-9_.]+$/)
    return runAsCommand(options.appPackage, command)
  }
  return shellCommand(command)
}

function deviceExec(options, serial, command, execOptions = {}) {
  return adbExec(serial, deviceCommand(options, command), execOptions)
}

function listDevices() {
  const result = spawnSync('adb', ['devices', '-l'], { encoding: 'utf8', timeout: 15000 })
  if (result.error) {
    throw new Error(`adb is unavailable: ${result.error.message}`)
  }
  const devices = []
  for (const line of String(result.stdout ?? '').split(/\r?\n/)) {
    const match = /^(\S+)\s+(device|offline|unauthorized)\b(.*)$/.exec(line.trim())
    if (!match) {
      continue
    }
    devices.push({ serial: match[1], state: match[2], detail: match[3].trim() })
  }
  return devices
}

function chooseDevice(requestedSerial) {
  const devices = listDevices()
  const online = devices.filter((device) => device.state === 'device')
  if (requestedSerial) {
    const selected = devices.find((device) => device.serial === requestedSerial)
    if (!selected) {
      throw new Error(`adb device ${requestedSerial} not found (devices: ${devices.map((d) => `${d.serial}:${d.state}`).join(', ') || 'none'})`)
    }
    if (selected.state !== 'device') {
      throw new Error(`adb device ${requestedSerial} is ${selected.state}, not ready`)
    }
    return selected
  }
  if (online.length === 0) {
    return null
  }
  return online[0]
}

function ensureRemoteDir(options, serial, path) {
  assertSafeToken('work dir', path)
  const result = deviceExec(options, serial, `mkdir -p ${path}`, { timeout: 20000 })
  if (result.error || result.status !== 0) {
    const detail = (result.stderr || result.stdout || result.error?.message || '').trim()
    throw new Error(
      `Cannot create app-private directory ${path} as ${options.appUidMode} (${detail || 'exit ' + result.status}). ` +
        'For run-as the APK must be debuggable and the package name must match --app-package.'
    )
  }
}

function uploadRemoteFile(options, serial, workDir, name, content, { timeout = 180000 } = {}) {
  assertSafeToken('upload name', name, /^[A-Za-z0-9_.-]+$/)
  const target = `${workDir}/${name}`
  const result = deviceExec(options, serial, `cat > ${target}`, {
    input: Buffer.isBuffer(content) ? content : Buffer.from(content),
    timeout
  })
  if (result.error || result.status !== 0) {
    const detail = (result.stderr || result.stdout || result.error?.message || '').trim()
    throw new Error(`Failed to upload ${target}: ${detail || 'exit ' + result.status}`)
  }
  return target
}

function readRemote(options, serial, command) {
  const result = deviceExec(options, serial, command, { timeout: 30000, maxBuffer: 8 * 1024 * 1024 })
  return {
    ok: !result.error && result.status === 0,
    stdout: (result.stdout ?? '').replace(/\r/g, '').trim(),
    stderr: (result.stderr ?? '').trim(),
    error: result.error ?? null
  }
}

function detectDeviceAssets(options, serial, workDir, baseFilesDir) {
  const script = [
    '#!/system/bin/sh',
    `BASE='${baseFilesDir}'`,
    `echo 'SECTION:PROOT_FILES'`,
    `find "$BASE" -maxdepth 8 -type f -name '*proot*.so' 2>/dev/null | head -n 50`,
    `echo 'SECTION:ROOTFS_FILES'`,
    `find "$BASE" -maxdepth 8 -type f -path '*/etc/debian_version' 2>/dev/null | head -n 20`,
    `echo 'SECTION:END'`
  ].join('\n')
  uploadRemoteFile(options, serial, workDir, 'detect.sh', `${script}\n`, { timeout: 30000 })
  const result = readRemote(options, serial, `sh ${workDir}/detect.sh`)
  const sections = { PROOT_FILES: [], ROOTFS_FILES: [] }
  let current = null
  for (const rawLine of result.stdout.split('\n')) {
    const line = rawLine.trim()
    if (!line) {
      continue
    }
    if (line.startsWith('SECTION:')) {
      current = line.slice('SECTION:'.length)
      continue
    }
    if (current && Object.hasOwn(sections, current)) {
      sections[current].push(line)
    }
  }
  return sections
}

function remoteDirListing(options, serial, dir) {
  const result = readRemote(options, serial, `ls -1 ${dir}`)
  if (!result.ok) {
    return []
  }
  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function pickProotAssets(names) {
  const main =
    names.find((name) => name === 'libproot.so') ??
    names.find((name) => /\.so$/.test(name) && /proot/.test(name) && !/loader/.test(name)) ??
    names.find((name) => /\.so$/.test(name) && /proot/.test(name))
  const loader =
    names.find((name) => name === 'libproot_loader.so') ??
    names.find((name) => /\.so$/.test(name) && /loader/.test(name) && !/32/.test(name)) ??
    names.find((name) => /\.so$/.test(name) && /loader/.test(name))
  const loader32 =
    names.find((name) => /\.so$/.test(name) && /loader/.test(name) && /32/.test(name)) ?? null
  if (!main || !loader) {
    return null
  }
  return { main, loader, loader32 }
}

export function parseSmokeOutput(raw) {
  const adaptations = new Map()
  const gates = new Map()
  const metrics = []
  const fatal = []
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.replace(/\r/g, '').trim()
    if (!line) {
      continue
    }
    let match = /^ORCAM_SMOKE_ADAPT (\S+) (PASS|FAIL)(?: (.*))?$/.exec(line)
    if (match) {
      adaptations.set(match[1], { status: match[2], detail: match[3] ?? '' })
      continue
    }
    match = /^ORCAM_SMOKE_GATE (\S+) (PASS|FAIL)(?: (.*))?$/.exec(line)
    if (match) {
      gates.set(match[1], { status: match[2], detail: match[3] ?? '' })
      continue
    }
    match = /^ORCAM_SMOKE_METRIC (\S+)(?: (.*))?$/.exec(line)
    if (match) {
      metrics.push({ gate: match[1], detail: match[2] ?? '' })
      continue
    }
    match = /^ORCAM_SMOKE_FATAL (.*)$/.exec(line)
    if (match) {
      fatal.push(match[1])
    }
  }
  return { adaptations, gates, metrics, fatal }
}

function renderSyntheticProcStat(btimeSeconds) {
  const zeros = Array(10).fill('0').join(' ')
  return [
    `cpu  ${zeros}`,
    `cpu0 ${zeros}`,
    `btime ${btimeSeconds}`,
    'processes 1',
    'procs_running 1',
    'procs_blocked 0',
    ''
  ].join('\n')
}

export function buildRunnerScript({ workDir, rootfs, prootDir, prootAssets, btime, coldRuns, maxIdlePssMb }) {
  const lines = [
    '#!/system/bin/sh',
    'set -u',
    `WORK='${workDir}'`,
    `ROOTFS='${rootfs}'`,
    `PROOT_DIR='${prootDir}'`,
    'rm -rf "$ROOTFS/tmp/orcam-smoke"',
    'mkdir -p "$ROOTFS/tmp/orcam-smoke" "$ROOTFS/mnt/orcam-smoke-work" "$WORK/proot-tmp"',
    'for d in data-cold data-wal data-cli data-mem; do',
    '  mkdir -p "$ROOTFS/tmp/orcam-smoke/$d"',
    '  : > "$ROOTFS/tmp/orcam-smoke/$d/agent-session-domain.db"',
    '  chmod 600 "$ROOTFS/tmp/orcam-smoke/$d/agent-session-domain.db"',
    'done',
    'OUTER_UID="$(id -u)"',
    'export LD_LIBRARY_PATH="$PROOT_DIR"',
    `export PROOT_LOADER="$PROOT_DIR/${prootAssets.loader}"`
  ]
  if (prootAssets.loader32) {
    lines.push(`export PROOT_LOADER_32="$PROOT_DIR/${prootAssets.loader32}"`)
  }
  lines.push(
    'export PROOT_TMP_DIR="$WORK/proot-tmp"',
    `export ORCA_PKG='/mnt/orcam-smoke-work/pkg'`,
    `export WORK_GUEST='/mnt/orcam-smoke-work'`,
    `export SMOKE_DIR='/tmp/orcam-smoke'`,
    `export COLD_RUNS='${coldRuns}'`,
    `export MAX_IDLE_PSS_MB='${maxIdlePssMb}'`,
    `export EXPECTED_BTIME='${btime}'`,
    'export SMOKE_OUTER_UID="$OUTER_UID"',
    'export SMOKE_PROOT_HAS_LINK2SYMLINK=1',
    'export SMOKE_PROOT_HAS_PROC_STAT_BIND=1',
    `"$PROOT_DIR/${prootAssets.main}" --kill-on-exit --link2symlink -0 -r "$ROOTFS" \\`,
    '  -b /dev -b /proc -b /sys -b /system \\',
    '  -b "$WORK/synthetic-proc-stat:/proc/stat" \\',
    '  -b "$WORK:/mnt/orcam-smoke-work" \\',
    '  -w /root /bin/bash /mnt/orcam-smoke-work/guest-probe.sh',
    'RC=$?',
    'echo "ORCAM_SMOKE_PROOT_EXIT=$RC"',
    'exit $RC'
  )
  return `${lines.join('\n')}\n`
}

export function renderReport(context) {
  const {
    timestamp,
    options,
    device,
    artifact,
    hostChecks,
    adaptations,
    gates,
    metrics,
    verdict,
    blockedReason,
    rawOutput,
    runnerScript
  } = context
  const lines = []
  lines.push('# Orca-M orcaD ARM64 真机冒烟验收单')
  lines.push('')
  lines.push(`- 生成时间：${timestamp}`)
  lines.push(`- 结论：**${verdict}**${blockedReason ? `（${blockedReason}）` : ''}`)
  lines.push('')
  lines.push('## 设备与制品')
  lines.push('')
  if (device) {
    lines.push('| 项目 | 值 |')
    lines.push('| --- | --- |')
    lines.push(`| adb serial | \`${device.serial}\` |`)
    lines.push(`| 设备型号 | ${device.manufacturer ? `${device.manufacturer} ` : ''}${device.model || 'unknown'} |`)
    lines.push(`| Android / SDK | ${device.android || 'unknown'} / ${device.sdk || 'unknown'} |`)
    lines.push(`| ABI / abilist | \`${device.abi || 'unknown'}\` / \`${device.abilist || 'unknown'}\` |`)
    lines.push(`| uname -m | \`${device.uname || 'unknown'}\` |`)
    lines.push(`| 启动模式 | \`${options.appUidMode}\` (${device.outerUid ? `uid=${device.outerUid}` : 'uid=unknown'}) |`)
    lines.push(`| App package | \`${options.appPackage}\` |`)
    lines.push(`| 设备工作目录 | \`${device.workDir || 'unknown'}\` |`)
    lines.push(`| Debian glibc rootfs | \`${device.rootfs || 'unknown'}\` |`)
    lines.push(`| PRoot 目录 | \`${device.prootDir || 'unknown'}\` (${device.prootAssets ? `${device.prootAssets.main} + ${device.prootAssets.loader}` : 'unknown'}) |`)
    lines.push(`| 合成 btime | \`${device.btime ?? 'unknown'}\` |`)
  } else {
    lines.push('- 设备信息不可用。')
  }
  lines.push('')
  if (artifact) {
    lines.push(`- orcad 包：\`${artifact.path}\``)
    lines.push(`- sha256：\`${artifact.sha256}\``)
    lines.push(`- 压缩大小：${artifact.sizeBytes} B (${(artifact.sizeBytes / 1048576).toFixed(2)} MiB)`)
    lines.push(`- ELF/GLIBC 预检：${artifact.elfOk ? 'PASS' : 'FAIL'}（最高 GLIBC ${artifact.highestGlibc ?? 'none'} <= ${artifact.maxGlibc}）`)
    if (artifact.manifestCheck) {
      lines.push(`- Manifest 校验：${artifact.manifestCheck}`)
    }
  }
  lines.push('')
  lines.push('## 宿主层预检（Host）')
  lines.push('')
  lines.push('| 检查项 | 结果 | 证据 |')
  lines.push('| --- | --- | --- |')
  for (const check of hostChecks) {
    lines.push(`| ${check.label} | ${check.ok ? 'PASS' : 'FAIL'} | ${String(check.detail).replace(/\|/g, '/')} |`)
  }
  lines.push('')
  lines.push('## 宿主适配三件套')
  lines.push('')
  lines.push('| 适配项 | 结果 | 证据 |')
  lines.push('| --- | --- | --- |')
  for (const definition of ADAPTATION_DEFINITIONS) {
    const result = adaptations.get(definition.id)
    const status = result?.status ?? 'MISSING'
    const detail = result?.detail ?? 'guest probe did not report'
    lines.push(`| ${definition.label} | ${status} | ${String(detail).replace(/\|/g, '/')} |`)
  }
  lines.push('')
  lines.push('## 核心门禁 6 项')
  lines.push('')
  lines.push('| 门禁 | 结果 | 指标 / 证据 |')
  lines.push('| --- | --- | --- |')
  for (const definition of GATE_DEFINITIONS) {
    const result = gates.get(definition.id)
    const status = result?.status ?? 'MISSING'
    const gateMetrics = metrics
      .filter((metric) => metric.gate === definition.id)
      .map((metric) => metric.detail)
      .filter(Boolean)
    const detail = [result?.detail, ...gateMetrics].filter(Boolean).join('; ') || 'not reported'
    lines.push(`| ${definition.label} | ${status} | ${String(detail).replace(/\|/g, '/')} |`)
  }
  lines.push('')
  lines.push('## 验收判定')
  lines.push('')
  const failedAdaptations = ADAPTATION_DEFINITIONS.filter(
    (definition) => adaptations.get(definition.id)?.status !== 'PASS'
  )
  const failedGates = GATE_DEFINITIONS.filter(
    (definition) => gates.get(definition.id)?.status !== 'PASS'
  )
  const failedHost = hostChecks.filter((check) => !check.ok)
  if (verdict === 'PASS') {
    lines.push('全部宿主预检、三大宿主适配与六项核心门禁通过，可在真实 ARM64 设备上继续验收。')
  } else {
    if (failedHost.length > 0) {
      lines.push(`- 宿主预检失败：${failedHost.map((check) => check.label).join('、')}`)
    }
    if (failedAdaptations.length > 0) {
      lines.push(`- 宿主适配失败/缺失：${failedAdaptations.map((definition) => definition.id).join('、')}`)
    }
    if (failedGates.length > 0) {
      lines.push(`- 门禁失败/缺失：${failedGates.map((definition) => definition.id).join('、')}`)
    }
    if (blockedReason) {
      lines.push(`- 阻塞原因：${blockedReason}`)
    }
  }
  lines.push('')
  if (runnerScript) {
    lines.push('## 真机 Runner 脚本（app-uid PRoot 参数）')
    lines.push('')
    lines.push('```sh')
    lines.push(runnerScript.trim())
    lines.push('```')
    lines.push('')
  }
  lines.push('## 原始探针输出')
  lines.push('')
  lines.push('```text')
  lines.push((rawOutput ?? '').trimEnd())
  lines.push('```')
  lines.push('')
  return `${lines.join('\n')}\n`
}

function findRootfsFromDebianVersion(paths) {
  const cleaned = paths
    .map((path) => path.trim().replace(/\/etc\/debian_version$/, ''))
    .filter(Boolean)
  return cleaned[0] ?? null
}

async function runSmoke(options, serial, timestamp) {
  const hostChecks = []
  const artifactPath = resolve(options.packagePath)
  const deviceInfo = {
    serial,
    model: getProp(serial, 'ro.product.model'),
    manufacturer: getProp(serial, 'ro.product.manufacturer'),
    android: getProp(serial, 'ro.build.version.release'),
    sdk: getProp(serial, 'ro.build.version.sdk'),
    abi: getProp(serial, 'ro.product.cpu.abi'),
    abilist: getProp(serial, 'ro.product.cpu.abilist'),
    uname: (adb(serial, ['exec-out', 'uname', '-m'], { timeout: 15000 }).stdout ?? '').trim(),
    workDir: null,
    rootfs: null,
    prootDir: null,
    prootAssets: null,
    btime: null,
    outerUid: null
  }
  const isArm64 =
    deviceInfo.abi === 'arm64-v8a' ||
    deviceInfo.abilist.split(',').map((item) => item.trim()).includes('arm64-v8a')
  const unameArm64 = deviceInfo.uname === 'aarch64' || deviceInfo.uname === 'arm64'
  hostChecks.push({
    id: 'device_abi',
    label: '设备 ABI 为 arm64-v8a / aarch64',
    ok: isArm64 && unameArm64,
    detail: `abi=${deviceInfo.abi || 'unknown'} abilist=${deviceInfo.abilist || 'unknown'} uname=${deviceInfo.uname || 'unknown'}`
  })
  if (!isArm64 || !unameArm64) {
    throw new Error(
      `Device ${serial} is not an ARM64 Android phone (abi=${deviceInfo.abi || '?'} abilist=${deviceInfo.abilist || '?'} uname=${deviceInfo.uname || '?'})`
    )
  }
  if (!existsSync(artifactPath)) {
    throw new Error(`ARM64 orcad package not found: ${artifactPath}`)
  }
  const artifactVerification = verifyPackage({
    packagePath: artifactPath,
    target: 'linux-arm64-glibc'
  })
  const artifactInfo = {
    path: artifactPath,
    sha256: sha256File(artifactPath),
    sizeBytes: statSync(artifactPath).size,
    elfOk: artifactVerification.ok,
    highestGlibc: artifactVerification.highestGlibc,
    maxGlibc: artifactVerification.maxGlibc,
    manifestCheck: 'skipped (manifest not found)'
  }
  hostChecks.push({
    id: 'artifact_elf_glibc',
    label: '制品 ELF64 架构 aarch64 且 GLIBC <= 2.28',
    ok: artifactVerification.ok,
    detail: artifactVerification.ok
      ? `binaries=${artifactVerification.binaries.length} highest_glibc=${artifactVerification.highestGlibc}`
      : artifactVerification.violations.map((violation) => `${violation.path}: ${violation.reason}`).join('; ')
  })
  if (!artifactVerification.ok) {
    throw new Error('Artifact ELF/GLIBC precheck failed; refusing to install it on the phone')
  }
  if (existsSync(DEFAULT_MANIFEST)) {
    try {
      const manifest = JSON.parse(readFileSync(DEFAULT_MANIFEST, 'utf8'))
      const entry = manifest.targets?.['linux-arm64-glibc']
      if (entry?.sha256) {
        const matches = entry.sha256 === artifactInfo.sha256
        artifactInfo.manifestCheck = matches ? 'sha256 匹配' : 'sha256 不一致'
        hostChecks.push({
          id: 'manifest_sha256',
          label: '制品 sha256 与 orcad-artifact-manifest.json 一致',
          ok: matches,
          detail: `${artifactInfo.sha256.slice(0, 12)} vs ${String(entry.sha256).slice(0, 12)}`
        })
      }
    } catch (error) {
      hostChecks.push({
        id: 'manifest_parse',
        label: 'orcad-artifact-manifest.json 可解析',
        ok: false,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  const defaultWorkDir =
    options.appUidMode === 'run-as'
      ? `/data/user/0/${options.appPackage}/files/orcam-orcad-smoke`
      : '/data/local/tmp/orcam-orcad-smoke'
  const workDir = assertSafeToken('work dir', options.workDir ?? defaultWorkDir)
  deviceInfo.workDir = workDir
  ensureRemoteDir(options, serial, workDir)
  const idResult = readRemote(options, serial, 'id')
  if (!idResult.ok) {
    throw new Error(
      `Cannot execute as app uid via ${options.appUidMode} (${idResult.stderr || idResult.error?.message || 'unknown error'}). ` +
        'Ensure the APK is debuggable or pass --app-package; shell domain cannot bind AF_UNIX inside PRoot.'
    )
  }
  const uidMatch = /uid=(\d+)/.exec(idResult.stdout)
  deviceInfo.outerUid = uidMatch ? Number(uidMatch[1]) : null
  hostChecks.push({
    id: 'app_uid_mode',
    label: '通过 app-uid 启动（untrusted_app，非 shell 域）',
    ok: options.appUidMode === 'run-as' && deviceInfo.outerUid !== null && deviceInfo.outerUid >= 10000,
    detail: `mode=${options.appUidMode} uid=${deviceInfo.outerUid ?? 'unknown'} (${idResult.stdout})`
  })
  if (options.appUidMode === 'shell' && deviceInfo.outerUid !== null && deviceInfo.outerUid < 10000) {
    throw new Error(
      `Refusing to run as non-app uid ${deviceInfo.outerUid} (${idResult.stdout}); PRoot must run as untrusted_app, not shell domain. Use --app-uid-mode run-as --app-package <debuggable pkg>.`
    )
  }
  const filesBase = `/data/user/0/${options.appPackage}/files`
  let prootDir = options.prootDir ? options.prootDir.replace(/\/+$/, '') : null
  let rootfs = options.rootfs ? options.rootfs.replace(/\/+$/, '') : null
  let prootAssets = null
  let detection = null
  if (!prootDir || !rootfs) {
    detection = detectDeviceAssets(options, serial, workDir, filesBase)
  }
  if (prootDir) {
    assertSafeToken('proot dir', prootDir)
    const listing = remoteDirListing(options, serial, prootDir)
    prootAssets = pickProotAssets(listing)
    if (!prootAssets) {
      throw new Error(
        `No PRoot binary + loader found in ${prootDir} (files: ${listing.join(', ') || 'none'}). Pass --proot-dir containing libproot*.so and *loader*.so.`
      )
    }
  } else {
    for (const candidate of detection.PROOT_FILES) {
      const dir = candidate.slice(0, candidate.lastIndexOf('/'))
      if (!dir) {
        continue
      }
      const listing = remoteDirListing(options, serial, dir)
      const assets = pickProotAssets(listing)
      if (assets) {
        prootDir = dir
        prootAssets = assets
        break
      }
    }
    if (!prootDir || !prootAssets) {
      throw new Error(
        `No PRoot assets (libproot*.so + loader) found under ${filesBase}. ` +
          `Found candidates: ${detection.PROOT_FILES.join(', ') || 'none'}. Pass --proot-dir <app-private dir>.`
      )
    }
  }
  if (!rootfs) {
    rootfs = findRootfsFromDebianVersion(detection.ROOTFS_FILES)
    if (!rootfs) {
      throw new Error(
        `No Debian glibc rootfs (etc/debian_version) found under ${filesBase}. Pass --rootfs <app-private rootfs dir>.`
      )
    }
  }
  assertSafeToken('rootfs', rootfs)
  const bashCheck = readRemote(options, serial, `test -x ${rootfs}/bin/bash`)
  hostChecks.push({
    id: 'rootfs_bash',
    label: 'Debian glibc rootfs 含可执行 /bin/bash',
    ok: bashCheck.ok,
    detail: bashCheck.ok ? rootfs : `missing ${rootfs}/bin/bash`
  })
  if (!bashCheck.ok) {
    throw new Error(`Rootfs ${rootfs} has no executable /bin/bash`)
  }
  deviceInfo.rootfs = rootfs
  deviceInfo.prootDir = prootDir
  deviceInfo.prootAssets = prootAssets
  const uptimeResult = adb(serial, ['exec-out', 'cat', '/proc/uptime'], { timeout: 15000 })
  const uptimeSec = Number.parseFloat((uptimeResult.stdout ?? '').trim().split(/\s+/)[0])
  if (!Number.isFinite(uptimeSec) || uptimeSec < 0) {
    throw new Error(`Cannot read /proc/uptime from the device (${uptimeResult.stderr || uptimeResult.error?.message || 'no output'})`)
  }
  const btime = Math.floor(Date.now() / 1000 - uptimeSec)
  deviceInfo.btime = btime
  const runnerScript = buildRunnerScript({
    workDir,
    rootfs,
    prootDir,
    prootAssets,
    btime,
    coldRuns: options.coldRuns,
    maxIdlePssMb: options.maxIdlePssMb
  })
  const runnerFlagsOk =
    runnerScript.includes('--kill-on-exit') &&
    runnerScript.includes('--link2symlink') &&
    runnerScript.includes('-0 -r') &&
    runnerScript.includes('synthetic-proc-stat:/proc/stat') &&
    runnerScript.includes('-b /dev -b /proc -b /sys -b /system')
  hostChecks.push({
    id: 'proot_args',
    label: 'PRoot 参数含 --kill-on-exit/--link2symlink/-0 与合成 /proc/stat',
    ok: runnerFlagsOk,
    detail: `link2symlink=${runnerScript.includes('--link2symlink')} proc_stat_bind=${runnerScript.includes('synthetic-proc-stat:/proc/stat')}`
  })
  uploadRemoteFile(options, serial, workDir, 'package.tar.gz', readFileSync(artifactPath), {
    timeout: 300000
  })
  const wcResult = readRemote(options, serial, `wc -c ${workDir}/package.tar.gz`)
  const uploadedBytes = Number.parseInt((wcResult.stdout.split(/\s+/)[0] ?? '').trim(), 10)
  hostChecks.push({
    id: 'package_upload',
    label: '制品完整上传到 app 私有目录',
    ok: uploadedBytes === artifactInfo.sizeBytes,
    detail: `${uploadedBytes} / ${artifactInfo.sizeBytes} bytes`
  })
  if (uploadedBytes !== artifactInfo.sizeBytes) {
    throw new Error(`Uploaded package size ${uploadedBytes} != ${artifactInfo.sizeBytes}`)
  }
  uploadRemoteFile(options, serial, workDir, 'guest-probe.sh', readFileSync(GUEST_PROBE_PATH), {
    timeout: 30000
  })
  uploadRemoteFile(
    options,
    serial,
    workDir,
    'synthetic-proc-stat',
    renderSyntheticProcStat(btime),
    { timeout: 30000 }
  )
  uploadRemoteFile(options, serial, workDir, 'runner.sh', runnerScript, { timeout: 30000 })
  const runResult = adb(serial, ['exec-out', deviceCommand(options, `sh ${workDir}/runner.sh`)], {
    timeout: options.timeoutSec * 1000,
    maxBuffer: 64 * 1024 * 1024
  })
  const rawOutput = `${runResult.stdout ?? ''}${runResult.stderr ? `\n[stderr]\n${runResult.stderr}` : ''}`
  const timedOut = Boolean(runResult.error && runResult.error.code === 'ETIMEDOUT')
  const parsed = parseSmokeOutput(rawOutput)
  hostChecks.push({
    id: 'device_run',
    label: '真机探针执行完成（ORCAM_SMOKE_DONE）',
    ok: !timedOut && !runResult.error && runResult.status === 0 && rawOutput.includes('ORCAM_SMOKE_DONE'),
    detail: `status=${runResult.status ?? 'none'} timedOut=${timedOut} done=${rawOutput.includes('ORCAM_SMOKE_DONE')}${parsed.fatal.length ? ` fatal=${parsed.fatal.join(';')}` : ''}`
  })
  try {
    deviceExec(options, serial, `rm -f ${workDir}/package.tar.gz`, { timeout: 30000 })
    deviceExec(options, serial, `rm -rf ${workDir}/pkg ${workDir}/proot-tmp`, { timeout: 30000 })
    deviceExec(options, serial, `rm -rf ${rootfs}/mnt/orcam-smoke-work`, { timeout: 30000 })
  } catch {}
  const adaptationsOk = ADAPTATION_DEFINITIONS.every(
    (definition) => parsed.adaptations.get(definition.id)?.status === 'PASS'
  )
  const gatesOk = GATE_DEFINITIONS.every(
    (definition) => parsed.gates.get(definition.id)?.status === 'PASS'
  )
  const hostOk = hostChecks.every((check) => check.ok)
  const verdict = hostOk && adaptationsOk && gatesOk && parsed.fatal.length === 0 ? 'PASS' : 'FAIL'
  const blockedReason = timedOut
    ? `真机探针超过 ${options.timeoutSec}s 超时`
    : parsed.fatal.length > 0
      ? parsed.fatal.join('; ')
      : null
  const reportPath = resolve(options.report)
  mkdirSync(dirname(reportPath), { recursive: true })
  writeFileSync(
    reportPath,
    renderReport({
      timestamp,
      options,
      device: deviceInfo,
      artifact: artifactInfo,
      hostChecks,
      adaptations: parsed.adaptations,
      gates: parsed.gates,
      metrics: parsed.metrics,
      verdict,
      blockedReason,
      rawOutput,
      runnerScript
    })
  )
  console.log(`[orcam-packaging] ARM64 device smoke verdict: ${verdict}`)
  for (const definition of ADAPTATION_DEFINITIONS) {
    console.log(`  adapt ${definition.id}: ${parsed.adaptations.get(definition.id)?.status ?? 'MISSING'}`)
  }
  for (const definition of GATE_DEFINITIONS) {
    console.log(`  gate  ${definition.id}: ${parsed.gates.get(definition.id)?.status ?? 'MISSING'}`)
  }
  console.log(`[orcam-packaging] report: ${reportPath}`)
  if (verdict !== 'PASS') {
    process.exitCode = 1
  }
}

function writeBlockedReport(options, timestamp, device, artifact, error) {
  const reportPath = resolve(options.report)
  mkdirSync(dirname(reportPath), { recursive: true })
  const message = error instanceof Error ? error.message : String(error)
  writeFileSync(
    reportPath,
    renderReport({
      timestamp,
      options,
      device,
      artifact,
      hostChecks: [{ id: 'blocked', label: '冒烟执行', ok: false, detail: message }],
      adaptations: new Map(),
      gates: new Map(),
      metrics: [],
      verdict: 'FAIL',
      blockedReason: message,
      rawOutput: '',
      runnerScript: ''
    })
  )
  return reportPath
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2))
  if (options.help) {
    console.log(usage())
    return
  }
  let device
  try {
    device = chooseDevice(options.serial)
  } catch (error) {
    console.error(`[orcam-packaging] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
    return
  }
  if (!device) {
    console.error('[orcam-packaging] No online adb device found (see `adb devices -l`).')
    console.error('Connect an arm64-v8a Android phone, enable USB debugging and authorize this host, then rerun:')
    console.error(`  node scripts/orcam-packaging/arm64-device-smoke.mjs --package ${options.packagePath}`)
    process.exitCode = 2
    return
  }
  const timestamp = new Date().toISOString()
  try {
    await runSmoke(options, device.serial, timestamp)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`[orcam-packaging] FAIL: ${message}`)
    try {
      const reportPath = writeBlockedReport(options, timestamp, { serial: device.serial }, null, error)
      console.error(`[orcam-packaging] report: ${reportPath}`)
    } catch {}
    process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main()
}


