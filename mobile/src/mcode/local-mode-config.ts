// Local-only MCode mode: one switch, one brand, and the remote-only UI guards that keep
// upstream Orca screens out of the fork without touching their layout.

export type LocalModeFeature =
  | 'qrPairing'
  | 'multiHostPicker'
  | 'cloudRelay'
  | 'remoteOfflineWake'
  | 'remoteDesktopUpdate'
  | 'localHost'
  | 'localAgents'

export type LocalBrandConfig = {
  readonly appName: string
  readonly localHostTitle: string
  readonly defaultProjectDir: string
}

export const MCODE_LOCAL_HOST_ID = 'mcode-local-host'

const LOCAL_BRAND: LocalBrandConfig = {
  appName: 'MCode',
  localHostTitle: '本机 / This Phone',
  defaultProjectDir: '/sdcard/Download'
}

const ENV_KEYS = ['EXPO_PUBLIC_MCODE_LOCAL_ONLY', 'MCODE_LOCAL_ONLY'] as const

let localModeOverride: boolean | null = null

function parseFlag(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') {
    return fallback
  }
  const value = raw.trim().toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(value)) {
    return true
  }
  if (['0', 'false', 'no', 'off'].includes(value)) {
    return false
  }
  return fallback
}

function readLocalModeEnv(): string | undefined {
  for (const key of ENV_KEYS) {
    const value = process.env[key]
    if (value !== undefined && value.trim() !== '') {
      return value
    }
  }
  return undefined
}

/** MCode ships local-only; an explicit `*MCODE_LOCAL_ONLY=0` restores upstream Orca behavior. */
export function isLocalOnlyMode(): boolean {
  if (localModeOverride !== null) {
    return localModeOverride
  }
  return parseFlag(readLocalModeEnv(), true)
}

/** Test seam so mode guards stay deterministic without leaking env across tests. */
export function setLocalOnlyModeOverride(value: boolean | null): void {
  localModeOverride = value
}

export function getLocalBrandConfig(): LocalBrandConfig {
  return LOCAL_BRAND
}

export function getLocalHostTitle(): string {
  return LOCAL_BRAND.localHostTitle
}

export function isRemoteOnlyFeatureHidden(feature: LocalModeFeature): boolean {
  if (!isLocalOnlyMode()) {
    return false
  }
  return (
    feature === 'qrPairing' ||
    feature === 'multiHostPicker' ||
    feature === 'cloudRelay' ||
    feature === 'remoteOfflineWake' ||
    feature === 'remoteDesktopUpdate'
  )
}

export function isLocalFeatureEnabled(feature: LocalModeFeature): boolean {
  if (!isLocalOnlyMode()) {
    return false
  }
  return feature === 'localHost' || feature === 'localAgents'
}

/** Hide any leftover remote hosts so local mode always presents one single local host. */
export function filterLocalModeHosts<T extends { id: string }>(hosts: readonly T[]): T[] {
  if (!isLocalOnlyMode()) {
    return [...hosts]
  }
  return hosts.filter((host) => host.id === MCODE_LOCAL_HOST_ID)
}

export function filterLocalModeHostCatalog<T extends { id: string }>(catalog: readonly T[]): T[] {
  return filterLocalModeHosts(catalog)
}
