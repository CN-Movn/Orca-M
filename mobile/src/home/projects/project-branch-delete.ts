import { worktreeRemovalReplyTimeoutMs } from '../../../../src/shared/worktree/removal/archive-hook-removal-gate'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'

export type ChildBranchRemovalOutcome =
  | { accepted: true }
  | {
      accepted: false
      dirty: boolean
      message?: string
      kept?: 'listed' | 'unconfirmed'
    }

export type PrimaryBranchSleepOutcome = { accepted: true } | { accepted: false; message?: string }

export function buildChildBranchRemoveParams(worktreeId: string, force: boolean) {
  return {
    worktree: `id:${worktreeId}`,
    force,
    runHooks: false,
    waitForBackgroundRemoval: true
  }
}

export function isDirtyWorktreeRemovalMessage(message: string): boolean {
  return /uncommitted or untracked changes|contains modified or untracked files|use --force|working trees containing submodules|contains submodule|submodule repositories|unchecked/i.test(
    message
  )
}

/** Removes a child worktree on the host, keeping a dirty refusal distinct so the UI can offer a safe retry. */
export async function removeChildBranch(
  client: RpcClient,
  worktreeId: string,
  force: boolean
): Promise<ChildBranchRemovalOutcome> {
  try {
    const reply = await client.sendRequest(
      'worktree.rm',
      buildChildBranchRemoveParams(worktreeId, force),
      { timeoutMs: worktreeRemovalReplyTimeoutMs(false), failWhenDisconnected: true }
    )
    if (!reply.ok) {
      return {
        accepted: false,
        dirty: !force && isDirtyWorktreeRemovalMessage(reply.error.message),
        message: reply.error.message
      }
    }
    const result = reply.result
    if (result && typeof result === 'object') {
      if ('replacementCheckoutAtPath' in result && result.replacementCheckoutAtPath === true) {
        return { accepted: false, dirty: false, kept: 'listed' }
      }
      if (
        'replacementCheckoutUnconfirmed' in result &&
        result.replacementCheckoutUnconfirmed === true
      ) {
        return { accepted: false, dirty: false, kept: 'unconfirmed' }
      }
    }
    return { accepted: true }
  } catch (reason) {
    return {
      accepted: false,
      dirty: false,
      message: reason instanceof Error ? reason.message : String(reason)
    }
  }
}

/** Sleeps the main worktree so its chats and terminals close before the entry is hidden locally. */
export async function sleepPrimaryBranch(
  client: RpcClient,
  worktreeId: string
): Promise<PrimaryBranchSleepOutcome> {
  try {
    const reply = await client.sendRequest(
      'worktree.sleep',
      { worktree: `id:${worktreeId}`, markChatsAsleep: true },
      { timeoutMs: 60_000, failWhenDisconnected: true }
    )
    if (!reply.ok) {
      return { accepted: false, message: reply.error.message }
    }
    return { accepted: true }
  } catch (reason) {
    return {
      accepted: false,
      message: reason instanceof Error ? reason.message : String(reason)
    }
  }
}
