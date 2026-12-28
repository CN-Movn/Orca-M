export type ProjectTreeRepo = {
  id: string
  displayName: string
  path?: string
}

export type ProjectTreeWorktree = {
  worktreeId: string
  displayName: string
  branch?: string
  parentWorktreeId?: string | null
  repoId?: string
}

export type ProjectTreeRow =
  | {
      type: 'repo'
      key: string
      repo: ProjectTreeRepo
      depth: 0
      childCount: number
      collapsed: boolean
    }
  | {
      type: 'worktree'
      key: string
      repo: ProjectTreeRepo
      worktree: ProjectTreeWorktree
      depth: number
      childCount: number
      collapsed: boolean
    }
  | {
      type: 'empty'
      key: string
      repo: ProjectTreeRepo
      depth: 1
    }

export function buildProjectTree(
  repos: readonly ProjectTreeRepo[],
  worktrees: readonly ProjectTreeWorktree[],
  collapsed: ReadonlySet<string>
): ProjectTreeRow[] {
  const repoById = new Map(repos.map((repo) => [repo.id, repo]))
  const byRepo = new Map<string, ProjectTreeWorktree[]>()
  for (const worktree of worktrees) {
    const repoId = worktree.repoId ?? ''
    const list = byRepo.get(repoId) ?? []
    list.push(worktree)
    byRepo.set(repoId, list)
  }
  // Worktrees whose catalog row is absent still belong to a visible project.
  const allRepos: ProjectTreeRepo[] = [...repos]
  for (const repoId of byRepo.keys()) {
    if (!repoId || repoById.has(repoId)) {
      continue
    }
    allRepos.push({ id: repoId, displayName: repoId })
  }
  allRepos.sort((left, right) => left.displayName.localeCompare(right.displayName))
  const rows: ProjectTreeRow[] = []
  for (const repo of allRepos) {
    const repoWorktrees = (byRepo.get(repo.id) ?? []).slice()
    const ids = new Set(repoWorktrees.map((item) => item.worktreeId))
    const childrenById = new Map<string, ProjectTreeWorktree[]>()
    const roots: ProjectTreeWorktree[] = []
    for (const worktree of repoWorktrees) {
      const parent = worktree.parentWorktreeId
      if (parent && ids.has(parent) && parent !== worktree.worktreeId) {
        const list = childrenById.get(parent) ?? []
        list.push(worktree)
        childrenById.set(parent, list)
      } else {
        roots.push(worktree)
      }
    }
    const repoKey = `repo:${repo.id}`
    const repoCollapsed = collapsed.has(repoKey)
    rows.push({
      type: 'repo',
      key: repoKey,
      repo,
      depth: 0,
      childCount: repoWorktrees.length,
      collapsed: repoCollapsed
    })
    if (repoCollapsed) {
      continue
    }
    if (roots.length === 0) {
      rows.push({ type: 'empty', key: `empty:${repo.id}`, repo, depth: 1 })
      continue
    }
    const visited = new Set<string>()
    const walk = (worktree: ProjectTreeWorktree, depth: number) => {
      if (visited.has(worktree.worktreeId)) {
        return
      }
      visited.add(worktree.worktreeId)
      const children = childrenById.get(worktree.worktreeId) ?? []
      const key = `worktree:${worktree.worktreeId}`
      const isCollapsed = collapsed.has(key)
      rows.push({
        type: 'worktree',
        key,
        repo,
        worktree,
        depth,
        childCount: children.length,
        collapsed: isCollapsed
      })
      if (isCollapsed) {
        return
      }
      for (const child of children) {
        walk(child, depth + 1)
      }
    }
    for (const root of roots) {
      walk(root, 1)
    }
  }
  return rows
}

export function toggleCollapsedKey(collapsed: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(collapsed)
  if (next.has(key)) {
    next.delete(key)
  } else {
    next.add(key)
  }
  return next
}
