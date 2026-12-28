import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { StatusDot } from '../components/feedback/StatusDot'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { LocalHostStoragePaths, LocalHostState } from './local-host-bridge'
import { getLocalBrandConfig } from './local-mode-config'
import { getLocalRuntimeBridge, useLocalRuntimeSnapshot } from './local-runtime'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { OrcaMAppLogo, OrcaMIcon } from './ui/orcam-icon-adapter'

function engineStatusLabel(
  state: LocalHostState,
  connection: ReturnType<typeof useLocalRuntimeSnapshot>['hostConnectionState'],
  t: ReturnType<typeof useMobileTranslation>
): string {
  if (state.phase === 'error') {
    return t('orcam.runtime.status.error', '启动失败')
  }
  if (connection === 'connected') {
    return t('orcam.runtime.status.connected', '已连接')
  }
  if (state.phase === 'ready') {
    return t('orcam.runtime.status.connecting', '正在连接')
  }
  if (state.phase === 'installing_runtime') {
    return t('orcam.runtime.status.installing', '正在安装运行时')
  }
  if (state.phase === 'starting_orcad') {
    return t('orcam.runtime.status.starting', '正在启动引擎')
  }
  if (state.phase === 'stopping') {
    return t('orcam.runtime.status.stopping', '正在停止')
  }
  return t('orcam.runtime.status.idle', '未启动')
}

function phaseLabel(state: LocalHostState, t: ReturnType<typeof useMobileTranslation>): string {
  if (state.orcadPid !== null) {
    return t('orcam.runtime.pid', 'PID {{pid}}', { pid: state.orcadPid })
  }
  if (state.orcadReady) {
    return t('orcam.runtime.engineRunning', '运行中')
  }
  return t('orcam.runtime.engineStopped', '未运行')
}

export function useLocalStoragePaths(): LocalHostStoragePaths | null {
  const [paths, setPaths] = useState<LocalHostStoragePaths | null>(null)
  useEffect(() => {
    let active = true
    void getLocalRuntimeBridge()
      .getStoragePaths()
      .then((next) => {
        if (active) {
          setPaths(next)
        }
      })
      .catch(() => {
        if (active) {
          setPaths(null)
        }
      })
    return () => {
      active = false
    }
  }, [])
  return paths
}

