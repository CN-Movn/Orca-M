import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { offlineSlotVersion } from './lib/offline-slot-version.mjs'
import { createTarGz, readTarGz, tarEntriesFromDirectory } from './lib/tar-gz.mjs'

const root = resolve(import.meta.dirname, '../..')
const artifacts = join(root, '.local/artifacts')
const manifestPath = join(artifacts, 'orcad-artifact-manifest.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const prefix = 'orcad/out/mobile-web'
const web = tarEntriesFromDirectory(join(root, 'out/mobile-web'), { prefix })
for (const entry of web) {
  entry.mode = entry.type === 'directory' ? 0o755 : 0o644
}
const staged = []
for (const [target, info] of Object.entries(manifest.targets)) {
  if (!/^linux-(arm64|x64)-glibc$/.test(target) || info.filename !== `orcam-orcad-${target}.tgz`) {
    throw new Error(`Expected an offline Orca-M archive for ${target}`)
  }
  const path = join(artifacts, info.filename)
  const archive = readTarGz(path)
  if (
    archive.sha256 !== info.sha256 ||
    archive.entries.some((e) => !['file', 'directory'].includes(e.type))
  ) {
    throw new Error(`Invalid offline archive: ${path}`)
  }
  const entries = archive.entries
    .filter((e) => e.path !== prefix && !e.path.startsWith(`${prefix}/`))
    .concat(web)
  const version = offlineSlotVersion(entries, target)
  const marker = entries.find((e) => e.path === 'orcad/.version')
  const metadata = entries.find((e) => e.path === 'VERSION')
  marker.data = Buffer.from(`${version}\n`)
  metadata.data = Buffer.from(metadata.data.toString().replace(/^orcad .+$/m, `orcad ${version}`))
  const bytes = createTarGz(entries, { level: 6 })
  info.sizeBytes = bytes.length
  info.sha256 = createHash('sha256').update(bytes).digest('hex')
  info.unpackedBytes = entries.reduce((n, e) => n + (e.data?.length ?? 0), 0)
  writeFileSync(`${path}.new`, bytes)
  staged.push(path)
  console.log(target, version, info.sha256)
}
writeFileSync(`${manifestPath}.new`, `${JSON.stringify(manifest, null, 2)}\n`)
for (const path of [...staged, manifestPath]) {
  renameSync(`${path}.new`, path)
}
