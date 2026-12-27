import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildRunnerScript,
  parseSmokeOutput,
  renderReport
} from '../arm64-device-smoke.mjs'

test('buildRunnerScript wires the three mandatory host adaptations', () => {
  const script = buildRunnerScript({
    workDir: '/data/user/0/com.movn.orcam/files/orcam-orcad-smoke',
    rootfs: '/data/user/0/com.movn.orcam/files/rootfs/debian',
    prootDir: '/data/user/0/com.movn.orcam/files/runtime/proot',
    prootAssets: { main: 'libproot.so', loader: 'libproot_loader.so', loader32: 'libproot_loader32.so' },
    btime: 1798348800,
    coldRuns: 5,
    maxIdlePssMb: 1024
  })
  assert.match(script, /--kill-on-exit --link2symlink -0 -r "\$ROOTFS"/)
  assert.match(script, /-b "\$WORK\/synthetic-proc-stat:\/proc\/stat"/)
  assert.match(script, /for d in data-cold data-wal data-cli data-mem; do/)
  assert.match(script, /: > "\$ROOTFS\/tmp\/orcam-smoke\/\$d\/agent-session-domain\.db"/)
  assert.match(script, /chmod 600/)
  assert.match(script, /SMOKE_OUTER_UID="\$OUTER_UID"/)
  assert.match(script, /EXPECTED_BTIME='1798348800'/)
  assert.match(script, /COLD_RUNS='5'/)
  assert.match(script, /MAX_IDLE_PSS_MB='1024'/)
  assert.match(script, /PROOT_LOADER_32=/)
})

test('parseSmokeOutput extracts adaptation, gate and fatal markers', () => {
  const parsed = parseSmokeOutput(
    [
      'noise',
      'ORCAM_SMOKE_ADAPT precreate_journal_db PASS path=/tmp/db regular=yes',
      'ORCAM_SMOKE_ADAPT synthetic_proc_stat PASS btime=123 expected=123',
      'ORCAM_SMOKE_GATE cold_start PASS runs=5 total_p50_ms=3970',
      'ORCAM_SMOKE_METRIC cold_start run=1 ready_ms=3444',
      'ORCAM_SMOKE_FATAL tar_extract_failed',
      ''
    ].join('\r\n')
  )
  assert.equal(parsed.adaptations.get('precreate_journal_db').status, 'PASS')
  assert.equal(parsed.adaptations.get('precreate_journal_db').detail, 'path=/tmp/db regular=yes')
  assert.equal(parsed.gates.get('cold_start').status, 'PASS')
  assert.equal(parsed.metrics[0].detail, 'run=1 ready_ms=3444')
  assert.deepEqual(parsed.fatal, ['tar_extract_failed'])
})

test('renderReport produces a markdown acceptance sheet with verdict and evidence', () => {
  const parsed = parseSmokeOutput(
    [
      'ORCAM_SMOKE_ADAPT precreate_journal_db PASS regular=yes',
      'ORCAM_SMOKE_ADAPT synthetic_proc_stat PASS btime=123',
      'ORCAM_SMOKE_ADAPT app_uid_proot PASS outer_uid=10123',
      'ORCAM_SMOKE_GATE cold_start PASS runs=5 total_p50_ms=3970',
      'ORCAM_SMOKE_GATE sqlite_wal_kill9 PASS integrity=ok alive_after_kill=no',
      'ORCAM_SMOKE_GATE pty_resize_winch PASS sigwinch=true',
      'ORCAM_SMOKE_GATE watcher PASS create_a=true',
      'ORCAM_SMOKE_GATE cli_worktree_mailbox PASS inbox_messages=2',
      'ORCAM_SMOKE_GATE pss_memory PASS pss_mib=640'
    ].join('\n')
  )
  const report = renderReport({
    timestamp: '2026-12-27T00:00:00.000Z',
    options: {
      appUidMode: 'run-as',
      appPackage: 'com.movn.orcam',
      packagePath: '.local/artifacts/orcam-orcad-linux-arm64-glibc.tar.gz'
    },
    device: {
      serial: 'emulator-5554',
      model: 'Pixel',
      manufacturer: 'Google',
      android: '16',
      sdk: '36',
      abi: 'arm64-v8a',
      abilist: 'arm64-v8a,armeabi-v7a',
      uname: 'aarch64',
      outerUid: 10123,
      workDir: '/data/user/0/com.movn.orcam/files/orcam-orcad-smoke',
      rootfs: '/data/user/0/com.movn.orcam/files/rootfs/debian',
      prootDir: '/data/user/0/com.movn.orcam/files/runtime/proot',
      prootAssets: { main: 'libproot.so', loader: 'libproot_loader.so' },
      btime: 123
    },
    artifact: {
      path: 'pkg.tar.gz',
      sha256: 'f'.repeat(64),
      sizeBytes: 71120485,
      elfOk: true,
      highestGlibc: '2.28',
      maxGlibc: '2.28'
    },
    hostChecks: [{ id: 'abi', label: '设备 ABI', ok: true, detail: 'arm64-v8a' }],
    adaptations: parsed.adaptations,
    gates: parsed.gates,
    metrics: parsed.metrics,
    verdict: 'PASS',
    blockedReason: null,
    rawOutput: 'ORCAM_SMOKE_DONE',
    runnerScript: '#!/system/bin/sh\necho ok'
  })
  assert.match(report, /^# Orca-M orcaD ARM64 真机冒烟验收单/m)
  assert.match(report, /结论：\*\*PASS\*\*/)
  assert.match(report, /宿主适配三件套/)
  assert.match(report, /核心门禁 6 项/)
  assert.match(report, /冷启/)
  assert.match(report, /ORCAM_SMOKE_DONE/)
})
