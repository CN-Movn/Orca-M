import { describe, expect, it } from 'vitest'
import { isDeletableLocalProjectPath, isPhoneStoragePermissionError } from './project-delete'

describe('local project folder deletion guard', () => {
  it('allows project folders nested under shared storage', () => {
    expect(isDeletableLocalProjectPath('/sdcard/Download/my-project')).toBe(true)
    expect(isDeletableLocalProjectPath('/sdcard/Documents/repos/app')).toBe(true)
  })

  it('refuses top-level, system, outside and traversal paths', () => {
    expect(isDeletableLocalProjectPath('/sdcard')).toBe(false)
    expect(isDeletableLocalProjectPath('/sdcard/Download')).toBe(false)
    expect(isDeletableLocalProjectPath('/sdcard/Documents')).toBe(false)
    expect(isDeletableLocalProjectPath('/sdcard/Android/data/app')).toBe(false)
    expect(isDeletableLocalProjectPath('/sdcard/DCIM/Camera')).toBe(false)
    expect(isDeletableLocalProjectPath('/root/orca-data')).toBe(false)
    expect(isDeletableLocalProjectPath('/sdcard/Download/../etc')).toBe(false)
  })

  it('recognizes permission refusals from the native module', () => {
    expect(isPhoneStoragePermissionError(new Error('storage_permission_denied'))).toBe(true)
    expect(isPhoneStoragePermissionError(new Error('storage_delete_failed'))).toBe(false)
  })
})
