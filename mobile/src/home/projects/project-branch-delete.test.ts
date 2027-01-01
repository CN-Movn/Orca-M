import { describe, expect, it, vi } from 'vitest'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import {
  buildChildBranchRemoveParams,
  isDirtyWorktreeRemovalMessage,
  removeChildBranch,
  sleepPrimaryBranch
} from './project-branch-delete'

function clientWithReply(reply: unknown) {
  const sendRequest = vi.fn().mockResolvedValue(reply)
  return { client: { sendRequest } as unknown as RpcClient, sendRequest }
}

describe('Project branch removal', () => {
  it('builds safe removal params and classifies dirty refusals', () => {
    expect(buildChildBranchRemoveParams('repo::feature', false)).toMatchObject({
      worktree: 'id:repo::feature',
      force: false,
      runHooks: false,
      waitForBackgroundRemoval: true
    })
    expect(buildChildBranchRemoveParams('repo::feature', true).force).toBe(true)
    expect(isDirtyWorktreeRemovalMessage('Worktree has uncommitted or untracked changes.')).toBe(
      true
    )
    expect(
      isDirtyWorktreeRemovalMessage(
        'This checkout contains submodule repositories, and Git refuses to remove it without force'
      )
    ).toBe(true)
    expect(isDirtyWorktreeRemovalMessage('Method not found')).toBe(false)
  })

  it('accepts a clean child removal and surfaces a dirty refusal for a safe retry', async () => {
    const ok = clientWithReply({ id: '1', ok: true, result: { removed: true, removing: false } })
    await expect(removeChildBranch(ok.client, 'repo::feature', false)).resolves.toEqual({
      accepted: true
    })
    expect(ok.sendRequest).toHaveBeenCalledWith(
      'worktree.rm',
      expect.objectContaining({ worktree: 'id:repo::feature', force: false }),
      expect.objectContaining({ failWhenDisconnected: true })
    )

    const dirty = clientWithReply({
      id: '2',
      ok: false,
      error: { code: 'internal', message: 'Worktree has uncommitted or untracked changes.' }
    })
    await expect(removeChildBranch(dirty.client, 'repo::feature', false)).resolves.toMatchObject({
      accepted: false,
      dirty: true,
      message: 'Worktree has uncommitted or untracked changes.'
    })
    await expect(removeChildBranch(dirty.client, 'repo::feature', true)).resolves.toMatchObject({
      accepted: false,
      dirty: false
    })
  })

  it('reports a checkout kept by Git instead of claiming the branch was deleted', async () => {
    const kept = clientWithReply({
      id: '3',
      ok: true,
      result: { replacementCheckoutAtPath: true }
    })
    await expect(removeChildBranch(kept.client, 'repo::feature', false)).resolves.toEqual({
      accepted: false,
      dirty: false,
      kept: 'listed'
    })
  })

  it('sleeps the main worktree before hiding its entry', async () => {
    const ok = clientWithReply({ id: '4', ok: true, result: { worktreeId: 'main-a' } })
    await expect(sleepPrimaryBranch(ok.client, 'main-a')).resolves.toEqual({ accepted: true })
    expect(ok.sendRequest).toHaveBeenCalledWith(
      'worktree.sleep',
      { worktree: 'id:main-a', markChatsAsleep: true },
      expect.objectContaining({ failWhenDisconnected: true })
    )

    const refused = clientWithReply({
      id: '5',
      ok: false,
      error: { code: 'refused', message: 'busy' }
    })
    await expect(sleepPrimaryBranch(refused.client, 'main-a')).resolves.toEqual({
      accepted: false,
      message: 'busy'
    })
  })
})
