import { useCallback, useMemo, useRef, useState, type ReactElement } from 'react'
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { Plus } from 'lucide-react-native'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { ProjectDeleteConfirmModal } from './ProjectDeleteConfirmModal'
import { ProjectWorktreeDeleteModal, type WorktreeDeleteTarget } from './ProjectWorktreeDeleteModal'
import { ListGroup } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useHostClient } from '../../transport/connection/host-client-hooks'
import {
  HOST_LIST_TARGET,
  NO_HOST_LIST_INPUT,
  hostRepoCatalogQuery
} from '../../host-screen/catalog/host-list-queries'
import { useHostQuery } from '../../query/host-query'
import { AddProjectChoices, type AddProjectWay } from '../../project-admission/AddProjectChoices'
import { AddProjectView } from '../../project-admission/AddProjectView'
import { useAddProjectFlow } from '../../project-admission/use-add-project-flow'
import { useAddProjectBackClaim } from '../../project-admission/use-add-project-back-claim'
import type { ProjectAdmissionHost } from '../../project-admission/use-project-admission-hosts'
import { ORCAM_LOCAL_HOST_ID } from '../../orcam/local-mode-config'
import { DEFAULT_PROJECTS_ROOT } from '../../orcam/orcam-project-path'
import { OrcaMEmptyIllustration } from '../../orcam/ui/orcam-icon-adapter'
import { worktreeCreateRun } from '../../new-workspace/creation/mobile-workspace-create-operations'
import type { MobileHomeData } from '../use-mobile-home-data'
import { MobileHomeTabHeader, useMobileHomeTabTitle } from './MobileHomeTabHeader'
import { ProjectTreeRows } from './ProjectTreeRows'
import { projectsStylesSheet } from './mobile-home-projects-styles'
import { useWhileActive } from './use-while-active'
import {
  buildProjectTree,
  isBotPrivateWorkspace,
  toggleCollapsedKey,
  type ProjectTreeRepo,
  type ProjectTreeRow,
  type ProjectTreeWorktree
} from '../projects/project-tree'
import { projectWorktreeActivities } from '../projects/project-activity'
import { buildChildBranchCreateParams } from '../projects/child-branch-create'
import { ChildBranchDrawer, type ChildBranchDraft } from '../projects/ChildBranchDrawer'
import { ProjectMenuSheets } from '../projects/ProjectMenuSheets'
import type { ProjectWorktreeActionTarget } from '../projects/project-menus'
import {
  clearHiddenPrimary,
  setPrimaryBranchHidden,
  useHiddenPrimaryRepos
} from '../projects/hidden-primary'
import { useSharedNow } from '../../hooks/use-now'

type WorktreeTarget = Extract<ProjectTreeRow, { type: 'worktree' }>
type WorktreeLike = Pick<ProjectWorktreeActionTarget, 'repo' | 'worktree'>

