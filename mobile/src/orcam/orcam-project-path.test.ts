import { describe, expect, it } from 'vitest'
import {
  buildLocalProjectPath,
  DEFAULT_PROJECTS_ROOT,
  isUnderSharedDownload,
  isValidLocalProjectName,
  normalizeLocalRootPath,
  resolveDefaultProjectsRoot
} from './orcam-project-path'

describe('Orca-M project default path resolution', () => {
  it('uses OrcaMLocalHost defaultProjectsRoot and keeps the legacy alias as fallback', () => {
    expect(DEFAULT_PROJECTS_ROOT).toBe('/sdcard/Download')
    expect(resolveDefaultProjectsRoot({ defaultProjectsRoot: '/sdcard/Projects' })).toBe(
      '/sdcard/Projects'
    )
    expect(resolveDefaultProjectsRoot({ defaultProjectDir: '/sdcard/Orca' })).toBe('/sdcard/Orca')
    expect(
      resolveDefaultProjectsRoot({
        defaultProjectsRoot: '  /sdcard/Download/  ',
        defaultProjectDir: '/ignored'
      })
    ).toBe('/sdcard/Download')
    expect(resolveDefaultProjectsRoot({})).toBe('/sdcard/Download')
    expect(resolveDefaultProjectsRoot(undefined)).toBe('/sdcard/Download')
  })

  it('normalizes roots and builds validated project paths', () => {
    expect(normalizeLocalRootPath('  /sdcard//Download/ ')).toBe('/sdcard/Download')
    expect(normalizeLocalRootPath('\\sdcard\\Download')).toBe('/sdcard/Download')
    expect(buildLocalProjectPath('/sdcard/Download/', 'my-app')).toBe('/sdcard/Download/my-app')
    expect(buildLocalProjectPath('/sdcard/Download', 'nested/app')).toBeNull()
    expect(buildLocalProjectPath('/sdcard/Download', '..')).toBeNull()
    expect(buildLocalProjectPath('/sdcard/Download', '   ')).toBeNull()
    expect(isValidLocalProjectName('ok-name_1')).toBe(true)
    expect(isValidLocalProjectName('a\u0000b')).toBe(false)
    expect(isUnderSharedDownload('/sdcard/Download/my-app')).toBe(true)
    expect(isUnderSharedDownload('/sdcard/Download')).toBe(true)
    expect(isUnderSharedDownload('/data/user/0/com.movn.orcam/files')).toBe(false)
  })
})
