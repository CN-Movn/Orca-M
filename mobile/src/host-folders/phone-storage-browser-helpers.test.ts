import { describe, expect, it, vi } from 'vitest'

vi.mock('react-native', () => ({ Alert: { alert: vi.fn() } }))
import {
  baseNameOf,
  isPhoneStoragePermissionError,
  parentOf
} from './phone-storage-browser-helpers'

describe('phone storage browser helpers', () => {
  it('recognizes the raw native rejection raised without all-files access', () => {
    expect(
      isPhoneStoragePermissionError(
        "Call to function 'OrcaMLocalHost.createPhoneDirectory' has been rejected. Unable to create folder qa-dir-01"
      )
    ).toBe(true)
    expect(isPhoneStoragePermissionError('Folder already exists: qa-dir-01')).toBe(false)
  })

  it('keeps /sdcard as the top of the guest tree', () => {
    expect(parentOf('/sdcard/Download')).toBe('/sdcard')
    expect(parentOf('/sdcard')).toBeNull()
    expect(baseNameOf('/sdcard/Download')).toBe('Download')
  })
})
