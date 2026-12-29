import { describe, expect, it } from 'vitest'
import { buildChildBranchCreateParams, suggestChildBranchName } from './child-branch-create'

describe('Project child branch creation', () => {
  it('branches under the tapped worktree using the typed branch name', () => {
    const params = buildChildBranchCreateParams(
      { id: 'repo-a' },
      { worktreeId: 'main-a', branch: 'main' },
      { name: 'feature/child-branch', mutationId: 'm-1' }
    )
    expect(params).toMatchObject({
      repo: 'id:repo-a',
      name: 'feature/child-branch',
      displayName: 'feature/child-branch',
      displayNameKind: 'user',
      baseBranch: 'main',
      parentWorktree: 'main-a',
      setupDecision: 'skip',
      navigation: 'host',
      clientMutationId: 'm-1'
    })
  })

  it('auto-names an empty name from the parent branch and supports a repo-level branch', () => {
    expect(suggestChildBranchName('main', 0xab)).toBe('feature-00ab')
    expect(suggestChildBranchName('refs/heads/develop', 0x10)).toBe('develop-0010')
    const params = buildChildBranchCreateParams({ id: 'repo-a' }, null, {
      name: '   ',
      baseBranch: 'release'
    })
    expect(params.name).toMatch(/^release-[0-9a-f]{4}$/)
    expect(params.baseBranch).toBe('release')
    expect(params).not.toHaveProperty('parentWorktree')
    expect(typeof params.clientMutationId).toBe('string')
  })
})
