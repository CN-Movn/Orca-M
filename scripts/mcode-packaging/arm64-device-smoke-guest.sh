#!/bin/bash
# MCode orcaD ARM64 device smoke guest probe. Runs inside the PRoot Debian glibc rootfs.
set -u

ORCA_PKG="${ORCA_PKG:-/opt/mcode-orca}"
SMOKE_DIR="${SMOKE_DIR:-/tmp/mcode-smoke}"
COLD_RUNS="${COLD_RUNS:-5}"
MAX_IDLE_PSS_MB="${MAX_IDLE_PSS_MB:-1024}"
EXPECTED_BTIME="${EXPECTED_BTIME:-}"
SMOKE_OUTER_UID="${SMOKE_OUTER_UID:-}"
SMOKE_PROOT_HAS_LINK2SYMLINK="${SMOKE_PROOT_HAS_LINK2SYMLINK:-0}"
SMOKE_PROOT_HAS_PROC_STAT_BIND="${SMOKE_PROOT_HAS_PROC_STAT_BIND:-0}"

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
export HOME=/root TMPDIR=/tmp
mkdir -p "$SMOKE_DIR"

WORK_GUEST="${WORK_GUEST:-/mnt/mcode-smoke-work}"
if [ -f "$WORK_GUEST/package.tar.gz" ]; then
  rm -rf "$WORK_GUEST/pkg"
  mkdir -p "$WORK_GUEST/pkg"
  if ! tar -xzf "$WORK_GUEST/package.tar.gz" -C "$WORK_GUEST/pkg"; then
    echo "MCODE_SMOKE_GATE setup FAIL tar_extract_failed"
    echo "MCODE_SMOKE_DONE"
    exit 1
  fi
  ORCA_PKG="$WORK_GUEST/pkg"
fi

NODE_BIN="$(find "$ORCA_PKG/runtimes" -type f -path '*/bin/node' 2>/dev/null | head -n 1)"
ORCAD="$ORCA_PKG/orcad/orcad.js"
CLI_ENTRY="$ORCA_PKG/orcad/out/cli/index.js"

if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ] || [ ! -f "$ORCAD" ] || [ ! -f "$CLI_ENTRY" ]; then
  echo "MCODE_SMOKE_GATE setup FAIL missing=node_or_orcad_or_exec"
  echo "MCODE_SMOKE_DONE"
  exit 1
fi

echo "MCODE_SMOKE_METRIC setup node=$("$NODE_BIN" --version 2>&1 | tr -d '\r') orcad=$("$NODE_BIN" "$ORCAD" --version 2>&1 | tr -d '\r' | head -n 1) package_dir=$ORCA_PKG"

cat > "$SMOKE_DIR/jget.cjs" <<'EOF'
const fs = require('fs')
const [file, path] = process.argv.slice(2)
let value
try {
  value = JSON.parse(fs.readFileSync(file, 'utf8'))
} catch {
  process.exit(1)
}
for (const key of path.split('.')) {
  if (value == null) break
  value = value[key]
}
if (value === undefined || value === null) process.exit(1)
process.stdout.write(typeof value === 'string' ? value : String(value))
EOF

cat > "$SMOKE_DIR/status_check.cjs" <<'EOF'
const fs = require('fs')
let json
try {
  json = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
} catch {
  process.stdout.write('0 0 invalid')
  process.exit(0)
}
const root = json.result ?? json
const reachable = root.reachable ?? root.runtime?.reachable ?? root.connection?.reachable
const state = root.connectionState ?? root.runtime?.state ?? ''
const ok = json.ok !== false && (reachable === true || state === 'ready' || state === 'connected')
process.stdout.write(`${ok ? 1 : 0} ${reachable === true ? 1 : 0} ${state || 'unknown'}`)
EOF

cat > "$SMOKE_DIR/db_counts.cjs" <<'EOF'
const { DatabaseSync } = require('node:sqlite')
const path = process.argv[2]
const tables = ['runs', 'tasks', 'dispatch_contexts', 'messages', 'deliveries']
try {
  const db = new DatabaseSync(path, { readOnly: true })
  const parts = []
  for (const table of tables) {
    try {
      const row = db.prepare(`select count(*) as c from ${table}`).get()
      parts.push(`${table}=${row.c}`)
    } catch {
      parts.push(`${table}=ERR`)
    }
  }
  db.close()
  process.stdout.write(parts.join(' '))
} catch (error) {
  process.stdout.write(`ERROR=${String(error && error.message ? error.message : error).replace(/\s+/g, '_')}`)
}
EOF

cat > "$SMOKE_DIR/integrity.cjs" <<'EOF'
const { DatabaseSync } = require('node:sqlite')
const path = process.argv[2]
try {
  const db = new DatabaseSync(path, { readOnly: true })
  const rows = db.prepare('PRAGMA integrity_check').all()
  db.close()
  const values = rows.map((row) => String(Object.values(row)[0]))
  process.stdout.write(values.join(','))
  if (values.length !== 1 || values[0] !== 'ok') process.exit(1)
} catch (error) {
  process.stdout.write(`ERROR:${String(error && error.message ? error.message : error).replace(/\s+/g, '_')}`)
  process.exit(1)
}
EOF

cat > "$SMOKE_DIR/stats.cjs" <<'EOF'
const fs = require('fs')
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => line.split(/\s+/).map(Number))
const percentile = (values, p) => {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index]
}
const col = (i) => rows.map((row) => row[i] ?? 0)
const total = col(0)
const ready = col(1)
const cli = col(2)
const out = {
  runs: rows.length,
  total_p50: percentile(total, 50),
  total_p95: percentile(total, 95),
  total_max: Math.max(0, ...total),
  ready_p50: percentile(ready, 50),
  ready_p95: percentile(ready, 95),
  cli_p50: percentile(cli, 50),
  cli_p95: percentile(cli, 95)
}
process.stdout.write(Object.entries(out).map(([k, v]) => `${k}=${v}`).join(' '))
EOF

