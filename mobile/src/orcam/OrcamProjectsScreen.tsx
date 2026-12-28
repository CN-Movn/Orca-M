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
  hostRepoCatalogSchema,
  type HostRepoCatalogRow
} from '../host-screen/host-screen-reply-schema'
import { AddProjectView } from '../project-admission/AddProjectView'
import { useAddProjectFlow } from '../project-admission/use-add-project-flow'
import type { ProjectAdmissionHost } from '../project-admission/use-project-admission-hosts'
import { getLocalBrandConfig, ORCAM_LOCAL_HOST_ID } from './local-mode-config'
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
              label: getLocalBrandConfig().localHostTitle,
              supportsCloneCancel: true
            }
          ]
        : [],
    [connected, host.client]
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
        title={t('orcam.projects.title', '项目')}
        onBack={() => router.back()}
        trailing={
          <NavBarButton
            icon={RefreshIcon}
            accessibilityLabel={t('orcam.projects.refresh', '刷新项目')}
            busy={loading}
            disabled={loading || !connected}
            onPress={() => void loadRepos()}
          />
        }
      >
        <SettingsSection first separatorInset={LIST_LEADING_INSET}>
          <ListRow
            title={t('orcam.projects.defaultRoot', '项目默认父目录')}
            value={defaultProjectsRoot}
            leading={<OrcaMIcon name="folder" size={18} color={colors.textSecondary} />}
          />
          <ListRow
            title={t('orcam.projects.new', '新建项目')}
            subtitle={t('orcam.projects.newHint', '在 {{dir}} 创建新的 Git 仓库', {
              dir: defaultProjectsRoot
            })}
            leading={<OrcaMIcon name="projects" size={18} color={colors.textSecondary} />}
            navigates
            disabled={!connected}
            onPress={() => openDrawer('create')}
          />
          <ListRow
            title={t('orcam.projects.clone', '克隆 GitHub 仓库')}
            subtitle={t('orcam.projects.cloneHint', '从 URL 克隆到 {{dir}}', {
              dir: defaultProjectsRoot
            })}
            leading={<OrcaMIcon name="clone" size={18} color={colors.textSecondary} />}
            navigates
            disabled={!connected}
            onPress={() => openDrawer('clone')}
          />
        </SettingsSection>
        <SettingsSection
          title={t('orcam.projects.listHeading', '本机项目')}
          separatorInset={LIST_LEADING_INSET}
        >
          {!connected ? (
            <ListRow title={t('orcam.projects.offline', '正在等待本机引擎连接…')} />
          ) : loading && repos === null ? (
            <ListRow
              title={t('orcam.projects.loading', '正在读取项目…')}
              accessory={<ActivityIndicator size="small" color={colors.textSecondary} />}
            />
          ) : error ? (
            <ListRow
              title={t('orcam.projects.loadFailed', '读取项目失败')}
              subtitle={error}
              wrapTitle
              value={t('common.retry', '重试')}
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
                onPress={() => router.push(`/h/${encodeURIComponent(ORCAM_LOCAL_HOST_ID)}`)}
              />
            ))
          ) : (
            <ListRow
              title={t('orcam.projects.empty', '还没有项目')}
              subtitle={t(
                'orcam.projects.emptyHint',
                '使用上方「新建项目」或「克隆 GitHub 仓库」开始'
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
