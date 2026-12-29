import type { WorkspaceCreateParams } from '../../new-workspace/creation/workspace-create-params'
import type { ProjectTreeRepo, ProjectTreeWorktree } from './project-tree'

export type ChildBranchInput = {
  name?: string | null
  baseBranch?: string | null
  parentWorktreeId?: string | null
  mutationId?: string | null
}

export function suggestChildBranchName(
  parentBranch: string | null | undefined,
  seed = Date.now()
): string {
  const base = (parentBranch?.trim() || 'main').replace(/^refs\/heads\//, '')
  const safeBase = base === 'main' || base === 'master' ? 'feature' : base
  const suffix = Math.abs(seed % 0xffff)
    .toString(16)
    .padStart(4, '0')
  return `${safeBase}-${suffix}`
}

/** A child workspace always branches from the branch the user tapped. */
export function buildChildBranchCreateParams(
  repo: Pick<ProjectTreeRepo, 'id'>,
  parent: Pick<ProjectTreeWorktree, 'worktreeId' | 'branch'> | null,
  input: ChildBranchInput
): WorkspaceCreateParams {
  const baseBranch =
    (input.baseBranch ?? parent?.branch ?? 'main').trim().replace(/^refs\/heads\//, '') || 'main'
  const name = (input.name ?? '').trim() || suggestChildBranchName(baseBranch)
  const parentWorktreeId = input.parentWorktreeId ?? parent?.worktreeId ?? null
  return {
    repo: `id:${repo.id}`,
    name,
    ...(input.name?.trim() ? { displayName: name, displayNameKind: 'user' as const } : {}),
    baseBranch,
    ...(parentWorktreeId ? { parentWorktree: parentWorktreeId } : {}),
    setupDecision: 'skip',
    activate: false,
    navigation: 'host',
    clientMutationId:
      input.mutationId?.trim() ||
      `child-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  } as WorkspaceCreateParams
}

export function childBranchTargetForRepo(
  repo: ProjectTreeRepo,
  worktrees: readonly ProjectTreeWorktree[],
  primary: ProjectTreeWorktree | null
): Pick<ProjectTreeWorktree, 'worktreeId' | 'branch'> | null {
  if (primary) {
    return { worktreeId: primary.worktreeId, branch: primary.branch ?? 'main' }
  }
  const first = worktrees.find((worktree) => worktree.repoId === repo.id)
  return first ? { worktreeId: first.worktreeId, branch: first.branch ?? 'main' } : null
}
