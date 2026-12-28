import { getLocalBrandConfig } from './local-mode-config'

/** Shared Android external-storage fallback when OrcaMLocalHost has not reported its root yet. */
export const DEFAULT_PROJECTS_ROOT = '/sdcard/Download'

export type ProjectsRootSource =
  | {
      defaultProjectsRoot?: string | null
      defaultProjectDir?: string | null
    }
  | string
  | null
  | undefined

/** POSIX-looking path used by PRoot and Android shared storage; strips duplicate and trailing slashes. */
export function normalizeLocalRootPath(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  const normalized = trimmed.replace(/\\/g, '/').replace(/\/+/g, '/')
  return normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized
}

export function resolveDefaultProjectsRoot(source?: ProjectsRootSource): string {
  const fallback =
    normalizeLocalRootPath(getLocalBrandConfig().defaultProjectDir) ?? DEFAULT_PROJECTS_ROOT
  if (typeof source === 'string') {
    return normalizeLocalRootPath(source) ?? fallback
  }
  if (source && typeof source === 'object') {
    return (
      normalizeLocalRootPath(source.defaultProjectsRoot) ??
      normalizeLocalRootPath(source.defaultProjectDir) ??
      fallback
    )
  }
  return fallback
}

export function isValidLocalProjectName(name: string): boolean {
  const trimmed = name.trim()
  if (!trimmed || trimmed === '.' || trimmed === '..') {
    return false
  }
  if (/[\\/]/.test(trimmed)) {
    return false
  }
  for (let index = 0; index < trimmed.length; index += 1) {
    if (trimmed.charCodeAt(index) < 0x20) {
      return false
    }
  }
  return trimmed.length <= 255
}

/** Resolves the parent directory where a new/cloned project folder lands. */
export function buildLocalProjectPath(parentRoot: string, name: string): string | null {
  if (!isValidLocalProjectName(name)) {
    return null
  }
  const root = normalizeLocalRootPath(parentRoot) ?? DEFAULT_PROJECTS_ROOT
  return `${root === '/' ? '' : root}/${name.trim()}`
}

/** True when the path sits inside the shared Download tree users can see from other apps. */
export function isUnderSharedDownload(path: string): boolean {
  const normalized = normalizeLocalRootPath(path)
  if (!normalized) {
    return false
  }
  return normalized === DEFAULT_PROJECTS_ROOT || normalized.startsWith(`${DEFAULT_PROJECTS_ROOT}/`)
}
