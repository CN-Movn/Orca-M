import { describe, expect, it } from 'vitest'
import {
  buildProjectTree,
  isBotPrivateWorkspace,
  projectPrimaryWorktree,
  toggleCollapsedKey,
  visibleProjectWorktrees,
  type ProjectTreeWorktree
} from './project-tree'

const repos = [
  { id: 'repo-a', displayName: 'Alpha', path: '/sdcard/Download/alpha' },
  { id: 'repo-b', displayName: 'Beta', path: '/sdcard/Download/beta' }
]

const worktrees: (ProjectTreeWorktree & { repoId: string })[] = [
  {
    repoId: 'repo-a',
    worktreeId: 'main-a',
    displayName: 'main',
    branch: 'main'
  },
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
    branch: 'fix'
  }
]

describe('Home projects tree', () => {
  it('lists projects and nested worktrees in expandable branches', () => {
    const rows = buildProjectTree(repos, worktrees, new Set())
    expect(rows.map((row) => `${row.type}:${row.depth}:${row.key}`)).toEqual([
      'repo:0:repo:repo-a',
      'worktree:1:worktree:main-a',
      'worktree:2:worktree:child-a',
      'worktree:3:worktree:grand-a',
      'worktree:1:worktree:sibling-a',
      'repo:0:repo:repo-b',
      'empty:1:empty:repo-b'
    ])
    const repoA = rows[0]
    expect(repoA.type === 'repo' && repoA.childCount).toBe(4)
    const main = rows[1]
    expect(main.type === 'worktree' && main.childCount).toBe(1)
  })

  it('collapses a project or a worktree branch without losing its children', () => {
    const collapsedRepo = buildProjectTree(repos, worktrees, new Set(['repo:repo-a']))
    expect(collapsedRepo.map((row) => row.key)).toEqual([
      'repo:repo-a',
      'repo:repo-b',
      'empty:repo-b'
    ])
    expect(collapsedRepo[0].type === 'repo' && collapsedRepo[0].collapsed).toBe(true)
    expect(collapsedRepo[0].type === 'repo' && collapsedRepo[0].childCount).toBe(4)

    const collapsedBranch = buildProjectTree(repos, worktrees, new Set(['worktree:child-a']))
    expect(collapsedBranch.map((row) => row.key)).toEqual([
      'repo:repo-a',
      'worktree:main-a',
      'worktree:child-a',
      'worktree:sibling-a',
      'repo:repo-b',
      'empty:repo-b'
    ])
    const child = collapsedBranch.find((row) => row.key === 'worktree:child-a')
    expect(child?.type === 'worktree' && child.collapsed).toBe(true)
    expect(child?.type === 'worktree' && child.childCount).toBe(1)
  })

  it('filters bot home folder workspaces and bot-owned worker workspaces from Projects', () => {
    const botWorktrees: ProjectTreeWorktree[] = [
      ...worktrees,
      {
        repoId: 'folder-workspace:bot-home-1',
        worktreeId: 'folder-workspace:bot-home-1',
        displayName: '生活助理',
        path: '/root/orca-data/bots/bot-1',
        workspaceKind: 'folder-workspace',
        botHome: true
      },
      {
        repoId: 'repo-a',
        worktreeId: 'worker-a',
        displayName: 'bot-worker',
        branch: 'worker',
        parentWorktreeId: 'main-a',
        botOwner: true
      },
      {
        repoId: 'folder-workspace:user-mobile-project',
        worktreeId: 'folder-workspace:user-mobile-project',
        displayName: 'mcode',
        path: '/sdcard/Download/mcode',
        workspaceKind: 'folder-workspace'
      }
    ]
    const rows = buildProjectTree(
      [
        ...repos,
        {
          id: 'folder-workspace:bot-home-1',
          displayName: '生活助理',
          path: '/root/orca-data/bots/bot-1'
        },
        {
          id: 'folder-workspace:user-mobile-project',
          displayName: 'mcode',
          path: '/sdcard/Download/mcode'
        }
      ],
      botWorktrees,
      new Set()
    )
    const keys = rows.map((row) => row.key)
    expect(keys).not.toContain('repo:folder-workspace:bot-home-1')
    expect(keys).not.toContain('worktree:folder-workspace:bot-home-1')
    expect(keys).not.toContain('worktree:worker-a')
    expect(rows.some((row) => row.type === 'repo' && row.repo.displayName === 'mcode')).toBe(true)
    expect(isBotPrivateWorkspace({ path: '/root/.orca/bots/abc' })).toBe(true)
    expect(isBotPrivateWorkspace({ path: 'C:\\Users\\me\\.orca\\bots\\abc' })).toBe(true)
    expect(isBotPrivateWorkspace({ path: '/sdcard/Download/mcode' })).toBe(false)
    expect(isBotPrivateWorkspace({ botHome: true })).toBe(true)
  })

  it('finds the primary worktree for repo-level child branches', () => {
    const primary = projectPrimaryWorktree(worktrees, 'repo-a')
    expect(primary?.worktreeId).toBe('main-a')
    expect(primary?.branch).toBe('main')
    const flagged = projectPrimaryWorktree(
      [
        {
          repoId: 'repo-a',
          worktreeId: 'main-a',
          displayName: 'main',
          branch: 'main',
          isMainWorktree: true
        },
        {
          repoId: 'repo-a',
          worktreeId: 'child-a',
          displayName: 'feature',
          branch: 'feature',
          parentWorktreeId: 'main-a'
        }
      ],
      'repo-a'
    )
    expect(flagged?.worktreeId).toBe('main-a')
    expect(flagged?.isMainWorktree).toBe(true)
  })

  it('hides only the main branch while keeping child branches visible and restorable', () => {
    const hidden = new Set(['repo-a'])
    const rows = buildProjectTree(repos, worktrees, new Set(), { hiddenPrimaryRepoIds: hidden })
    expect(rows.map((row) => `${row.type}:${row.depth}:${row.key}`)).toEqual([
      'repo:0:repo:repo-a',
      'worktree:1:worktree:child-a',
      'worktree:2:worktree:grand-a',
      'worktree:1:worktree:sibling-a',
      'repo:0:repo:repo-b',
      'empty:1:empty:repo-b'
    ])
    const child = rows.find((row) => row.key === 'worktree:child-a')
    expect(child?.type === 'worktree' && child.primary).toBe(false)
    const visible = visibleProjectWorktrees(worktrees, hidden)
    expect(visible.map((worktree) => worktree.worktreeId)).toEqual([
      'child-a',
      'grand-a',
      'sibling-a'
    ])

    const onlyMainRows = buildProjectTree([repos[0]!], [worktrees[0]!], new Set(), {
      hiddenPrimaryRepoIds: hidden
    })
    const empty = onlyMainRows.find((row) => row.type === 'empty')
    expect(empty?.type === 'empty' && empty.canRestorePrimary).toBe(true)
    expect(buildProjectTree([repos[0]!], [worktrees[0]!], new Set())[1]).toMatchObject({
      type: 'worktree',
      primary: true
    })
  })

  it('toggles a collapse key without mutating the previous set', () => {
    const before = new Set<string>()
    const opened = toggleCollapsedKey(before, 'repo:repo-a')
    expect([...before]).toEqual([])
    expect([...opened]).toEqual(['repo:repo-a'])
    const closed = toggleCollapsedKey(opened, 'repo:repo-a')
    expect([...closed]).toEqual([])
  })
})