cat > "$SMOKE_DIR/pty_probe.cjs" <<'EOF'
const fs = require('fs')
const path = require('path')
const pty = require(path.join(process.env.ORCA_PKG, 'orcad/node_modules/node-pty'))
const childScript = "trap 'echo GOT_WINCH' WINCH; echo SHELL_PID=$$; stty size; sleep 300 & echo SLEEP_PID=$!; wait"
const child = pty.spawn('/bin/bash', ['-c', childScript], {
  name: 'xterm-color',
  cols: 80,
  rows: 24,
  cwd: '/tmp',
  env: process.env
})
let output = ''
let sleepPid = null
let resized = false
child.onData((data) => {
  output += data
  const match = /SLEEP_PID=(\d+)/.exec(output)
  if (match) sleepPid = match[1]
})
setTimeout(() => {
  resized = true
  child.resize(120, 40)
}, 900)
setTimeout(() => child.write('stty size\n'), 1600)
setTimeout(() => {
  const hasInitial = /(^|[\r\n])24 80\s*[\r\n]/.test(output)
  const hasResized = /(^|[\r\n])40 120\s*[\r\n]/.test(output)
  const hasWinch = output.includes('GOT_WINCH')
  const loaded = typeof pty.spawn === 'function' && typeof child.resize === 'function'
  child.kill()
  setTimeout(() => {
    let childAlive = false
    if (sleepPid) {
      try {
        fs.statSync(`/proc/${sleepPid}`)
        childAlive = true
      } catch {}
    }
    console.log(`PTY_LOADED=${loaded}`)
    console.log(`PTY_RESIZE_CALLED=${resized}`)
    console.log(`PTY_INITIAL_80x24=${hasInitial}`)
    console.log(`PTY_RESIZED_120x40=${hasResized}`)
    console.log(`PTY_WINCH=${hasWinch}`)
    console.log(`PTY_CHILD_KILLED=${!childAlive}`)
    console.log('PTY_PROBE_DONE')
    process.exit(0)
  }, 900)
}, 3800)
setTimeout(() => {
  console.log('PTY_TIMEOUT=true')
  process.exit(2)
}, 12000)
EOF

cat > "$SMOKE_DIR/watcher_probe.cjs" <<'EOF'
const fs = require('fs')
const path = require('path')
const watcher = require(path.join(process.env.ORCA_PKG, 'orcad/node_modules/@parcel/watcher'))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
;(async () => {
  const dir = '/tmp/mcode-smoke-watchprobe'
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  const events = []
  let subscribed = false
  const sub = await watcher.subscribe(dir, (err, list) => {
    if (err) {
      events.push(`error:${err.message}`)
      return
    }
    for (const event of list) {
      events.push(`${event.type}:${path.basename(event.path)}`)
    }
  })
  subscribed = true
  await sleep(500)
  fs.writeFileSync(path.join(dir, 'a.txt'), 'one')
  await sleep(600)
  fs.writeFileSync(path.join(dir, 'a.txt'), 'two')
  await sleep(600)
  fs.renameSync(path.join(dir, 'a.txt'), path.join(dir, 'b.txt'))
  await sleep(600)
  fs.unlinkSync(path.join(dir, 'b.txt'))
  await sleep(1000)
  const has = (name) => events.includes(name)
  console.log(`WATCHER_LOADED=${typeof watcher.subscribe === 'function'}`)
  console.log(`WATCHER_SUBSCRIBED=${subscribed}`)
  console.log(`WATCHER_CREATE_A=${has('create:a.txt')}`)
  console.log(`WATCHER_UPDATE_A=${has('update:a.txt')}`)
  console.log(`WATCHER_CREATE_B=${has('create:b.txt')}`)
  console.log(`WATCHER_DELETE_B=${has('delete:b.txt')}`)
  console.log(`WATCHER_EVENTS=${events.join(',')}`)
  if (typeof sub.unsubscribe === 'function') {
    await sub.unsubscribe()
  } else if (typeof sub.close === 'function') {
    await sub.close()
  }
  console.log('WATCHER_PROBE_DONE')
  process.exit(0)
})().catch((error) => {
  console.log(`WATCHER_FATAL=${String(error && error.stack ? error.stack : error).replace(/\s+/g, ' ')}`)
  process.exit(1)
})
EOF

cat > "$SMOKE_DIR/memtree.cjs" <<'EOF'
const fs = require('fs')
const rootPid = Number(process.argv[2] || 0)
const procs = []
for (const name of fs.readdirSync('/proc')) {
  if (!/^\d+$/.test(name)) continue
  const pid = Number(name)
  let stat
  let cmd = ''
  try {
    stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8')
  } catch {
    continue
  }
  try {
    cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ').trim()
  } catch {}
  const rest = stat.slice(stat.lastIndexOf(') ') + 2).split(' ')
  const comm = stat.slice(stat.indexOf('(') + 1, stat.lastIndexOf(')'))
  const ppid = Number(rest[1])
  let rss = 0
  let pss = 0
  let privateDirty = 0
  try {
    const rollup = fs.readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8')
    const get = (key) => Number((new RegExp(`^${key}:\\s+(\\d+)`, 'm').exec(rollup) || [])[1] || 0)
    rss = get('Rss')
    pss = get('Pss')
    privateDirty = get('Private_Dirty')
  } catch {}
  procs.push({ pid, ppid, comm, cmd, rss, pss, privateDirty })
}
const children = new Map()
for (const proc of procs) {
  if (!children.has(proc.ppid)) children.set(proc.ppid, [])
  children.get(proc.ppid).push(proc.pid)
}
const tree = new Set()
const addTree = (pid) => {
  if (tree.has(pid)) return
  tree.add(pid)
  for (const childPid of children.get(pid) || []) addTree(childPid)
}
if (rootPid) addTree(rootPid)
const treeList = procs.filter((proc) => tree.has(proc.pid))
const sum = (key) => treeList.reduce((total, proc) => total + proc[key], 0)
console.log(
  `MEMTREE root=${rootPid} treeCount=${treeList.length} treePSS_KB=${sum('pss')} treeRSS_KB=${sum('rss')} treePrivDirty_KB=${sum('privateDirty')}`
)
for (const proc of treeList.sort((a, b) => b.pss - a.pss)) {
  console.log(`  PROC ${proc.pid} ppid=${proc.ppid} comm=${proc.comm} pss=${proc.pss} rss=${proc.rss} cmd=${proc.cmd.slice(0, 120)}`)
}
EOF

