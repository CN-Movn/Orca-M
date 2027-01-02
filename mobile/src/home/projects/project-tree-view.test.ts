import { describe, expect, it } from 'vitest'
import { buildProjectTree, type ProjectTreeRepo, type ProjectTreeWorktree } from './project-tree'
import { buildProjectView } from './project-tree-view'

const repos: ProjectTreeRepo[] = [
  { id: 'repo-a', displayName: 'Alpha' },
  { id: 'repo-b', displayName: 'Beta' }
]

const worktrees: ProjectTreeWorktree[] = [
  { repoId: 'repo-a', worktreeId: 'main-a', displayName: 'main', branch: 'main' },
  {
    repoId: 'repo-a',
    worktreeId: 'child-a',
    displayName: 'feature',
    branch: 'feature',
    parentWorktreeId: 'main-a'
  },
  {
    repoId: 'repo-a',
    worktreeId: 'grand-a',
    displayName: 'nested',
    branch: 'nested',
    parentWorktreeId: 'child-a'
  },
  {
    repoId: 'repo-a',
    worktreeId: 'sibling-a',
    displayName: 'fix',
    branch: 'fix',
    parentWorktreeId: 'main-a'
  }
]

describe('Project tree view', () => {
  it('nests visible children under the main branch and keeps repo sections', () => {
    const view = buildProjectView(buildProjectTree(repos, worktrees, new Set()))
    expect(view).toHaveLength(2)
    const alpha = view[0]!
    expect(alpha.repo.id).toBe('repo-a')
    expect(alpha.main?.row.worktree.worktreeId).toBe('main-a')
    expect(alpha.main?.children.map((node) => node.row.worktree.worktreeId)).toEqual([
      'child-a',
      'sibling-a'
    ])
    expect(alpha.main?.children[0]?.children[0]?.row.worktree.worktreeId).toBe('grand-a')
    expect(alpha.roots).toEqual([])
    const beta = view[1]!
    expect(beta.main).toBeNull()
    expect(beta.empty?.canRestorePrimary).toBe(false)
  })

  it('keeps children as roots when the primary branch is hidden', () => {
    const view = buildProjectView(
      buildProjectTree(repos, worktrees, new Set(), {
        hiddenPrimaryRepoIds: new Set(['repo-a'])
      })
    )
    const alpha = view[0]!
    expect(alpha.main).toBeNull()
    expect(alpha.repoRow.primaryHidden).toBe(true)
    expect(alpha.roots.map((node) => node.row.worktree.worktreeId)).toEqual([
      'child-a',
      'sibling-a'
    ])
    expect(alpha.roots[0]?.children[0]?.row.worktree.worktreeId).toBe('grand-a')
  })

  it('respects collapsed branches without inventing hidden children', () => {
    const view = buildProjectView(buildProjectTree(repos, worktrees, new Set(['worktree:main-a'])))
    const main = view[0]!.main!
    expect(main.row.collapsed).toBe(true)
    expect(main.children).toEqual([])
    expect(main.row.childCount).toBe(2)
  })
})
