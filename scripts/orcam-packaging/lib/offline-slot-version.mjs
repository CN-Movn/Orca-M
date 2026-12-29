import { createHash } from 'node:crypto'
import { orcadAgentBrowserNativeName } from '../../../src/shared/remote-runtime/orcad-distribution/orcad-agent-browser-name.ts'
import {
  ORCAD_MOBILE_WEB_MANIFEST,
  ORCAD_VERSION,
  orcadArtifactFilenames,
  orcadMobileWebAssetFilenames
} from '../../../src/shared/remote-runtime/orcad-distribution/orcad-artifacts.ts'

// Match the Node preflight child, including the web assets in manifest order.
export function offlineSlotVersion(entries, target) {
  const files = new Map(entries.map(({ path, data }) => [path, data]))
  const read = (name) => {
    const data = files.get(`orcad/${name}`)
    if (!data) {
      throw new Error(`Missing orcad artifact: ${name}`)
    }
    return data
  }
  if (read('.server-target').toString().trim() !== target) {
    throw new Error('Wrong orcad target')
  }
  const web = orcadMobileWebAssetFilenames(read(ORCAD_MOBILE_WEB_MANIFEST).toString())
  const names = orcadArtifactFilenames(target, web)
  const browser = orcadAgentBrowserNativeName('linux', target.split('-')[1])
  if (files.has(`orcad/${browser}`)) {
    names.push(browser)
  }
  const hash = createHash('sha256')
  for (const name of names) {
    hash.update(read(name))
  }
  return `${ORCAD_VERSION}+${hash.digest('hex').slice(0, 12)}`
}