emit_adapt() {
  echo "MCODE_SMOKE_ADAPT $1 $2 ${3:-}"
}
emit_gate() {
  echo "MCODE_SMOKE_GATE $1 $2 ${3:-}"
}
emit_metric() {
  echo "MCODE_SMOKE_METRIC $1 ${2:-}"
}

set_data_env() {
  export ORCA_USER_DATA="$1"
  export ORCA_USER_DATA_PATH="$1"
}
run_cli() {
  ORCA_USER_DATA="$ORCA_USER_DATA" ORCA_USER_DATA_PATH="$ORCA_USER_DATA_PATH" "$NODE_BIN" "$CLI_ENTRY" "$@"
}
ORCAD_PID=""
cleanup_stragglers() {
  local p c
  for p in /proc/[0-9]*; do
    c="$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null)" || continue
    case "$c" in
      *"$ORCA_PKG/orcad/"*) kill -KILL "${p##*/}" 2>/dev/null || true ;;
    esac
  done
  sleep 0.2
}
start_orcad() {
  local logbase="$1" data="$2"
  rm -f "$logbase.ready" "$logbase.err"
  set_data_env "$data"
  "$NODE_BIN" "$ORCAD" --json --no-pairing --bind 127.0.0.1 --port 0 >"$logbase.ready" 2>"$logbase.err" &
  ORCAD_PID=$!
  local i=0
  while [ "$i" -lt 1200 ]; do
    if grep -q '"boundEndpoint"' "$logbase.ready" 2>/dev/null; then
      return 0
    fi
    if ! kill -0 "$ORCAD_PID" 2>/dev/null; then
      return 1
    fi
    sleep 0.05
    i=$((i + 1))
  done
  return 1
}
stop_orcad() {
  local pid="${ORCAD_PID:-}"
  if [ -z "$pid" ]; then
    return 0
  fi
  kill -TERM "$pid" 2>/dev/null || true
  local i=0
  while [ "$i" -lt 30 ]; do
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.1
    i=$((i + 1))
  done
  kill -KILL "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
  ORCAD_PID=""
  cleanup_stragglers
}

# --- Host adaptation checks (three mandatory prerequisites) ---
DB_COLD="$SMOKE_DIR/data-cold/agent-session-domain.db"
if [ -f "$DB_COLD" ] && [ ! -L "$DB_COLD" ]; then
  emit_adapt precreate_journal_db PASS "path=$DB_COLD regular=yes"
else
  emit_adapt precreate_journal_db FAIL "path=$DB_COLD regular_or_missing=no"
fi

BTIME_LINE="$(grep -E '^btime [0-9]+$' /proc/stat 2>/dev/null | head -n 1)"
BTIME_VALUE="${BTIME_LINE#btime }"
if [ -n "$BTIME_VALUE" ] && { [ -z "$EXPECTED_BTIME" ] || [ "$BTIME_VALUE" = "$EXPECTED_BTIME" ]; }; then
  emit_adapt synthetic_proc_stat PASS "btime=$BTIME_VALUE expected=${EXPECTED_BTIME:-stable}"
else
  emit_adapt synthetic_proc_stat FAIL "btime=${BTIME_VALUE:-missing} expected=${EXPECTED_BTIME:-stable}"
fi

OUTER_UID_OK=0
case "$SMOKE_OUTER_UID" in
  ''|*[!0-9]*) OUTER_UID_OK=0 ;;
  *)
    if [ "$SMOKE_OUTER_UID" -ge 10000 ]; then
      OUTER_UID_OK=1
    fi
    ;;
esac
if [ "$OUTER_UID_OK" = "1" ] && [ "$SMOKE_PROOT_HAS_LINK2SYMLINK" = "1" ] && [ "$SMOKE_PROOT_HAS_PROC_STAT_BIND" = "1" ]; then
  emit_adapt app_uid_proot PASS "outer_uid=$SMOKE_OUTER_UID link2symlink=yes proc_stat_bind=yes"
else
  emit_adapt app_uid_proot FAIL "outer_uid=${SMOKE_OUTER_UID:-unknown} link2symlink=$SMOKE_PROOT_HAS_LINK2SYMLINK proc_stat_bind=$SMOKE_PROOT_HAS_PROC_STAT_BIND"
fi

# --- Gate 1: cold start ---
echo "=== GATE 1: cold_start ==="
COLD_DATA="$SMOKE_DIR/data-cold"
COLD_TOTALS="$SMOKE_DIR/cold-totals.txt"
: > "$COLD_TOTALS"
COLD_OK=1
COLD_RUNS_DONE=0
for i in $(seq 1 "$COLD_RUNS"); do
  T0=$(date +%s%N)
  if ! start_orcad "$SMOKE_DIR/cold-$i" "$COLD_DATA"; then
    COLD_OK=0
    echo "cold run $i failed to become ready"
    tail -n 20 "$SMOKE_DIR/cold-$i.err" 2>/dev/null || true
    ORCAD_PID=""
    break
  fi
  T_READY=$(date +%s%N)
  run_cli status --json > "$SMOKE_DIR/cold-status-$i.json" 2> "$SMOKE_DIR/cold-status-$i.err" || true
  T_CLI=$(date +%s%N)
  STATUS_LINE="$("$NODE_BIN" "$SMOKE_DIR/status_check.cjs" "$SMOKE_DIR/cold-status-$i.json" 2>/dev/null || echo '0 0 invalid')"
  set -- $STATUS_LINE
  OK_FLAG="${1:-0}"
  REACHABLE="${2:-0}"
  STATE="${3:-unknown}"
  READY_MS=$(( (T_READY - T0) / 1000000 ))
  CLI_MS=$(( (T_CLI - T_READY) / 1000000 ))
  TOTAL_MS=$(( (T_CLI - T0) / 1000000 ))
  ALIVE="no"
  kill -0 "$ORCAD_PID" 2>/dev/null && ALIVE="yes"
  echo "MCODE_SMOKE_METRIC cold_start run=$i ready_ms=$READY_MS cli_ms=$CLI_MS total_ms=$TOTAL_MS reachable=$REACHABLE state=$STATE alive=$ALIVE"
  echo "$TOTAL_MS $READY_MS $CLI_MS" >> "$COLD_TOTALS"
  COLD_RUNS_DONE=$((COLD_RUNS_DONE + 1))
  if [ "$OK_FLAG" != "1" ] || [ "$REACHABLE" != "1" ] || [ "$ALIVE" != "yes" ]; then
    COLD_OK=0
  fi
  stop_orcad
