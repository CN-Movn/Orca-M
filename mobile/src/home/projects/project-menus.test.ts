import { describe, expect, it } from 'vitest'
import { projectMenuActionIds, worktreeMenuActionIds } from './project-menus'

describe('Project tree menus', () => {
  it('keeps the project menu project-level and removes new child branch', () => {
    expect(projectMenuActionIds({ hasVisiblePrimary: false, hasPath: true })).toEqual([
      'add-main-branch',
      'copy-path',
      'delete-project'
    ])
    expect(projectMenuActionIds({ hasVisiblePrimary: true, hasPath: true })).toEqual([
      'copy-path',
      'delete-project'
    ])
    expect(projectMenuActionIds({ hasVisiblePrimary: true, hasPath: false })).toEqual([
      'delete-project'
    ])
    expect(projectMenuActionIds({ hasVisiblePrimary: false, hasPath: false })).not.toContain(
      'new-child-branch'
    )
  })

  it('offers new child branch and the matching delete action for primary and child rows', () => {
    expect(worktreeMenuActionIds({ primary: true })).toContain('new-child-branch')
    expect(worktreeMenuActionIds({ primary: true })).toContain('delete-main-branch')
    expect(worktreeMenuActionIds({ primary: true })).not.toContain('delete-child-branch')
    expect(worktreeMenuActionIds({ primary: false })).toContain('new-child-branch')
    expect(worktreeMenuActionIds({ primary: false })).toContain('delete-child-branch')
    expect(worktreeMenuActionIds({ primary: false })).not.toContain('delete-main-branch')
  })
})
