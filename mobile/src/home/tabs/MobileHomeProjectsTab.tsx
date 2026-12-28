import { useCallback, useMemo, useRef, useState, type ReactElement } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import {
  ChevronDown,
  ChevronRight,
  Ellipsis,
  FolderGit2,
  GitBranch,
  Plus
} from 'lucide-react-native'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { ActionSheetModal } from '../../components/sheets/ActionSheetModal'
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
import { getLocalBrandConfig, ORCAM_LOCAL_HOST_ID } from '../../orcam/local-mode-config'
import { DEFAULT_PROJECTS_ROOT } from '../../orcam/orcam-project-path'
import { OrcaMEmptyIllustration } from '../../orcam/ui/orcam-icon-adapter'
import type { MobileHomeData } from '../use-mobile-home-data'
import { MobileHomeTabHeader, useMobileHomeTabTitle } from './MobileHomeTabHeader'
import { projectsStylesSheet } from './mobile-home-projects-styles'
import { useWhileActive } from './use-while-active'
import {
  buildProjectTree,
  toggleCollapsedKey,
  type ProjectTreeRepo,
  type ProjectTreeRow,
  type ProjectTreeWorktree
} from '../projects/project-tree'

type WorktreeTarget = Extract<ProjectTreeRow, { type: 'worktree' }>