export function LocalRuntimeCard({
  first = false,
  showPaths = true,
  onOpenAgents
}: {
  first?: boolean
  showPaths?: boolean
  onOpenAgents?: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const snapshot = useLocalRuntimeSnapshot()
  const brand = getLocalBrandConfig()
  const state = snapshot.hostState
  const [restarting, setRestarting] = useState(false)
  const paths = useLocalStoragePaths()
  const defaultProjectsRoot = resolveDefaultProjectsRoot(
    paths ?? { defaultProjectsRoot: undefined }
  )
  const busy =
    restarting ||
    state.phase === 'installing_runtime' ||
    state.phase === 'starting_orcad' ||
    state.phase === 'stopping'
  const status = engineStatusLabel(state, snapshot.hostConnectionState, t)
  const errorText = state.errorMessage ?? snapshot.lastError
  const logLines = [
    state.message,
    state.errorCode ? `error: ${state.errorCode}` : null,
    errorText
  ].filter((line): line is string => Boolean(line))
  const updatedAt = state.updatedAtMs ? new Date(state.updatedAtMs).toLocaleTimeString() : null

  const restartEngine = async () => {
    if (restarting) {
      return
    }
    setRestarting(true)
    try {
      await getLocalRuntimeBridge().restartOrcad()
    } catch (error) {
      Alert.alert(
        t('orcam.runtime.restartFailed', '重启本机引擎失败'),
        error instanceof Error ? error.message : String(error)
      )
    } finally {
      setRestarting(false)
    }
  }

  return (
    <>
      <SettingsSection
        first={first}
        separatorInset={LIST_LEADING_INSET}
        footer={
          state.phase === 'error' || snapshot.status === 'error'
            ? (errorText ?? t('orcam.runtime.errorFallback', '本机引擎运行异常，请尝试重启。'))
            : t(
                'orcam.runtime.footer',
                'Orca-M 在本机 PRoot 环境中运行 Orca 引擎，无需连接远程电脑。'
              )
        }
      >
        <ListRow
          title={brand.localHostTitle}
          subtitle={status}
          subtitleIcon={<StatusDot state={snapshot.hostConnectionState ?? 'disconnected'} />}
          leading={<OrcaMAppLogo size={24} />}
        />
        <ListRow
          title={t('orcam.runtime.version', '运行时版本')}
          value={state.runtimeVersion ?? t('orcam.runtime.unknown', '未知')}
          leading={<OrcaMIcon name="cpu" size={18} color={colors.textSecondary} />}
        />
        <ListRow
          title={t('orcam.runtime.engine', '本机引擎')}
          subtitle={phaseLabel(state, t)}
          leading={<OrcaMIcon name="engine" size={18} color={colors.textSecondary} />}
          disabled={busy}
          onPress={() => void restartEngine()}
          accessory={
            restarting ? <ActivityIndicator size="small" color={colors.textSecondary} /> : undefined
          }
        />
        <ListRow
          title={t('orcam.runtime.rootfs', 'PRoot 运行时')}
          value={
            state.rootfsReady
              ? t('orcam.runtime.ready', '已就绪')
              : t('orcam.runtime.notReady', '未就绪')
          }
          leading={<OrcaMIcon name="layers" size={18} color={colors.textSecondary} />}
        />
        <ListRow
          title={t('orcam.runtime.restart', '重启本机引擎')}
          leading={<OrcaMIcon name="refresh" size={18} color={colors.accentBlue} />}
          accent
          disabled={busy}
          busy={restarting}
          onPress={() => void restartEngine()}
        />
      </SettingsSection>

      {showPaths ? (
        <SettingsSection
          separatorInset={LIST_LEADING_INSET}
          footer={t(
            'orcam.runtime.defaultDirNote',
            '项目与克隆仓库默认保存在 {{dir}}；系统运行数据保留在 App 内部安全存储。',
            { dir: defaultProjectsRoot }
          )}
        >
          <ListRow
            title={t('orcam.runtime.defaultDir', '项目默认目录')}
            value={defaultProjectsRoot}
            leading={<OrcaMIcon name="folderOpen" size={18} color={colors.textSecondary} />}
          />
          {paths?.runtimeDir ? (
            <ListRow
              title={t('orcam.runtime.runtimeDir', '运行时目录')}
              subtitle={paths.runtimeDir}
              wrapTitle
              leading={<OrcaMIcon name="folder" size={18} color={colors.textSecondary} />}
            />
          ) : null}
        </SettingsSection>
      ) : null}

      <SettingsSection
        title={t('orcam.runtime.logsHeading', '运行日志')}
        separatorInset={LIST_LEADING_INSET}
        footer={t('orcam.runtime.logsFooter', '显示本机运行时最近一次状态与错误摘要。')}
      >
        {logLines.length > 0 ? (
          logLines.map((line, index) => (
            <View key={`${index}-${line}`}>
              <ListRow
                title={line}
                subtitle={updatedAt ? `${updatedAt}` : undefined}
                wrapTitle
                titleLines={3}
                leading={<OrcaMIcon name="file" size={18} color={colors.textSecondary} />}
              />
            </View>
          ))
        ) : (
          <ListRow
            title={t('orcam.runtime.noLogs', '暂无异常日志')}
            subtitle={
              updatedAt
                ? t('orcam.runtime.lastUpdated', '最近更新 {{time}}', { time: updatedAt })
                : undefined
            }
            leading={<OrcaMIcon name="check" size={18} color={colors.textSecondary} />}
          />
        )}
        {onOpenAgents ? (
          <ListRow
            title={t('orcam.runtime.agents', '智能体管理与更新')}
            leading={<OrcaMIcon name="agents" size={18} color={colors.textSecondary} />}
            navigates
            onPress={onOpenAgents}
          />
        ) : null}
      </SettingsSection>
    </>
  )
}
