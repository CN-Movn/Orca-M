import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useRef, useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useHostClient } from '../transport/connection/host-client-hooks'
import {
  HOST_LIST_TARGET,
  NO_HOST_LIST_INPUT,
  hostWorktreeCatalogQuery
} from '../host-screen/catalog/host-list-queries'
import { useHostQuery } from '../query/host-query'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import { projectPrimaryWorktree, type ProjectTreeWorktree } from '../home/projects/project-tree'
import {
  hostRepoCatalogSchema,
  type HostRepoCatalogRow
} from '../host-screen/host-screen-reply-schema'
import { AddProjectView } from '../project-admission/AddProjectView'
import { useAddProjectFlow } from '../project-admission/use-add-project-flow'
import type { ProjectAdmissionHost } from '../project-admission/use-project-admission-hosts'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { useLocalStoragePaths } from './LocalRuntimeCard'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { OrcaMIcon, orcaMIconButton } from './ui/orcam-icon-adapter'

const RefreshIcon = orcaMIconButton('refresh')

type DrawerMode = 'create' | 'clone'

export function OrcamProjectsScreen() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const router = useRouter()
  const host = useHostClient(ORCAM_LOCAL_HOST_ID)
  const connected = host.state === 'connected'
  const openMobileSession = useOpenMobileSession()
  const worktreeQuery = useHostQuery(
    hostWorktreeCatalogQuery,
    { hostId: ORCAM_LOCAL_HOST_ID, client: host.client },
    HOST_LIST_TARGET,
    NO_HOST_LIST_INPUT,
    { enabled: connected }
  )
  const projectWorktrees = useMemo<ProjectTreeWorktree[]>(
    () =>
      (worktreeQuery.data?.worktrees ?? []).map((worktree) => ({
        worktreeId: worktree.worktreeId,
        displayName: worktree.displayName || worktree.branch || worktree.path,
        branch: worktree.branch,
        parentWorktreeId: worktree.parentWorktreeId ?? null,
        repoId: worktree.repoId,
        path: worktree.path
      })),
    [worktreeQuery.data]
  )
  const openRepo = useCallback(
    (repo: HostRepoCatalogRow) => {
      const primary = projectPrimaryWorktree(projectWorktrees, repo.id)
      if (primary) {
        openMobileSession({
          hostId: ORCAM_LOCAL_HOST_ID,
          worktreeId: primary.worktreeId,
          name: primary.displayName?.trim() || repo.displayName,
          standalone: true
        })
        return
      }
      router.push(`/h/${encodeURIComponent(ORCAM_LOCAL_HOST_ID)}`)
    },
    [openMobileSession, projectWorktrees, router]
  )
  const paths = useLocalStoragePaths()
  const defaultProjectsRoot = resolveDefaultProjectsRoot(paths ?? undefined)
  const [repos, setRepos] = useState<HostRepoCatalogRow[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [drawer, setDrawer] = useState<DrawerMode | null>(null)
  const loadRevision = useRef(0)

  const loadRepos = useCallback(async () => {
    if (!host.client || host.state !== 'connected') {
      return
    }
    const revision = ++loadRevision.current
    setLoading(true)
    setError(null)
    try {
      const reply = await host.client.sendRequest('repo.list', { deferInlineIcons: true })
      if (revision !== loadRevision.current) {
        return
      }
      if (!reply.ok) {
        throw new Error(reply.error.message)
      }
      setRepos(hostRepoCatalogSchema.parse(reply.result))
    } catch (reason) {
      if (revision === loadRevision.current) {
        setError(reason instanceof Error ? reason.message : String(reason))
      }
    } finally {
      if (revision === loadRevision.current) {
        setLoading(false)
      }
    }
  }, [host.client, host.state])

  useFocusEffect(
    useCallback(() => {
      void loadRepos()
      return () => {
        loadRevision.current += 1
      }
    }, [loadRepos])
  )

  const admissionHosts = useMemo<ProjectAdmissionHost[]>(
    () =>
      host.client && connected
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
    defaultParentOverride: defaultProjectsRoot,
    onAdded: () => {
      setDrawer(null)
      void loadRepos()
    },
    onExit: () => setDrawer(null)
  })

  const openDrawer = (mode: DrawerMode) => {
    if (!connected) {
      return
    }
    setDrawer(mode)
    flow.open(mode)
  }

  const busy = flow.folder.adding || flow.createForm.creating
  return (
    <>
      <SettingsScreen
        title={t('orcam.projects.title', 'Projects')}
        onBack={() => router.back()}
        trailing={
          <NavBarButton
            icon={RefreshIcon}
            accessibilityLabel={t('orcam.projects.refresh', 'Refresh projects')}
            busy={loading}
            disabled={loading || !connected}
            onPress={() => void loadRepos()}
          />
        }
      >
        <SettingsSection first separatorInset={LIST_LEADING_INSET}>
          <ListRow
            title={t('orcam.projects.defaultRoot', 'Default parent folder for projects')}
            value={defaultProjectsRoot}
            leading={<OrcaMIcon name="folder" size={18} color={colors.textSecondary} />}
          />
          <ListRow
            title={t('orcam.projects.new', 'New project')}
            leading={<OrcaMIcon name="projects" size={18} color={colors.textSecondary} />}
            navigates
            disabled={!connected}
            onPress={() => openDrawer('create')}
          />
          <ListRow
            title={t('orcam.projects.clone', 'Clone GitHub repository')}
            leading={<OrcaMIcon name="clone" size={18} color={colors.textSecondary} />}
            navigates
            disabled={!connected}
            onPress={() => openDrawer('clone')}
          />
        </SettingsSection>
        <SettingsSection
          title={t('orcam.projects.listHeading', 'Local projects')}
          separatorInset={LIST_LEADING_INSET}
        >
          {!connected ? (
            <ListRow title={t('orcam.projects.offline', 'Waiting for the local engine…')} />
          ) : loading && repos === null ? (
            <ListRow
              title={t('orcam.projects.loading', 'Loading projects…')}
              accessory={<ActivityIndicator size="small" color={colors.textSecondary} />}
            />
          ) : error ? (
            <ListRow
              title={t('orcam.projects.loadFailed', 'Could not load projects')}
              subtitle={error}
              wrapTitle
              value={t('common.retry', 'Retry')}
              onPress={() => void loadRepos()}
            />
          ) : repos && repos.length > 0 ? (
            repos.map((repo) => (
              <ListRow
                key={repo.id}
                title={repo.displayName}
                subtitle={repo.path}
                subtitleMono
                subtitleLines={2}
                wrapTitle
                titleLines={1}
                leading={<OrcaMIcon name="projects" size={18} color={colors.textSecondary} />}
                navigates
                onPress={() => openRepo(repo)}
              />
            ))
          ) : (
            <ListRow
              title={t('orcam.projects.empty', 'No projects yet')}
              subtitle={t(
                'orcam.projects.emptyHint',
                'Create a project or import a folder from your device'
              )}
              subtitleLines={2}
              wrapTitle
            />
          )}
        </SettingsSection>
      </SettingsScreen>
      <BottomDrawer
        visible={drawer !== null && flow.page !== null}
        onClose={() => {
          if (!busy) {
            flow.exit()
          }
        }}
        dragContentToDismiss={!busy}
      >
        <AddProjectView flow={flow} />
      </BottomDrawer>
    </>
  )
}