/** The Projects tab: user projects and their worktree tree, live activity and child branches. */
export function MobileHomeProjectsTab(props: { data: MobileHomeData; active: boolean }) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(projectsStylesSheet)
  const { data, active } = props
  const now = useSharedNow(30_000, active)
  const host = useHostClient(ORCAM_LOCAL_HOST_ID)
  const connected = host.state === 'connected' && host.client !== null
  const router = data.router
  const openMobileSession = useOpenMobileSession()
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const hiddenPrimary = useHiddenPrimaryRepos()
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [chooserOpen, setChooserOpen] = useState(false)
  const pendingWay = useRef<AddProjectWay | null>(null)
  const [menuWorktree, setMenuWorktree] = useState<ProjectWorktreeActionTarget | null>(null)
  const [menuRepo, setMenuRepo] = useState<ProjectTreeRepo | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProjectTreeRepo | null>(null)
  const [deleteWorktreeTarget, setDeleteWorktreeTarget] = useState<WorktreeDeleteTarget | null>(
    null
  )
  const [branchDraft, setBranchDraft] = useState<ChildBranchDraft | null>(null)
  const [creatingBranch, setCreatingBranch] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const repoQuery = useHostQuery(
    hostRepoCatalogQuery,
    { hostId: ORCAM_LOCAL_HOST_ID, client: host.client },
    HOST_LIST_TARGET,
    NO_HOST_LIST_INPUT,
    { enabled: connected && active }
  )

  const admissionHosts = useMemo<ProjectAdmissionHost[]>(
    () =>
      connected && host.client
        ? [
            {
              key: ORCAM_LOCAL_HOST_ID,
              client: host.client,
              label: t('orcam.localDevice', 'This device'),
              supportsCloneCancel: true
            }
          ]
        : [],
    [connected, host.client, t]
  )
  const flow = useAddProjectFlow({
    hosts: admissionHosts,
    defaultParentOverride: DEFAULT_PROJECTS_ROOT,
    onAdded: () => {
      void repoQuery.refetch()
      void data.refreshFeed()
    },
    onExit: () => undefined
  })
  useAddProjectBackClaim(flow)

  const liveInfo = useWhileActive(data.worktreeInfo, active)
  const hostInfo = liveInfo[ORCAM_LOCAL_HOST_ID]
  const worktreeRows = hostInfo?.rows ?? []
  const botHomeIds = useMemo(
    () => new Set(hostInfo?.botHomeWorktreeIds ?? []),
    [hostInfo?.botHomeWorktreeIds]
  )

  const repos = useMemo<ProjectTreeRepo[]>(
    () =>
      (repoQuery.data?.catalog ?? [])
        .filter((repo) => !isBotPrivateWorkspace({ path: repo.path }))
        .map((repo) => ({
          id: repo.id,
          displayName: repo.displayName,
          ...(repo.path ? { path: repo.path } : {}),
          ...(repo.repoIcon ? { repoIcon: repo.repoIcon } : {}),
          ...(repo.badgeColor ? { badgeColor: repo.badgeColor } : {})
        })),
    [repoQuery.data]
  )
  const worktrees = useMemo<ProjectTreeWorktree[]>(
    () =>
      worktreeRows
        .map((row) => {
          const updatedAt = Math.max(
            row.lastActivityAt ?? 0,
            row.lastOutputAt ?? 0,
            row.createdAt ?? 0
          )
          return {
            worktreeId: row.worktreeId,
            displayName: row.displayName || row.branch || row.path,
            branch: row.branch,
            parentWorktreeId: row.parentWorktreeId ?? null,
            repoId: row.repoId,
            path: row.path,
            ...(row.workspaceKind ? { workspaceKind: row.workspaceKind } : {}),
            isMainWorktree: row.isMainWorktree === true,
            botHome: row.botHome === true || botHomeIds.has(row.worktreeId),
            botOwner: row.botOwner != null,
            ...(updatedAt > 0 ? { updatedAt } : {})
          }
        })
        .filter((row) => !isBotPrivateWorkspace(row)),
    [botHomeIds, worktreeRows]
  )
  const shownTree = useMemo(
    () =>
      buildProjectTree(repos, worktrees, collapsed, {
        hiddenPrimaryRepoIds: hiddenPrimary.repoIds
      }),
    [collapsed, hiddenPrimary.repoIds, repos, worktrees]
  )
  const activities = useMemo(() => projectWorktreeActivities(hostInfo, now), [hostInfo, now])

  const toggle = useCallback((key: string) => {
    setCollapsed((current) => toggleCollapsedKey(current, key))
  }, [])

  const pullToRefresh = () => {
    setRefreshing(true)
    void Promise.all([repoQuery.refetch(), data.refreshFeed()]).finally(() => setRefreshing(false))
  }

  const openWorktree = useCallback(
    (target: WorktreeLike, destination: 'session' | 'files' | 'diff') => {
      const worktreeId = target.worktree.worktreeId
      const name =
        target.worktree.displayName.trim() || target.worktree.branch || target.repo.displayName
      if (destination === 'session') {
        openMobileSession({
          hostId: ORCAM_LOCAL_HOST_ID,
          worktreeId,
          name,
          standalone: true
        })
      } else if (destination === 'files') {
        router.push({
          pathname: '/h/[hostId]/files/[worktreeId]',
          params: { hostId: ORCAM_LOCAL_HOST_ID, worktreeId, name }
        })
      } else {
        router.push({
          pathname: '/h/[hostId]/source-control/[worktreeId]',
          params: { hostId: ORCAM_LOCAL_HOST_ID, worktreeId, name }
        })
      }
    },
    [openMobileSession, router]
  )

  const openWorktreeSession = useCallback(
    (target: WorktreeTarget) => openWorktree(target, 'session'),
    [openWorktree]
  )

  const startChildBranch = useCallback(
    (repo: ProjectTreeRepo, parent: ProjectTreeWorktree | null) => {
      setMenuWorktree(null)
      setMenuRepo(null)
      setBranchDraft({
        repo,
        parent,
        name: ''
      })
    },
    []
  )

  const restorePrimaryBranch = useCallback((repo: ProjectTreeRepo) => {
    setPrimaryBranchHidden(repo.id, false)
    setMenuRepo(null)
  }, [])

  const copyRepoPath = useCallback((repo: ProjectTreeRepo) => {
    if (repo.path) {
      void Clipboard.setStringAsync(repo.path)
    }
  }, [])

  const deleteProject = useCallback((repo: ProjectTreeRepo) => {
    setDeleteTarget(repo)
    setMenuRepo(null)
  }, [])

  const deleteWorktree = useCallback((target: ProjectWorktreeActionTarget) => {
    setDeleteWorktreeTarget(target)
    setMenuWorktree(null)
  }, [])

  const submitChildBranch = async () => {
    if (!branchDraft || !host.client || creatingBranch) {
      return
    }
    setCreatingBranch(true)
    try {
      const params = buildChildBranchCreateParams(branchDraft.repo, branchDraft.parent, {
        name: branchDraft.name
      })
      const created = worktreeCreateRun.interpret(
        await worktreeCreateRun.request(host.client, params)
      )
      const createdId = created.worktree.id
      if (!createdId) {
        throw new Error(t('orcam.projects.createBranchFailed', 'Could not create child branch'))
      }
      setBranchDraft(null)
      await Promise.all([repoQuery.refetch(), data.refreshFeed()])
    } catch (reason) {
      Alert.alert(
        t('orcam.projects.createBranchFailed', 'Could not create child branch'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setCreatingBranch(false)
    }
  }

  const tabTitle = useMobileHomeTabTitle()
  const plus = (
    <NavBarButton
      icon={Plus}
      accessibilityLabel={t('orcam.projects.new', 'New project')}
      disabled={!connected}
      onPress={() => setChooserOpen(true)}
    />
  )

  const loading =
    !data.hostCatalogLoaded ||
    (connected && repoQuery.isLoading && repoQuery.data === undefined) ||
    (connected && !hiddenPrimary.loaded)
  const loadError =
    repoQuery.error instanceof Error
      ? repoQuery.error.message
      : repoQuery.error
        ? String(repoQuery.error)
        : null
  const isEmpty =
    connected && !loading && !loadError && repos.length === 0 && worktrees.length === 0

  let body: ReactElement
  if (!connected && data.hostCatalogLoaded) {
    body = (
      <View style={styles.stateWrap}>
        <MobileStateView
          loading={data.hostsConnecting}
          title={t('orcam.projects.connecting', 'Connecting to the local engine…')}
          message={
            data.hostsConnecting
              ? undefined
              : t(
                  'orcam.projects.unavailable',
                  'Projects will be available when the local engine starts'
                )
          }
        />
      </View>
    )
  } else if (loading) {
    body = (
      <View style={styles.stateWrap}>
        <MobileStateView loading title={t('orcam.projects.loading', 'Loading projects…')} />
      </View>
    )
  } else if (loadError) {
    body = (
      <View style={styles.stateWrap}>
        <MobileStateView
          title={t('orcam.projects.loadFailed', 'Could not load projects')}
          message={loadError}
          action={{ label: t('common.retry', 'Retry'), onPress: () => void repoQuery.refetch() }}
        />
      </View>
    )
  } else if (isEmpty) {
    body = (
      <View style={styles.stateWrap}>
        <View style={styles.emptyCard}>
          <OrcaMEmptyIllustration kind="projects" size={72} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>{t('orcam.projects.empty', 'No projects yet')}</Text>
          <Text style={styles.emptyBody}>
            {t('orcam.projects.emptyHint', 'Create a project or import a folder from your device')}
          </Text>
          <View style={styles.emptyActions}>
            <Pressable
              accessibilityRole="button"
              disabled={!connected}
              onPress={() => flow.open('create')}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>{t('orcam.projects.new', 'New project')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!connected}
              onPress={() => flow.open('folder')}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryButtonText}>
                {t('orcam.projects.importFolder', 'Import folder')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    )
  } else {
    body = (
      <ScrollView
        {...tabTitle.scrollProps}
        contentContainerStyle={[
          styles.content,
          isWideLayout && { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' }
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={pullToRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.textSecondary]}
          />
        }
      >
        <ProjectTreeRows
          shownTree={shownTree}
          activities={activities}
          now={now}
          onToggle={toggle}
          onOpenWorktree={openWorktreeSession}
          onOpenWorktreeMenu={setMenuWorktree}
          onOpenRepoMenu={setMenuRepo}
          onRestorePrimary={restorePrimaryBranch}
        />
      </ScrollView>
    )
  }

  return (
    <>
      <MobileHomeTabHeader
        title={t('home.tabs.projects', 'Projects')}
        tabTitle={tabTitle}
        trailing={plus}
      />
      {body}
      <BottomDrawer
        visible={chooserOpen}
        onClose={() => setChooserOpen(false)}
        onAfterClose={() => {
          const way = pendingWay.current
          pendingWay.current = null
          if (way) {
            flow.open(way)
          }
        }}
      >
        <SheetHeader
          title={t('orcam.projects.new', 'New project')}
          onClose={() => setChooserOpen(false)}
        />
        <ListGroup style={styles.chooserGroup}>
          <AddProjectChoices
            onPick={(way) => {
              pendingWay.current = way
              setChooserOpen(false)
            }}
          />
        </ListGroup>
      </BottomDrawer>
      <BottomDrawer
        visible={flow.page !== null}
        onClose={() => flow.exit()}
        dragContentToDismiss={!(flow.folder.adding || flow.createForm.creating)}
      >
        <AddProjectView flow={flow} />
      </BottomDrawer>
      <ProjectMenuSheets
        repoMenu={menuRepo}
        repoMenuHasPrimary={menuRepo ? !hiddenPrimary.repoIds.has(menuRepo.id) : true}
        worktreeMenu={menuWorktree}
        onCloseRepo={() => setMenuRepo(null)}
        onCloseWorktree={() => setMenuWorktree(null)}
        onAddMainBranch={restorePrimaryBranch}
        onCopyRepoPath={copyRepoPath}
        onDeleteProject={deleteProject}
        onNewChildBranch={startChildBranch}
        onOpenWorktree={(target, destination) => openWorktree(target, destination)}
        onDeleteWorktree={deleteWorktree}
      />
      <ProjectDeleteConfirmModal
        key={deleteTarget?.id ?? 'none'}
        target={deleteTarget}
        client={host.client}
        onClose={() => setDeleteTarget(null)}
        onRemoved={(repo) => {
          clearHiddenPrimary(repo.id)
          return Promise.all([repoQuery.refetch(), data.refreshFeed()]).then(() => {})
        }}
      />
      <ProjectWorktreeDeleteModal
        key={
          deleteWorktreeTarget
            ? `${deleteWorktreeTarget.repo.id}:${deleteWorktreeTarget.worktree.worktreeId}`
            : 'none'
        }
        target={deleteWorktreeTarget}
        client={host.client}
        onClose={() => setDeleteWorktreeTarget(null)}
        onRemoved={() => Promise.all([repoQuery.refetch(), data.refreshFeed()]).then(() => {})}
      />
      <ChildBranchDrawer
        draft={branchDraft}
        creating={creatingBranch}
        onChangeName={(name) =>
          setBranchDraft((current) => (current ? { ...current, name } : current))
        }
        onClose={() => setBranchDraft(null)}
        onSubmit={() => void submitChildBranch()}
      />
    </>
  )
}
