/** Mirrors PhoneStorage.deleteDirectory guards so the phone only offers deletion for safe project folders. */
export function isDeletableLocalProjectPath(path: string | null | undefined): boolean {
  if (typeof path !== 'string') {
    return false
  }
  const normalized = path.trim().replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/, '')
  if (!normalized.startsWith('/sdcard/')) {
    return false
  }
  const segments = normalized
    .slice('/sdcard/'.length)
    .split('/')
    .filter((segment) => segment.length > 0)
  if (segments.length < 2 || segments.some((segment) => segment === '.' || segment === '..')) {
    return false
  }
  const first = segments[0]!.toLowerCase()
  return first !== 'android' && first !== 'dcim'
}

export function isPhoneStoragePermissionError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  return /storage_permission_denied|all files access|permission/i.test(text)
}
