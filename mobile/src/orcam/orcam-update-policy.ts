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
const releases = 'https://github.com/CN-Movn/Orca-M/releases'
const tagPrefix = releases + '/tag/'
function apk(tag: string) {
  return releases + '/download/' + tag + '/Orca-M-' + tag + '-arm64-v8a.apk'
}
function validTag(tag: string) {
  return /^v?\d+\.\d+\.\d+(?:\+[a-zA-Z0-9.-]+)?$/.test(tag)
}
export function isOrcamRelease(url: string) {
  const tag = url.slice(releases.length + 1).split('/')[1]
  return !!tag && validTag(tag) && (url === tagPrefix + tag || url === apk(tag))
}
async function latestTag(signal: AbortSignal) {
  try {
    const response = await fetch(releases + '/latest', {
      method: 'HEAD',
      redirect: 'follow',
      signal
    })
    if (response.ok) {
      const url = response.url.replace(/\/$/, '')
      if (url === releases) {
        return null
      }
      if (url.startsWith(tagPrefix)) {
        return url.slice(tagPrefix.length)
      }
    }
  } catch (error) {
    if (signal.aborted) {
      throw error
    }
  }
  const response = await fetch('https://api.github.com/repos/CN-Movn/Orca-M/releases/latest', {
    signal
  })
  if (response.status === 404) {
    return null
  }
  if (!response.ok) {
    throw new UpdateServiceError(
      response.status === 429 ||
        (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')
        ? 'rate-limited'
        : 'server-error'
    )
  }
  const data = await response.json()
  return data.draft || data.prerelease || typeof data.tag_name !== 'string'
    ? null
    : (data.tag_name as string)
}
export const orcamReleaseSource: AppUpdateSource = {
  async check(installed, signal) {
    const tag = await latestTag(signal)
    if (!tag || !validTag(tag)) {
      return { kind: 'current' }
    }
    const version = tag.replace(/^v/, '')
    return isNewerReleaseVersion(version, installed)
      ? { kind: 'available', version, url: apk(tag) }
      : { kind: 'current' }
  }
}