/** The Projects tab: every local project and its worktree tree, with project creation and import. */
export function MobileHomeProjectsTab(props: { data: MobileHomeData; active: boolean }) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(projectsStylesSheet)
  const { data, active } = props
  const host = useHostClient(ORCAM_LOCAL_HOST_ID)
  const connected = host.state === 'connected' && host.client !== null
  const router = data.router
  const openMobileSession = useOpenMobileSession()
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [chooserOpen, setChooserOpen] = useState(false)
  const pendingWay = useRef<AddProjectWay | null>(null)
  const [menuTarget, setMenuTarget] = useState<WorktreeTarget | null>(null)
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
              label: getLocalBrandConfig().localHostTitle,
              supportsCloneCancel: true
            }
          ]
        : [],
    [connected, host.client]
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
  const worktreeRows = liveInfo[ORCAM_LOCAL_HOST_ID]?.rows ?? []

  const repos = useMemo<ProjectTreeRepo[]>(
    () =>
      (repoQuery.data?.catalog ?? []).map((repo) => ({
        id: repo.id,
        displayName: repo.displayName,
        ...(repo.path ? { path: repo.path } : {})
      })),
    [repoQuery.data]
  )
  const worktrees = useMemo<ProjectTreeWorktree[]>(
    () =>
      worktreeRows.map((row) => ({
        worktreeId: row.worktreeId,
        displayName: row.displayName || row.branch || row.path,
        branch: row.branch,
        parentWorktreeId: row.parentWorktreeId ?? null,
        repoId: row.repoId
      })),
    [worktreeRows]
  )
  const shownTree = useMemo(
    () => buildProjectTree(repos, worktrees, collapsed),
    [collapsed, repos, worktrees]
  )

  const toggle = useCallback((key: string) => {
    setCollapsed((current) => toggleCollapsedKey(current, key))
  }, [])

  const pullToRefresh = () => {
    setRefreshing(true)
    void Promise.all([repoQuery.refetch(), data.refreshFeed()]).finally(() => setRefreshing(false))
  }

  const openWorktree = useCallback(
    (target: WorktreeTarget, destination: 'session' | 'files' | 'diff') => {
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

  const tabTitle = useMobileHomeTabTitle()
  const plus = (
    <NavBarButton
      icon={Plus}
      accessibilityLabel={t('orcam.projects.new', '新建项目')}
      disabled={!connected}
      onPress={() => setChooserOpen(true)}
    />
  )

  const loading =
    !data.hostCatalogLoaded || (connected && repoQuery.isLoading && repoQuery.data === undefined)
  const loadError =
    repoQuery.error instanceof Error
      ? repoQuery.error.message
      : repoQuery.error
        ? String(repoQuery.error)
        : null
  const isEmpty =
    connected && !loading && !loadError && repos.length === 0 && worktreeRows.length === 0

  let body: ReactElement
  if (!connected && data.hostCatalogLoaded) {
    body = (
      <View style={styles.stateWrap}>
        <MobileStateView
          loading={data.hostsConnecting}
          title={t('orcam.projects.connecting', '正在连接本机引擎…')}
          message={
            data.hostsConnecting
              ? undefined
              : t('orcam.projects.unavailable', '本机引擎启动后即可管理项目')
          }
        />
      </View>
    )
  } else if (loading) {
    body = (
      <View style={styles.stateWrap}>
        <MobileStateView loading title={t('orcam.projects.loading', '正在读取项目…')} />
      </View>
    )
  } else if (loadError) {
    body = (
      <View style={styles.stateWrap}>
        <MobileStateView
          title={t('orcam.projects.loadFailed', '读取项目失败')}
          message={loadError}
          action={{ label: t('common.retry', '重试'), onPress: () => void repoQuery.refetch() }}
        />
      </View>
    )
  } else if (isEmpty) {
    body = (
      <View style={styles.stateWrap}>
        <View style={styles.emptyCard}>
          <OrcaMEmptyIllustration kind="projects" size={72} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>{t('orcam.projects.empty', '还没有项目')}</Text>
          <Text style={styles.emptyBody}>
            {t('orcam.projects.emptyHint', '新建一个项目，或从手机目录导入已有文件夹')}
          </Text>
          <View style={styles.emptyActions}>
            <Pressable
              accessibilityRole="button"
              disabled={!connected}
              onPress={() => flow.open('create')}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>{t('orcam.projects.new', '新建项目')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!connected}
              onPress={() => flow.open('folder')}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryButtonText}>
                {t('orcam.projects.importFolder', '导入手机目录')}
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
        <View style={styles.treeGroup}>
          {shownTree.map((row, index) => {
            if (row.type === 'repo') {
              const repoIcon = row.repo.displayName
              return (
                <View key={row.key}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: !row.collapsed }}
                    onPress={() => toggle(row.key)}
                    style={({ pressed }) => [styles.repoRow, pressed && styles.pressed]}
                  >
                    {row.collapsed ? (
                      <ChevronRight size={16} color={colors.textMuted} />
                    ) : (
                      <ChevronDown size={16} color={colors.textMuted} />
                    )}
                    <FolderGit2 size={18} color={colors.textSecondary} />
                    <View style={styles.rowText}>
                      <Text style={styles.repoTitle} numberOfLines={1}>
                        {repoIcon}
                      </Text>
                      {row.repo.path ? (
                        <Text style={styles.repoPath} numberOfLines={1}>
                          {row.repo.path}
                        </Text>
                      ) : null}
                    </View>
                    {row.childCount > 0 ? <Text style={styles.count}>{row.childCount}</Text> : null}
                  </Pressable>
                  {index < shownTree.length - 1 ? <View style={styles.separator} /> : null}
                </View>
              )
            }
            if (row.type === 'empty') {
              return (
                <View key={row.key} style={styles.emptyProjectRow}>
                  <Text style={styles.emptyProjectText}>
                    {t('orcam.projects.noWorktrees', '暂无工作区')}
                  </Text>
                </View>
              )
            }
            const hasChildren = row.childCount > 0
            const branch = row.worktree.branch?.trim().replace(/^refs\/heads\//, '')
            return (
              <View key={row.key}>
                <View style={[styles.worktreeRow, { paddingLeft: 12 + (row.depth - 1) * 18 }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={row.worktree.displayName}
                    onPress={() => openWorktree(row, 'session')}
                    onLongPress={() => setMenuTarget(row)}
                    delayLongPress={350}
                    style={({ pressed }) => [styles.worktreeMain, pressed && styles.pressed]}
                  >
                    {hasChildren ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          row.collapsed
                            ? t('orcam.projects.expandBranch', '展开子工作区')
                            : t('orcam.projects.collapseBranch', '折叠子工作区')
                        }
                        hitSlop={8}
                        onPress={() => toggle(row.key)}
                      >
                        {row.collapsed ? (
                          <ChevronRight size={14} color={colors.textMuted} />
                        ) : (
                          <ChevronDown size={14} color={colors.textMuted} />
                        )}
                      </Pressable>
                    ) : (
                      <GitBranch size={14} color={colors.textMuted} />
                    )}
                    <View style={styles.rowText}>
                      <Text style={styles.worktreeTitle} numberOfLines={1}>
                        {row.worktree.displayName}
                      </Text>
                      {branch && branch !== row.worktree.displayName ? (
                        <Text style={styles.worktreeBranch} numberOfLines={1}>
                          {branch}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('orcam.projects.worktreeActions', '工作区操作')}
                    hitSlop={8}
                    onPress={() => setMenuTarget(row)}
                    style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
                  >
                    <Ellipsis size={18} color={colors.textMuted} />
                  </Pressable>
                </View>
                {index < shownTree.length - 1 ? <View style={styles.separator} /> : null}
              </View>
            )
          })}
        </View>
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
          title={t('orcam.projects.new', '新建项目')}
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
      <ActionSheetModal
        visible={menuTarget !== null}
        title={menuTarget?.worktree.displayName}
        onClose={() => setMenuTarget(null)}
        actions={[
          {
            id: 'session',
            label: t('orcam.projects.openSession', '打开会话'),
            onPress: () => menuTarget && openWorktree(menuTarget, 'session')
          },
          {
            id: 'files',
            label: t('orcam.projects.openFiles', '查看文件'),
            onPress: () => menuTarget && openWorktree(menuTarget, 'files')
          },
          {
            id: 'diff',
            label: t('orcam.projects.openDiff', '查看更改'),
            onPress: () => menuTarget && openWorktree(menuTarget, 'diff')
          }
        ]}
      />
    </>
  )
}
