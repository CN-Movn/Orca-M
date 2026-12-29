import {
  UpdateServiceError,
  isNewerReleaseVersion,
  type AppUpdateSource
} from '../app-update/app-update-source'
import type { OrcamPreferences } from './orcam-preferences'

export function updateInterval(policy: OrcamPreferences['updateCheckPolicy']) {
  return policy === 'never'
    ? Infinity
    : (policy === 'three-days' ? 3 : policy === 'weekly' ? 7 : 1) * 86400000
}
const releases = 'https://github.com/CN-Movn/Orca-M/releases/tag/'
export function isOrcamRelease(url: string) {
  return (
    url.startsWith(releases) &&
    /^v?\d+\.\d+\.\d+(?:\+[a-zA-Z0-9.-]+)?$/.test(url.slice(releases.length))
  )
}
export const orcamReleaseSource: AppUpdateSource = {
  async check(installed, signal) {
    const response = await fetch('https://api.github.com/repos/CN-Movn/Orca-M/releases/latest', {
      signal
    })
    if (response.status === 404) {
      return { kind: 'current' }
    }
    if (!response.ok) {
      throw new UpdateServiceError(
        response.status === 429 ||
          (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')
          ? 'rate-limited'
          : 'server-error'
      )
    }
    const release = await response.json()
    const tag = release.tag_name
    const url = releases + tag
    if (release.draft || release.prerelease || typeof tag !== 'string' || !isOrcamRelease(url)) {
      return { kind: 'current' }
    }
    const version = tag.replace(/^v/, '')
    return isNewerReleaseVersion(version, installed)
      ? { kind: 'available', version, url }
      : { kind: 'current' }
  }
}