done
COLD_DB_REGULAR="no"
if [ -f "$DB_COLD" ] && [ ! -L "$DB_COLD" ]; then
  COLD_DB_REGULAR="yes"
else
  COLD_OK=0
fi
COLD_STATS="$("$NODE_BIN" "$SMOKE_DIR/stats.cjs" "$COLD_TOTALS" 2>/dev/null || echo 'runs=0 total_p50=0 total_p95=0 total_max=0 ready_p50=0 ready_p95=0 cli_p50=0 cli_p95=0')"
stat_val() {
  echo "$COLD_STATS" | tr ' ' '\n' | sed -n "s/^$1=//p"
}
if [ "$COLD_OK" = "1" ]; then
  emit_gate cold_start PASS "runs=$COLD_RUNS_DONE total_p50_ms=$(stat_val total_p50) total_p95_ms=$(stat_val total_p95) total_max_ms=$(stat_val total_max) ready_p50_ms=$(stat_val ready_p50) cli_p50_ms=$(stat_val cli_p50) db_regular=$COLD_DB_REGULAR"
else
  emit_gate cold_start FAIL "runs=$COLD_RUNS_DONE total_p50_ms=$(stat_val total_p50) total_p95_ms=$(stat_val total_p95) total_max_ms=$(stat_val total_max) db_regular=$COLD_DB_REGULAR"
fi

# --- Gate 2: SQLite WAL kill -9 recovery ---
echo "=== GATE 2: sqlite_wal_kill9 ==="
WAL_DATA="$SMOKE_DIR/data-wal"
WAL_REPO="$SMOKE_DIR/repo-wal"
WAL_OK=1
WAL_REASON=""
rm -rf "$WAL_REPO" "$SMOKE_DIR/walcheck"
mkdir -p "$WAL_REPO"
(
  cd "$WAL_REPO" || exit 1
  git init -b main >/dev/null 2>&1 || exit 1
  git config user.email smoke@local
  git config user.name Smoke
  echo hello > README.md
  git add README.md
  git commit -m init >/dev/null 2>&1 || exit 1
)
WAL_SETUP_OK=1
if ! start_orcad "$SMOKE_DIR/wal-1" "$WAL_DATA"; then
  WAL_SETUP_OK=0
  WAL_REASON="start_failed"
  ORCAD_PID=""
fi
RUN=""
TASK=""
T1=""
T2=""
WAL_COUNTS_BEFORE="none"
WAL_COUNTS_AFTER="none"
WAL_INBOX_BEFORE=0
WAL_INBOX_AFTER=0
WAL_INTEGRITY="skipped"
WAL_PROFILE_INTEGRITY="skipped"
WAL_BYTES=0
ALIVE_AFTER_KILL="unknown"
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli repo add --path "$WAL_REPO" --kind git --json > "$SMOKE_DIR/wal-repo-add.json" 2>&1 || true
  if [ "$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-repo-add.json" ok 2>/dev/null || echo false)" != "true" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="repo_add_failed"
  fi
fi
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli worktree create --name smoke-wt-keep --repo "path:$WAL_REPO" --branch smoke-wt-keep-branch --base-branch main --json > "$SMOKE_DIR/wal-wt.json" 2>&1 || true
  WT_ID="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-wt.json" result.worktree.id 2>/dev/null || true)"
  if [ -z "$WT_ID" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="worktree_create_failed"
  fi
fi
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli terminal create --worktree "path:$WAL_REPO" --title t1 --command "sleep 600" --keep-open --json > "$SMOKE_DIR/wal-t1.json" 2>&1 || true
  run_cli terminal create --worktree "path:$WAL_REPO" --title t2 --command "sleep 600" --keep-open --json > "$SMOKE_DIR/wal-t2.json" 2>&1 || true
  T1="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-t1.json" result.terminal.handle 2>/dev/null || true)"
  T2="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-t2.json" result.terminal.handle 2>/dev/null || true)"
  if [ -z "$T1" ] || [ -z "$T2" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="terminal_create_failed"
  fi
fi
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli orchestration run-create --objective "mcode arm64 smoke wal" --from "$T1" --json > "$SMOKE_DIR/wal-run.json" 2>&1 || true
  RUN="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-run.json" result.runId 2>/dev/null || "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-run.json" result.run.id 2>/dev/null || true)"
  if [ -z "$RUN" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="run_create_failed"
  fi
fi
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli orchestration task-create --spec "smoke wal task" --task-title "Smoke WAL Task" --run "$RUN" --from "$T1" --json > "$SMOKE_DIR/wal-task.json" 2>&1 || true
  TASK="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-task.json" result.taskId 2>/dev/null || "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-task.json" result.task.id 2>/dev/null || true)"
  if [ -n "$TASK" ]; then
    TASK_STATUS="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-task.json" result.status 2>/dev/null || "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-task.json" result.task.status 2>/dev/null || true)"
    if [ "$TASK_STATUS" != "ready" ]; then
      run_cli orchestration task-update --id "$TASK" --status ready --from "$T1" --run "$RUN" --json >/dev/null 2>&1 || true
    fi
  else
    WAL_SETUP_OK=0
    WAL_REASON="task_create_failed"
  fi
