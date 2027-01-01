import {
  Copy,
  FolderOpen,
  GitBranch,
  GitBranchPlus,
  MessageSquare,
  Trash2
} from 'lucide-react-native'
import { ActionSheetModal, type ActionSheetAction } from '../../components/sheets/ActionSheetModal'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import {
  projectMenuActionIds,
  worktreeMenuActionIds,
  type ProjectWorktreeActionTarget
} from '../projects/project-menus'
import type { ProjectTreeRepo, ProjectTreeWorktree } from '../projects/project-tree'

type RepoMenuProps = {
  repoMenu: ProjectTreeRepo | null
  repoMenuHasPrimary: boolean
  onCloseRepo: () => void
  onAddMainBranch: (repo: ProjectTreeRepo) => void
  onCopyRepoPath: (repo: ProjectTreeRepo) => void
  onDeleteProject: (repo: ProjectTreeRepo) => void
}

type WorktreeMenuProps = {
  worktreeMenu: ProjectWorktreeActionTarget | null
  onCloseWorktree: () => void
  onNewChildBranch: (repo: ProjectTreeRepo, worktree: ProjectTreeWorktree) => void
  onOpenWorktree: (
    target: ProjectWorktreeActionTarget,
    destination: 'session' | 'files' | 'diff'
  ) => void
  onDeleteWorktree: (target: ProjectWorktreeActionTarget) => void
}

/** Project-level and branch-level action sheets, each limited to its own hierarchy. */
export function ProjectMenuSheets(props: RepoMenuProps & WorktreeMenuProps) {
  const t = useMobileTranslation()
  const repo = props.repoMenu
  const projectActions: ActionSheetAction[] = repo
    ? projectMenuActionIds({
        hasVisiblePrimary: props.repoMenuHasPrimary,
        hasPath: Boolean(repo.path)
      }).map((id) => {
        if (id === 'add-main-branch') {
          return {
            id,
            label: t('orcam.projects.addMainBranch', 'Add main branch'),
            icon: GitBranchPlus,
            onPress: () => props.onAddMainBranch(repo)
          }
        }
        if (id === 'copy-path') {
          return {
            id,
            label: t('session.sheets.copyPath', 'Copy path'),
            icon: Copy,
            onPress: () => props.onCopyRepoPath(repo)
          }
        }
        return {
          id,
          label: t('orcam.projects.delete', 'Delete project'),
          icon: Trash2,
          destructive: true,
          onPress: () => props.onDeleteProject(repo)
        }
      })
    : []

  const target = props.worktreeMenu
  const worktreeActions: ActionSheetAction[] = target
    ? worktreeMenuActionIds({ primary: target.primary }).map((id) => {
        if (id === 'new-child-branch') {
          return {
            id,
            label: t('orcam.projects.newChildBranch', 'New child branch'),
            icon: GitBranchPlus,
            onPress: () => props.onNewChildBranch(target.repo, target.worktree)
          }
        }
        if (id === 'open-session') {
          return {
            id,
            label: t('orcam.projects.openSession', 'Open session'),
            icon: MessageSquare,
            onPress: () => props.onOpenWorktree(target, 'session')
          }
        }
        if (id === 'open-files') {
          return {
            id,
            label: t('orcam.projects.openFiles', 'View files'),
            icon: FolderOpen,
            onPress: () => props.onOpenWorktree(target, 'files')
          }
        }
        if (id === 'open-diff') {
          return {
            id,
            label: t('orcam.projects.openDiff', 'View changes'),
            icon: GitBranch,
            onPress: () => props.onOpenWorktree(target, 'diff')
          }
        }
        if (id === 'delete-main-branch') {
          return {
            id,
            label: t('orcam.projects.removeMainBranch', 'Remove main branch'),
            icon: Trash2,
            destructive: true,
            onPress: () => props.onDeleteWorktree(target)
          }
        }
        return {
          id,
          label: t('orcam.projects.deleteChildBranch', 'Delete child branch'),
          icon: Trash2,
          destructive: true,
          onPress: () => props.onDeleteWorktree(target)
        }
      })
    : []

  return (
    <>
      <ActionSheetModal
        visible={repo !== null}
        title={repo?.displayName}
        onClose={props.onCloseRepo}
        groupDestructive
        actions={projectActions}
      />
      <ActionSheetModal
        visible={target !== null}
        title={target?.worktree.displayName}
        onClose={props.onCloseWorktree}
        groupDestructive
        actions={worktreeActions}
      />
    </>
  )
}
