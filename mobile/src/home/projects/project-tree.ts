import type { MobileRenderableRepoIcon } from '../../host-screen/host-screen-reply-schema'

export type ProjectTreeRepo = {
  id: string
  displayName: string
  path?: string
  botPrivate?: boolean
  repoIcon?: MobileRenderableRepoIcon | null
  badgeColor?: string
}

export type ProjectTreeWorktree = {
  worktreeId: string
  displayName: string
  branch?: string
  parentWorktreeId?: string | null
  repoId?: string
  path?: string
  workspaceKind?: string
  isMainWorktree?: boolean
  botHome?: boolean
  botOwner?: boolean
  updatedAt?: number
}

export type ProjectTreeRow =
  | {
      type: 'repo'
      key: string
      repo: ProjectTreeRepo
      depth: 0
      childCount: number
      collapsed: boolean
      primaryHidden: boolean
    }
  | {
      type: 'worktree'
      key: string
      repo: ProjectTreeRepo
      worktree: ProjectTreeWorktree
      depth: number
      childCount: number
      collapsed: boolean
      primary: boolean
    }
  | {
      type: 'empty'
      key: string
      repo: ProjectTreeRepo
      depth: 1
      canRestorePrimary: boolean
    }

export type ProjectTreeOptions = {
  hiddenPrimaryRepoIds?: ReadonlySet<string>
}

const BOT_PRIVATE_PATH = /(?:^|\/)(?:\.orca\/bots|orca-data\/bots)(?:\/|$)/

/** Bot homes and bot-dispatched workspaces live in the Bots tab, never in Projects. */
export function isBotPrivateWorkspace(source: {
  path?: string
  botHome?: boolean
  botOwner?: boolean
  botPrivate?: boolean
}): boolean {
  if (source.botHome === true || source.botOwner === true || source.botPrivate === true) {
    return true
  }
  const normalized = source.path?.replaceAll('\\', '/').trim().toLowerCase()
  return normalized ? BOT_PRIVATE_PATH.test(`/${normalized.replace(/^\/+/, '')}`) : false
}

function normalizedBranch(branch: string | undefined): string {
  return (branch ?? '').trim().replace(/^refs\/heads\//, '')
}

/** The repo row's primary worktree: marked main, else main/master, else the first root worktree. */
export function projectPrimaryWorktree(
  worktrees: readonly ProjectTreeWorktree[],
  repoId: string
): ProjectTreeWorktree | null {
  const own = worktrees.filter(
    (worktree) => worktree.repoId === repoId && !isBotPrivateWorkspace(worktree)
  )
  if (own.length === 0) {
    return null
  }
  const flagged = own.find((worktree) => worktree.isMainWorktree === true)
  if (flagged) {
    return flagged
  }
  const ids = new Set(own.map((worktree) => worktree.worktreeId))
  return (
    own.find((worktree) => normalizedBranch(worktree.branch) === 'main') ??
    own.find((worktree) => normalizedBranch(worktree.branch) === 'master') ??
    own.find((worktree) => !worktree.parentWorktreeId || !ids.has(worktree.parentWorktreeId)) ??
    null
  )
}

export function hiddenPrimaryWorktreeIds(
  worktrees: readonly ProjectTreeWorktree[],
  hiddenRepoIds: ReadonlySet<string> | undefined
): ReadonlySet<string> {
  const hidden = new Set<string>()
  if (!hiddenRepoIds || hiddenRepoIds.size === 0) {
    return hidden
  }
  for (const repoId of hiddenRepoIds) {
    const primary = projectPrimaryWorktree(worktrees, repoId)
    if (primary) {
      hidden.add(primary.worktreeId)
    }
  }
  return hidden
}

export function visibleProjectWorktrees(
  worktrees: readonly ProjectTreeWorktree[],
  hiddenRepoIds?: ReadonlySet<string>
): ProjectTreeWorktree[] {
  const hidden = hiddenPrimaryWorktreeIds(worktrees, hiddenRepoIds)
  return worktrees.filter(
    (worktree) => !isBotPrivateWorkspace(worktree) && !hidden.has(worktree.worktreeId)
  )
}

export function buildProjectTree(
  repos: readonly ProjectTreeRepo[],
  worktrees: readonly ProjectTreeWorktree[],
  collapsed: ReadonlySet<string>,
  options: ProjectTreeOptions = {}
): ProjectTreeRow[] {
  const hiddenRepoIds = options.hiddenPrimaryRepoIds
  const hiddenIds = hiddenPrimaryWorktreeIds(worktrees, hiddenRepoIds)
  const visibleWorktrees = worktrees.filter(
    (worktree) => !isBotPrivateWorkspace(worktree) && !hiddenIds.has(worktree.worktreeId)
  )
  const repoById = new Map(
    repos.filter((repo) => !isBotPrivateWorkspace(repo)).map((repo) => [repo.id, repo])
  )
  const byRepo = new Map<string, ProjectTreeWorktree[]>()
  for (const worktree of visibleWorktrees) {
    const repoId = worktree.repoId ?? ''
    const list = byRepo.get(repoId) ?? []
    list.push(worktree)
    byRepo.set(repoId, list)
  }
  const allRepos: ProjectTreeRepo[] = [...repoById.values()]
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
    const primaryId = projectPrimaryWorktree(worktrees, repo.id)?.worktreeId ?? null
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
      collapsed: repoCollapsed,
      primaryHidden: primaryId !== null && hiddenIds.has(primaryId)
    })
    if (repoCollapsed) {
      continue
    }
    if (roots.length === 0) {
      rows.push({
        type: 'empty',
        key: `empty:${repo.id}`,
        repo,
        depth: 1,
        canRestorePrimary: primaryId !== null && hiddenRepoIds?.has(repo.id) === true
      })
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
        collapsed: isCollapsed,
        primary: worktree.worktreeId === primaryId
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