fi
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli orchestration dispatch --task "$TASK" --to "$T2" --from "$T1" --run "$RUN" --json > "$SMOKE_DIR/wal-dispatch.json" 2>&1 || true
  DISPATCH="$( "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-dispatch.json" result.dispatchId 2>/dev/null || "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-dispatch.json" result.dispatch.id 2>/dev/null || true)"
  if [ -z "$DISPATCH" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="dispatch_failed"
  fi
fi
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli orchestration send --from "$T1" --to "run:$RUN" --type status --subject "smoke wal" --body "hello mcode wal mailbox" --run "$RUN" --json > "$SMOKE_DIR/wal-send1.json" 2>&1 || true
  run_cli orchestration send --from "$T1" --to "$T2" --type status --subject "smoke t2" --body "hello mcode t2 mailbox" --json > "$SMOKE_DIR/wal-send2.json" 2>&1 || true
  SEND1_OK="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-send1.json" ok 2>/dev/null || echo false)"
  SEND2_OK="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-send2.json" ok 2>/dev/null || echo false)"
  if [ "$SEND1_OK" != "true" ] || [ "$SEND2_OK" != "true" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="mailbox_send_failed"
  fi
fi
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli orchestration inbox --run "$RUN" --full --json > "$SMOKE_DIR/wal-inbox-before.json" 2>&1 || true
  WAL_INBOX_BEFORE="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-inbox-before.json" result.messages.length 2>/dev/null || echo 0)"
  WAL_COUNTS_BEFORE="$("$NODE_BIN" "$SMOKE_DIR/db_counts.cjs" "$WAL_DATA/orchestration.db" 2>/dev/null || echo none)"
  [ -f "$WAL_DATA/orchestration.db-wal" ] && WAL_BYTES=$(stat -c %s "$WAL_DATA/orchestration.db-wal" 2>/dev/null || echo 0)
  kill -9 "$ORCAD_PID" 2>/dev/null || true
  sleep 1
  wait "$ORCAD_PID" 2>/dev/null || true
  if kill -0 "$ORCAD_PID" 2>/dev/null; then
    ALIVE_AFTER_KILL="yes"
  else
    ALIVE_AFTER_KILL="no"
  fi
  ORCAD_PID=""
  mkdir -p "$SMOKE_DIR/walcheck"
  cp "$WAL_DATA/orchestration.db" "$SMOKE_DIR/walcheck/orchestration.db" 2>/dev/null || true
  for suffix in -wal -shm; do
    [ -f "$WAL_DATA/orchestration.db$suffix" ] && cp "$WAL_DATA/orchestration.db$suffix" "$SMOKE_DIR/walcheck/orchestration.db$suffix" 2>/dev/null || true
  done
  if [ -f "$WAL_DATA/profiles/local-default/profile-state.db" ]; then
    cp "$WAL_DATA/profiles/local-default/profile-state.db" "$SMOKE_DIR/walcheck/profile-state.db" 2>/dev/null || true
    for suffix in -wal -shm; do
      [ -f "$WAL_DATA/profiles/local-default/profile-state.db$suffix" ] && cp "$WAL_DATA/profiles/local-default/profile-state.db$suffix" "$SMOKE_DIR/walcheck/profile-state.db$suffix" 2>/dev/null || true
    done
    WAL_PROFILE_INTEGRITY="$("$NODE_BIN" "$SMOKE_DIR/integrity.cjs" "$SMOKE_DIR/walcheck/profile-state.db" 2>&1 | tr '\n' ' ' || true)"
  fi
  WAL_INTEGRITY="$("$NODE_BIN" "$SMOKE_DIR/integrity.cjs" "$SMOKE_DIR/walcheck/orchestration.db" 2>&1 | tr '\n' ' ' || true)"
  if [ "$WAL_INTEGRITY" != "ok" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="integrity_failed:${WAL_INTEGRITY}"
  fi
  if [ "$ALIVE_AFTER_KILL" != "no" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="still_alive_after_kill9"
  fi
  if [ "$WAL_SETUP_OK" = "1" ]; then
    if ! start_orcad "$SMOKE_DIR/wal-2" "$WAL_DATA"; then
      WAL_SETUP_OK=0
      WAL_REASON="restart_failed"
      ORCAD_PID=""
    fi
  fi
fi
if [ "$WAL_SETUP_OK" = "1" ]; then
  run_cli repo list --json > "$SMOKE_DIR/wal-repolist.json" 2>&1 || true
  REPO_COUNT="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-repolist.json" result.repos.length 2>/dev/null || echo 0)"
  run_cli worktree list --json > "$SMOKE_DIR/wal-wtlist.json" 2>&1 || true
  WT_COUNT="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-wtlist.json" result.worktrees.length 2>/dev/null || echo 0)"
  run_cli orchestration run-show --id "$RUN" --full --json > "$SMOKE_DIR/wal-runshow.json" 2>&1 || true
  RUN_SHOW_OK="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-runshow.json" ok 2>/dev/null || echo false)"
  run_cli orchestration task-list --run "$RUN" --from "$T1" --json > "$SMOKE_DIR/wal-tasklist.json" 2>&1 || true
  TASK_COUNT="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-tasklist.json" result.tasks.length 2>/dev/null || echo 0)"
  run_cli orchestration dispatch-show --task "$TASK" --from "$T1" --json > "$SMOKE_DIR/wal-dispatchshow.json" 2>&1 || true
  DISPATCH_SHOW_OK="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-dispatchshow.json" ok 2>/dev/null || echo false)"
  run_cli orchestration inbox --run "$RUN" --full --json > "$SMOKE_DIR/wal-inbox-after.json" 2>&1 || true
  WAL_INBOX_AFTER="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/wal-inbox-after.json" result.messages.length 2>/dev/null || echo 0)"
  WAL_COUNTS_AFTER="$("$NODE_BIN" "$SMOKE_DIR/db_counts.cjs" "$WAL_DATA/orchestration.db" 2>/dev/null || echo none)"
  STALE_LOCK_LOG=0
  if [ -f "$SMOKE_DIR/wal-2.err" ]; then
    STALE_LOCK_LOG="$(grep -c "exited without stopping cleanly" "$SMOKE_DIR/wal-2.err" 2>/dev/null || true)"
  fi
  if [ "$REPO_COUNT" != "1" ] || [ "$WT_COUNT" != "2" ] || [ "$RUN_SHOW_OK" != "true" ] || [ "$TASK_COUNT" = "0" ] || [ "$DISPATCH_SHOW_OK" != "true" ] || [ "$WAL_COUNTS_AFTER" != "$WAL_COUNTS_BEFORE" ] || [ "$WAL_INBOX_AFTER" != "$WAL_INBOX_BEFORE" ] || [ "$WAL_INBOX_AFTER" = "0" ]; then
    WAL_SETUP_OK=0
    WAL_REASON="post_restart_state_mismatch"
  fi
  stop_orcad
