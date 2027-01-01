import { useState } from 'react'
import { Alert, Text } from 'react-native'
import { ConfirmModal } from '../../components/sheets/ConfirmModal'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { setPrimaryBranchHidden } from '../projects/hidden-primary'
import { removeChildBranch, sleepPrimaryBranch } from '../projects/project-branch-delete'
import type { ProjectTreeRepo, ProjectTreeWorktree } from '../projects/project-tree'
import { spacing, type, typography } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'

export type WorktreeDeleteTarget = {
  repo: ProjectTreeRepo
  worktree: ProjectTreeWorktree
  primary: boolean
}

/** Confirms removing the main branch entry (keeping files) or deleting a child worktree via orcad. */
export function ProjectWorktreeDeleteModal(props: {
  target: WorktreeDeleteTarget | null
  client: RpcClient | null
  onClose: () => void
  onRemoved: () => void | Promise<void>
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const [deleting, setDeleting] = useState(false)
  const target = props.target

  const close = () => {
    if (!deleting) {
      props.onClose()
    }
  }

  const confirmChildRemove = async (force: boolean) => {
    if (!target || !props.client || deleting) {
      return
    }
    const branchName = target.worktree.displayName
    setDeleting(true)
    try {
      const outcome = await removeChildBranch(props.client, target.worktree.worktreeId, force)
      if (outcome.accepted) {
        props.onClose()
        await props.onRemoved()
        return
      }
      if (outcome.dirty && !force) {
        setDeleting(false)
        Alert.alert(
          t('orcam.projects.forceDeleteTitle', 'Branch has uncommitted changes'),
          t(
            'orcam.projects.forceDeleteMessage',
            'Child branch {{name}} has uncommitted or untracked changes. Force deleting it will permanently discard those changes.',
            { name: branchName }
          ),
          [
            { text: t('common.cancel', 'Cancel'), style: 'cancel' },
            {
              text: t('orcam.projects.forceDelete', 'Force delete'),
              style: 'destructive',
              onPress: () => void confirmChildRemove(true)
            }
          ]
        )
        return
      }
      const keptMessage =
        outcome.kept === 'unconfirmed'
          ? t(
              'orcam.projects.deleteChildKeptUnconfirmed',
              'Could not check with Git, so Orca kept the workspace.'
            )
          : outcome.kept === 'listed'
            ? t(
                'orcam.projects.deleteChildKeptListed',
                'Git still lists a checkout at this path, so Orca kept the workspace.'
              )
            : outcome.message
      throw new Error(
        keptMessage || t('orcam.projects.deleteChildFailed', 'Could not delete child branch')
      )
    } catch (reason) {
      Alert.alert(
        t('orcam.projects.deleteChildFailed', 'Could not delete child branch'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setDeleting(false)
    }
  }

  const confirmPrimaryRemove = async () => {
    if (!target || !props.client || deleting) {
      return
    }
    setDeleting(true)
    try {
      const outcome = await sleepPrimaryBranch(props.client, target.worktree.worktreeId)
      if (!outcome.accepted) {
        throw new Error(
          outcome.message ||
            t('orcam.projects.removeMainBranchFailed', 'Could not remove the main branch')
        )
      }
      setPrimaryBranchHidden(target.repo.id, true)
      props.onClose()
      await props.onRemoved()
    } catch (reason) {
      Alert.alert(
        t('orcam.projects.removeMainBranchFailed', 'Could not remove the main branch'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setDeleting(false)
    }
  }

  const confirm = () => {
    if (target?.primary) {
      void confirmPrimaryRemove()
    } else {
      void confirmChildRemove(false)
    }
  }

  const name = target?.worktree.displayName ?? ''
  return (
    <ConfirmModal
      visible={target !== null}
      dismissible={!deleting}
      title={
        target?.primary
          ? t('orcam.projects.deleteMainTitle', 'Remove main branch?')
          : t('orcam.projects.deleteChildTitle', 'Delete child branch?')
      }
      message={
        target?.primary
          ? t(
              'orcam.projects.deleteMainMessage',
              'Remove the main branch workspace entry for {{name}} from Projects and close its sessions? The local project folder and Git repository will not be deleted. Child branches are unaffected.',
              { name }
            )
          : t(
              'orcam.projects.deleteChildMessage',
              'Delete child branch {{name}} and its workspace, and close its sessions? This cannot be undone.',
              { name }
            )
      }
      destructive
      confirmLabel={
        target?.primary
          ? t('orcam.projects.removeMainBranch', 'Remove main branch')
          : t('orcam.projects.deleteChildBranch', 'Delete child branch')
      }
      confirmInSheet={{ ready: !deleting, busy: deleting }}
      onConfirm={confirm}
      onCancel={close}
      details={
        target?.worktree.path ? (
          <Text selectable style={styles.path}>
            {target.worktree.path}
          </Text>
        ) : undefined
      }
    />
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  path: {
    ...type.meta,
    color: colors.textSecondary,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    fontFamily: typography.monoFamily
  }
}))
