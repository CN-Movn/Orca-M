import { Alert } from 'react-native'
import type { Translate } from '../i18n/mobile-i18n'
import { DEFAULT_PROJECTS_ROOT, normalizeLocalRootPath } from '../orcam/orcam-project-path'

export const SDCARD_ROOT = '/sdcard'

export function parentOf(path: string): string | null {
  const normalized = normalizeLocalRootPath(path) ?? DEFAULT_PROJECTS_ROOT
  if (normalized === SDCARD_ROOT) {
    return null
  }
  const parent = normalized.slice(0, normalized.lastIndexOf('/')) || '/'
  return parent === '/' ? SDCARD_ROOT : parent
}

export function baseNameOf(path: string): string {
  const normalized = normalizeLocalRootPath(path) ?? SDCARD_ROOT
  if (normalized === SDCARD_ROOT) {
    return '手机存储'
  }
  return normalized.slice(normalized.lastIndexOf('/') + 1) || normalized
}

export function promptPhoneStorageAccess(t: Translate, requestAccess: () => void): void {
  Alert.alert(
    t('hostFolders.storageAccessTitle', '需要访问手机存储'),
    t('hostFolders.newFolderNeedsAccess', '请先授予“所有文件访问”权限，再新建文件夹'),
    [
      { text: t('common.cancel', '取消'), style: 'cancel' },
      { text: t('hostFolders.storageAccessAction', '去授权'), onPress: requestAccess }
    ]
  )
}

export function isPhoneStoragePermissionError(message: string): boolean {
  return /createPhoneDirectory|storage_unavailable|Unable to create folder/i.test(message)
}

export function phoneStorageQuickPlaces(t: Translate): { path: string; label: string }[] {
  return [
    { path: '/sdcard/Download', label: t('hostFolders.phoneDownload', '手机下载') },
    { path: '/sdcard/Documents', label: t('hostFolders.phoneDocuments', '手机文档') },
    { path: SDCARD_ROOT, label: t('hostFolders.phoneRoot', '手机根目录') }
  ]
}