fi
if [ -n "${ORCAD_PID:-}" ]; then
  stop_orcad
fi
WAL_COUNTS_BEFORE_CSV="$(echo "${WAL_COUNTS_BEFORE:-none}" | tr ' ' ',')"
WAL_COUNTS_AFTER_CSV="$(echo "${WAL_COUNTS_AFTER:-none}" | tr ' ' ',')"
if [ "$WAL_SETUP_OK" = "1" ]; then
  emit_gate sqlite_wal_kill9 PASS "wal_bytes=$WAL_BYTES integrity=$WAL_INTEGRITY profile_integrity=${WAL_PROFILE_INTEGRITY:-skipped} alive_after_kill=$ALIVE_AFTER_KILL counts_before=$WAL_COUNTS_BEFORE_CSV counts_after=$WAL_COUNTS_AFTER_CSV inbox_before=$WAL_INBOX_BEFORE inbox_after=$WAL_INBOX_AFTER stale_lock_log=${STALE_LOCK_LOG:-0}"
else
  emit_gate sqlite_wal_kill9 FAIL "reason=${WAL_REASON:-unknown} integrity=$WAL_INTEGRITY alive_after_kill=$ALIVE_AFTER_KILL counts_before=$WAL_COUNTS_BEFORE_CSV counts_after=$WAL_COUNTS_AFTER_CSV"
fi

# --- Gate 3: node-pty resize / SIGWINCH ---
echo "=== GATE 3: pty_resize_winch ==="
PTY_OUT="$(ORCA_PKG="$ORCA_PKG" timeout 20 "$NODE_BIN" "$SMOKE_DIR/pty_probe.cjs" 2>&1)"
PTY_RC=$?
echo "$PTY_OUT"
PTY_LOADED="$(echo "$PTY_OUT" | sed -n 's/^PTY_LOADED=//p' | tail -n 1)"
PTY_INITIAL="$(echo "$PTY_OUT" | sed -n 's/^PTY_INITIAL_80x24=//p' | tail -n 1)"
PTY_RESIZED="$(echo "$PTY_OUT" | sed -n 's/^PTY_RESIZED_120x40=//p' | tail -n 1)"
PTY_WINCH="$(echo "$PTY_OUT" | sed -n 's/^PTY_WINCH=//p' | tail -n 1)"
PTY_KILLED="$(echo "$PTY_OUT" | sed -n 's/^PTY_CHILD_KILLED=//p' | tail -n 1)"
if [ "$PTY_RC" = "0" ] && [ "$PTY_LOADED" = "true" ] && [ "$PTY_INITIAL" = "true" ] && [ "$PTY_RESIZED" = "true" ] && [ "$PTY_WINCH" = "true" ] && [ "$PTY_KILLED" = "true" ]; then
  emit_gate pty_resize_winch PASS "loaded=$PTY_LOADED initial_80x24=$PTY_INITIAL resized_120x40=$PTY_RESIZED sigwinch=$PTY_WINCH child_killed=$PTY_KILLED"
else
  emit_gate pty_resize_winch FAIL "rc=$PTY_RC loaded=$PTY_LOADED initial_80x24=$PTY_INITIAL resized_120x40=$PTY_RESIZED sigwinch=$PTY_WINCH child_killed=$PTY_KILLED"
fi

# --- Gate 4: @parcel/watcher ---
echo "=== GATE 4: watcher ==="
WATCH_OUT="$(ORCA_PKG="$ORCA_PKG" timeout 25 "$NODE_BIN" "$SMOKE_DIR/watcher_probe.cjs" 2>&1)"
WATCH_RC=$?
echo "$WATCH_OUT"
WATCH_LOADED="$(echo "$WATCH_OUT" | sed -n 's/^WATCHER_LOADED=//p' | tail -n 1)"
WATCH_SUBSCRIBED="$(echo "$WATCH_OUT" | sed -n 's/^WATCHER_SUBSCRIBED=//p' | tail -n 1)"
WATCH_CREATE_A="$(echo "$WATCH_OUT" | sed -n 's/^WATCHER_CREATE_A=//p' | tail -n 1)"
WATCH_UPDATE_A="$(echo "$WATCH_OUT" | sed -n 's/^WATCHER_UPDATE_A=//p' | tail -n 1)"
WATCH_CREATE_B="$(echo "$WATCH_OUT" | sed -n 's/^WATCHER_CREATE_B=//p' | tail -n 1)"
WATCH_DELETE_B="$(echo "$WATCH_OUT" | sed -n 's/^WATCHER_DELETE_B=//p' | tail -n 1)"
WATCH_EVENTS="$(echo "$WATCH_OUT" | sed -n 's/^WATCHER_EVENTS=//p' | tail -n 1)"
if [ "$WATCH_RC" = "0" ] && [ "$WATCH_LOADED" = "true" ] && [ "$WATCH_SUBSCRIBED" = "true" ] && [ "$WATCH_CREATE_A" = "true" ] && [ "$WATCH_UPDATE_A" = "true" ] && [ "$WATCH_CREATE_B" = "true" ] && [ "$WATCH_DELETE_B" = "true" ]; then
  emit_gate watcher PASS "loaded=$WATCH_LOADED subscribed=$WATCH_SUBSCRIBED create_a=$WATCH_CREATE_A update_a=$WATCH_UPDATE_A create_b=$WATCH_CREATE_B delete_b=$WATCH_DELETE_B events=\"$WATCH_EVENTS\""
