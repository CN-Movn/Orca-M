import { useRouter } from 'expo-router'
import { Bot, Cpu, FolderOpen, RefreshCw, Smartphone } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert } from 'react-native'
import { StatusDot } from '../components/feedback/StatusDot'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { ConnectionState } from '../transport/connection/connection-state'
import type { LocalHostStoragePaths, LocalHostState } from './local-host-bridge'
import { getLocalBrandConfig } from './local-mode-config'
import { getLocalRuntimeBridge, useLocalRuntimeSnapshot } from './local-runtime'

function engineStatusLabel(
  state: LocalHostState,
  connection: ConnectionState | null,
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

export function LocalRuntimeSettingsScreen() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const router = useRouter()
  const snapshot = useLocalRuntimeSnapshot()
  const brand = getLocalBrandConfig()
  const state = snapshot.hostState
  const [restarting, setRestarting] = useState(false)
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

  const defaultProjectDir = paths?.defaultProjectDir ?? brand.defaultProjectDir
  const phase = state.phase
  const busy =
    restarting ||
    phase === 'installing_runtime' ||
    phase === 'starting_orcad' ||
    phase === 'stopping'
  const connectionState = snapshot.hostConnectionState
  const status = engineStatusLabel(state, connectionState, t)
  const errorText = state.errorMessage ?? snapshot.lastError

  return (
    <SettingsScreen title={brand.localHostTitle} onBack={() => router.back()}>
      <SettingsSection
        first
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
          subtitleIcon={<StatusDot state={connectionState ?? 'disconnected'} />}
          leading={<Smartphone size={18} color={colors.textSecondary} />}
        />
        <ListRow
          title={t('orcam.runtime.version', '运行时版本')}
          value={state.runtimeVersion ?? t('orcam.runtime.unknown', '未知')}
          leading={<Cpu size={18} color={colors.textSecondary} />}
        />
        <ListRow
          title={t('orcam.runtime.engine', '本机引擎')}
          subtitle={phaseLabel(state, t)}
          leading={<RefreshCw size={18} color={colors.textSecondary} />}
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
          leading={<Cpu size={18} color={colors.textSecondary} />}
        />
      </SettingsSection>

      <SettingsSection
        separatorInset={LIST_LEADING_INSET}
        footer={t(
          'orcam.runtime.defaultDirNote',
          '项目与工作区文件默认保存在 {{dir}}。新建工作区时仍可选择其他目录。',
          { dir: defaultProjectDir }
        )}
      >
        <ListRow
          title={t('orcam.runtime.defaultDir', '项目默认目录')}
          value={defaultProjectDir}
          leading={<FolderOpen size={18} color={colors.textSecondary} />}
        />
        {paths?.runtimeDir ? (
          <ListRow
            title={t('orcam.runtime.runtimeDir', '运行时目录')}
            subtitle={paths.runtimeDir}
            wrapTitle
            leading={<FolderOpen size={18} color={colors.textSecondary} />}
          />
        ) : null}
      </SettingsSection>

      <SettingsSection separatorInset={LIST_LEADING_INSET}>
        <ListRow
          title={t('orcam.runtime.agents', 'Agent 管理与更新')}
          leading={<Bot size={18} color={colors.textSecondary} />}
          navigates
          onPress={() => router.push('/orcam-local-agents')}
        />
        <ListRow
          title={t('orcam.runtime.restart', '重启本机引擎')}
          leading={<RefreshCw size={18} color={colors.accentBlue} />}
          accent
          disabled={busy}
          busy={restarting}
          onPress={() => void restartEngine()}
        />
      </SettingsSection>

      <SettingsNote>
        {t(
          'orcam.runtime.localOnlyNote',
          '本机模式已隐藏二维码配对、多主机选择、云端 Relay 与远程电脑更新入口。'
        )}
      </SettingsNote>
    </SettingsScreen>
  )
}
