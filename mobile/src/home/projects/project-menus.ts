import type { ProjectTreeRepo, ProjectTreeWorktree } from './project-tree'

export type ProjectMenuActionId = 'add-main-branch' | 'copy-path' | 'delete-project'

export type WorktreeMenuActionId =
  | 'new-child-branch'
  | 'open-session'
  | 'open-files'
  | 'open-diff'
  | 'delete-main-branch'
  | 'delete-child-branch'

export type ProjectWorktreeActionTarget = {
  repo: ProjectTreeRepo
  worktree: ProjectTreeWorktree
  primary: boolean
}

export function projectMenuActionIds(input: {
  hasVisiblePrimary: boolean
  hasPath: boolean
}): ProjectMenuActionId[] {
  const ids: ProjectMenuActionId[] = []
  if (!input.hasVisiblePrimary) {
    ids.push('add-main-branch')
  }
  if (input.hasPath) {
    ids.push('copy-path')
  }
  ids.push('delete-project')
  return ids
}

export function worktreeMenuActionIds(input: { primary: boolean }): WorktreeMenuActionId[] {
  return [
    'new-child-branch',
    'open-session',
    'open-files',
    'open-diff',
    input.primary ? 'delete-main-branch' : 'delete-child-branch'
  ]
}