else
  emit_gate watcher FAIL "rc=$WATCH_RC loaded=$WATCH_LOADED subscribed=$WATCH_SUBSCRIBED events=\"$WATCH_EVENTS\""
fi

# --- Gate 5: CLI worktree + mailbox ---
echo "=== GATE 5: cli_worktree_mailbox ==="
CLI_DATA="$SMOKE_DIR/data-cli"
CLI_REPO="$SMOKE_DIR/repo-cli"
CLI_OK=1
CLI_REASON=""
CLI_T1=""
CLI_T2=""
CLI_RUN=""
CLI_TASK=""
CLI_DISPATCH=""
CLI_INBOX=0
CLI_WT_COUNT=0
rm -rf "$CLI_REPO"
mkdir -p "$CLI_REPO"
(
  cd "$CLI_REPO" || exit 1
  git init -b main >/dev/null 2>&1 || exit 1
  git config user.email smoke@local
  git config user.name Smoke
  echo hello > README.md
  git add README.md
  git commit -m init >/dev/null 2>&1 || exit 1
)
CLI_MAIN_HEAD="$(git -C "$CLI_REPO" rev-parse HEAD)"
if ! start_orcad "$SMOKE_DIR/cli-1" "$CLI_DATA"; then
  CLI_OK=0
  CLI_REASON="start_failed"
  ORCAD_PID=""
fi
if [ "$CLI_OK" = "1" ]; then
  run_cli repo add --path "$CLI_REPO" --kind git --json > "$SMOKE_DIR/cli-repo-add.json" 2>&1 || true
  if [ "$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-repo-add.json" ok 2>/dev/null || echo false)" != "true" ]; then
    CLI_OK=0
    CLI_REASON="repo_add_failed"
  fi
fi
if [ "$CLI_OK" = "1" ]; then
  run_cli worktree create --name smoke-wt-cli --repo "path:$CLI_REPO" --branch smoke-wt-cli-branch --base-branch main --json > "$SMOKE_DIR/cli-wt-create.json" 2>&1 || true
  WT_ID="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-wt-create.json" result.worktree.id 2>/dev/null || true)"
  MAIN_BRANCH_AFTER_CREATE="$(git -C "$CLI_REPO" branch --show-current)"
  MAIN_HEAD_AFTER_CREATE="$(git -C "$CLI_REPO" rev-parse HEAD)"
  MAIN_DIRTY_AFTER_CREATE="$(git -C "$CLI_REPO" status --porcelain | wc -l | tr -d ' ')"
  run_cli worktree list --json > "$SMOKE_DIR/cli-wt-list.json" 2>&1 || true
  CLI_WT_COUNT="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-wt-list.json" result.worktrees.length 2>/dev/null || echo 0)"
  if [ -z "$WT_ID" ] || [ "$MAIN_BRANCH_AFTER_CREATE" != "main" ] || [ "$MAIN_HEAD_AFTER_CREATE" != "$CLI_MAIN_HEAD" ] || [ "$MAIN_DIRTY_AFTER_CREATE" != "0" ] || [ "$CLI_WT_COUNT" != "2" ]; then
    CLI_OK=0
    CLI_REASON="worktree_create_or_integrity_failed"
  fi
fi
if [ "$CLI_OK" = "1" ]; then
  run_cli worktree rm --worktree "$WT_ID" --json > "$SMOKE_DIR/cli-wt-rm.json" 2>&1 || true
  WT_RM_OK="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-wt-rm.json" ok 2>/dev/null || echo false)"
  GIT_WT_AFTER_RM="$(git -C "$CLI_REPO" worktree list --porcelain | grep -c '^worktree ' || true)"
  MAIN_BRANCH_AFTER_RM="$(git -C "$CLI_REPO" branch --show-current)"
  MAIN_HEAD_AFTER_RM="$(git -C "$CLI_REPO" rev-parse HEAD)"
  MAIN_DIRTY_AFTER_RM="$(git -C "$CLI_REPO" status --porcelain | wc -l | tr -d ' ')"
  if [ "$WT_RM_OK" != "true" ] || [ "$GIT_WT_AFTER_RM" != "1" ] || [ "$MAIN_BRANCH_AFTER_RM" != "main" ] || [ "$MAIN_HEAD_AFTER_RM" != "$CLI_MAIN_HEAD" ] || [ "$MAIN_DIRTY_AFTER_RM" != "0" ]; then
    CLI_OK=0
    CLI_REASON="worktree_rm_or_integrity_failed"
  fi
fi
if [ "$CLI_OK" = "1" ]; then
  run_cli worktree create --name smoke-wt-cli-keep --repo "path:$CLI_REPO" --branch smoke-wt-cli-keep-branch --base-branch main --json > "$SMOKE_DIR/cli-wt-keep.json" 2>&1 || true
  run_cli terminal create --worktree "path:$CLI_REPO" --title t1 --command "sleep 600" --keep-open --json > "$SMOKE_DIR/cli-t1.json" 2>&1 || true
  run_cli terminal create --worktree "path:$CLI_REPO" --title t2 --command "sleep 600" --keep-open --json > "$SMOKE_DIR/cli-t2.json" 2>&1 || true
  CLI_T1="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-t1.json" result.terminal.handle 2>/dev/null || true)"
  CLI_T2="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-t2.json" result.terminal.handle 2>/dev/null || true)"
  if [ -z "$CLI_T1" ] || [ -z "$CLI_T2" ]; then
    CLI_OK=0
    CLI_REASON="terminal_create_failed"
  fi
fi
if [ "$CLI_OK" = "1" ]; then
  run_cli orchestration run-create --objective "mcode arm64 smoke cli" --from "$CLI_T1" --json > "$SMOKE_DIR/cli-run.json" 2>&1 || true
  CLI_RUN="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-run.json" result.runId 2>/dev/null || "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-run.json" result.run.id 2>/dev/null || true)"
  if [ -z "$CLI_RUN" ]; then
    CLI_OK=0
    CLI_REASON="run_create_failed"
  fi
fi
if [ "$CLI_OK" = "1" ]; then
  run_cli orchestration task-create --spec "smoke cli task" --task-title "Smoke CLI Task" --run "$CLI_RUN" --from "$CLI_T1" --json > "$SMOKE_DIR/cli-task.json" 2>&1 || true
  CLI_TASK="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-task.json" result.taskId 2>/dev/null || "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-task.json" result.task.id 2>/dev/null || true)"
  if [ -n "$CLI_TASK" ]; then
    CLI_TASK_STATUS="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-task.json" result.status 2>/dev/null || "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-task.json" result.task.status 2>/dev/null || true)"
    if [ "$CLI_TASK_STATUS" != "ready" ]; then
      run_cli orchestration task-update --id "$CLI_TASK" --status ready --from "$CLI_T1" --run "$CLI_RUN" --json >/dev/null 2>&1 || true
    fi
  else
    CLI_OK=0
    CLI_REASON="task_create_failed"
  fi
fi
if [ "$CLI_OK" = "1" ]; then
  run_cli orchestration dispatch --task "$CLI_TASK" --to "$CLI_T2" --from "$CLI_T1" --run "$CLI_RUN" --json > "$SMOKE_DIR/cli-dispatch.json" 2>&1 || true
  CLI_DISPATCH="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-dispatch.json" result.dispatchId 2>/dev/null || "$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-dispatch.json" result.dispatch.id 2>/dev/null || true)"
  run_cli orchestration send --from "$CLI_T1" --to "run:$CLI_RUN" --type status --subject "smoke cli 1" --body "hello cli mailbox 1" --run "$CLI_RUN" --json > "$SMOKE_DIR/cli-send1.json" 2>&1 || true
  run_cli orchestration send --from "$CLI_T1" --to "$CLI_T2" --type status --subject "smoke cli 2" --body "hello cli mailbox 2" --json > "$SMOKE_DIR/cli-send2.json" 2>&1 || true
  SEND1="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-send1.json" ok 2>/dev/null || echo false)"
  SEND2="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-send2.json" ok 2>/dev/null || echo false)"
  run_cli orchestration inbox --run "$CLI_RUN" --full --json > "$SMOKE_DIR/cli-inbox.json" 2>&1 || true
  CLI_INBOX="$("$NODE_BIN" "$SMOKE_DIR/jget.cjs" "$SMOKE_DIR/cli-inbox.json" result.messages.length 2>/dev/null || echo 0)"
  if [ -z "$CLI_DISPATCH" ] || [ "$SEND1" != "true" ] || [ "$SEND2" != "true" ] || [ "$CLI_INBOX" = "0" ]; then
    CLI_OK=0
    CLI_REASON="dispatch_or_mailbox_failed"
  fi
fi
if [ -n "$ORCAD_PID" ]; then
  stop_orcad
fi
if [ "$CLI_OK" = "1" ]; then
  emit_gate cli_worktree_mailbox PASS "worktree_creates=2 worktree_removed=1 main_integrity=clean worktree_list=$CLI_WT_COUNT dispatch_id=$CLI_DISPATCH run_id=$CLI_RUN task_id=$CLI_TASK inbox_messages=$CLI_INBOX"
else
  emit_gate cli_worktree_mailbox FAIL "reason=${CLI_REASON:-unknown} worktree_list=$CLI_WT_COUNT inbox_messages=$CLI_INBOX"
fi

# --- Gate 6: PSS memory sampling ---
echo "=== GATE 6: pss_memory ==="
MEM_DATA="$SMOKE_DIR/data-mem"
MEM_OK=1
MEM_REASON=""
MEM_PSS_KB=0
MEM_RSS_KB=0
MEM_TREE_COUNT=0
if ! start_orcad "$SMOKE_DIR/mem-1" "$MEM_DATA"; then
  MEM_OK=0
  MEM_REASON="start_failed"
  ORCAD_PID=""
fi
if [ "$MEM_OK" = "1" ]; then
  run_cli repo add --path "$CLI_REPO" --kind git --json >/dev/null 2>&1 || true
  sleep 7
  MEM_OUT="$("$NODE_BIN" "$SMOKE_DIR/memtree.cjs" "$ORCAD_PID" 2>&1)"
  echo "$MEM_OUT"
  MEM_LINE="$(echo "$MEM_OUT" | grep '^MEMTREE ' | tail -n 1)"
  MEM_PSS_KB="$(echo "$MEM_LINE" | sed -n 's/.*treePSS_KB=\([0-9]*\).*/\1/p')"
  MEM_RSS_KB="$(echo "$MEM_LINE" | sed -n 's/.*treeRSS_KB=\([0-9]*\).*/\1/p')"
  MEM_TREE_COUNT="$(echo "$MEM_LINE" | sed -n 's/.*treeCount=\([0-9]*\).*/\1/p')"
  MEM_PSS_KB="${MEM_PSS_KB:-0}"
  MEM_RSS_KB="${MEM_RSS_KB:-0}"
  MEM_TREE_COUNT="${MEM_TREE_COUNT:-0}"
  MEM_PSS_MIB=$(( MEM_PSS_KB / 1024 ))
  if [ "$MEM_PSS_KB" -le 0 ] || [ "$MEM_PSS_MIB" -gt "$MAX_IDLE_PSS_MB" ]; then
    MEM_OK=0
    MEM_REASON="pss_out_of_budget_or_missing"
  fi
  stop_orcad
fi
if [ "$MEM_OK" = "1" ]; then
  emit_gate pss_memory PASS "pss_kb=$MEM_PSS_KB pss_mib=$((MEM_PSS_KB / 1024)) rss_kb=$MEM_RSS_KB threshold_mib=$MAX_IDLE_PSS_MB tree_count=$MEM_TREE_COUNT"
else
  emit_gate pss_memory FAIL "reason=${MEM_REASON:-unknown} pss_kb=$MEM_PSS_KB rss_kb=$MEM_RSS_KB threshold_mib=$MAX_IDLE_PSS_MB tree_count=$MEM_TREE_COUNT"
fi

cleanup_stragglers
echo "MCODE_SMOKE_DONE"
