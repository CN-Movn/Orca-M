import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { isAgentCliUpdateAgent } from '../../../src/shared/agent-launch/installation/agent-cli-update'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { spacing } from '../theme/mobile-theme'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { preflightRefreshAgentsRead } from '../session/agent-launch/mobile-agent-detection-operations'
import {
  checkHostAgentCliUpdates,
  runHostAgentCliUpdate,
  useHostAgentCliUpdates
} from '../host-screen/identity/updates/host-agent-cli-updates'
import { getLocalHostBridge } from './local-host-bridge'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { useLocalRuntimeSnapshot } from './local-runtime'
import {
  mergeOrcamAgents,
  planAgentCardPress,
  planAgentPrimaryAction,
  type OrcamAgentRow,
  type OrcamInstallableAgentId,
  type OrcamOrcadUpdate
} from './orcam-agent-merge'
import {
  HostSwitchRow,
  PreferenceChoiceRow,
  PreferenceSwitchRow,
  useOrcamHostSettings
} from './orcam-host-settings'
import { readOrcamInstalledAgents } from './orcam-rpc'
import { InstalledAgentCard } from './LocalAgentCard'
import { OrcaMBrandMark, orcaMIconButton } from './ui/orcam-icon-adapter'

const RefreshIcon = orcaMIconButton('refresh')

export function LocalAgentsScreen() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const router = useRouter()
  const host = useHostClient(ORCAM_LOCAL_HOST_ID)
  const hostSettings = useOrcamHostSettings()
  const runtime = useLocalRuntimeSnapshot()
  const cliUpdates = useHostAgentCliUpdates(ORCAM_LOCAL_HOST_ID)
  const [snapshot, setSnapshot] = useState<{
    installed: string[]
    defaultAgent: string | null
    disabledAgents: string[]
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingInstall, setPendingInstall] = useState<OrcamInstallableAgentId | null>(null)
  const [pendingDefault, setPendingDefault] = useState<string | null>(null)
  const [pendingUpdate, setPendingUpdate] = useState<string | null>(null)

  const loadOrcad = useCallback(
    async (refreshPath: boolean) => {
      if (!host.client || host.state !== 'connected') {
        return
      }
      setError(null)
      try {
        if (refreshPath) {
          try {
            const reply = await preflightRefreshAgentsRead.request(host.client)
            preflightRefreshAgentsRead.interpret(reply)
          } catch {
            // Older hosts refresh through preflight.installedAgents itself.
          }
        }
        const next = await readOrcamInstalledAgents(host.client)
        setSnapshot({
          installed: next.installed,
          defaultAgent: next.defaultAgent,
          disabledAgents: next.disabledAgents
        })
        void checkHostAgentCliUpdates(ORCAM_LOCAL_HOST_ID, host.client, {
          force: refreshPath
        }).catch(() => undefined)
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : String(reason))
      }
    },
    [host.client, host.state]
  )

  const refresh = useCallback(async () => {
    if (loading) {
      return
    }
    setLoading(true)
    try {
      await Promise.all([
        loadOrcad(true),
        hostSettings.reload(),
        getLocalHostBridge()
          .refreshAgents()
          .catch(() => undefined)
      ])
    } finally {
      setLoading(false)
    }
  }, [hostSettings, loadOrcad, loading])

  useFocusEffect(
    useCallback(() => {
      void loadOrcad(false)
      return undefined
    }, [loadOrcad])
  )

  const updates = useMemo<OrcamOrcadUpdate[]>(
    () =>
      cliUpdates.updates.map((update) => ({
        agent: update.agent,
        installedVersion: update.installedVersion,
        latestVersion: update.latestVersion,
        runnable: update.runnable
      })),
    [cliUpdates.updates]
  )
  const rows = useMemo(
    () =>
      mergeOrcamAgents({
        orcad: {
          installed: snapshot?.installed ?? [],
          defaultAgent: snapshot?.defaultAgent ?? null,
          updates
        },
        local: {
          phase: runtime.hostState.phase,
          agents: runtime.hostState.agents.map((agent) => ({
            id: agent.id,
            updating: agent.updating,
            version: agent.version
          }))
        }
      }),
    [runtime.hostState.agents, runtime.hostState.phase, snapshot, updates]
  )
  const installedRows = rows.filter((row) => row.installed)
  const installableRows = rows.filter((row) => !row.installed && row.installable)

  const selectDefault = async (row: OrcamAgentRow) => {
    if (!host.client || pendingDefault) {
      return
    }
    const action = planAgentCardPress(row)
    if (action.kind !== 'set-default') {
      return
    }
    setPendingDefault(row.id)
    try {
      const accepted = await hostSettings.update({ defaultTuiAgent: row.id })
      if (!accepted) {
        throw new Error(hostSettings.error ?? '本机引擎拒绝了默认智能体设置')
      }
      await loadOrcad(false)
    } catch (reason) {
      Alert.alert(
        t('orcam.agents.setDefaultFailed', '切换默认智能体失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setPendingDefault(null)
    }
  }

  const installAgent = async (row: OrcamAgentRow) => {
    const action = planAgentPrimaryAction(row)
    if (action.kind !== 'install' || pendingInstall) {
      return
    }
    setPendingInstall(action.agent)
    try {
      await getLocalHostBridge().installAgentBinary(action.agent)
      await loadOrcad(true)
    } catch (reason) {
      Alert.alert(
        t('orcam.agents.installFailed', '安装失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setPendingInstall(null)
    }
  }

  const updateAgent = async (row: OrcamAgentRow) => {
    if (!host.client || !isAgentCliUpdateAgent(row.id) || pendingUpdate) {
      return
    }
    setPendingUpdate(row.id)
    try {
      await runHostAgentCliUpdate(ORCAM_LOCAL_HOST_ID, host.client, row.id)
      await loadOrcad(true)
    } catch (reason) {
      Alert.alert(
        t('orcam.agents.updateFailed', '更新失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setPendingUpdate(null)
    }
  }

  const runtimeReady = runtime.hostState.phase === 'ready'
  return (
    <SettingsScreen
      title={t('orcam.agents.title', '智能体')}
      onBack={() => router.back()}
      trailing={
        <NavBarButton
          icon={RefreshIcon}
          accessibilityLabel={t('orcam.agents.refresh', '刷新智能体状态')}
          busy={loading}
          disabled={loading || host.state !== 'connected'}
          onPress={() => void refresh()}
        />
      }
    >
      {host.state !== 'connected' || error ? (
        <SettingsNote error>
          {error ?? t('orcam.agents.notConnected', '本机引擎连接后将自动显示可用的智能体。')}
        </SettingsNote>
      ) : null}

      <SettingsSection
        title={t('orcam.agents.installedHeading', '已安装')}
        separatorInset={LIST_LEADING_INSET}
      >
        {snapshot === null && host.state === 'connected' ? (
          <ListRow
            title={t('orcam.agents.loading', '正在读取智能体状态…')}
            accessory={<ActivityIndicator size="small" color={colors.textSecondary} />}
          />
        ) : installedRows.length === 0 ? (
          <ListRow
            title={t('orcam.agents.noneInstalled', '尚未安装智能体')}
            subtitle={t(
              'orcam.agents.noneInstalledHint',
              '可在下方一键安装 OpenCode、Codex 或 Antigravity'
            )}
            subtitleLines={1}
            wrapTitle
          />
        ) : (
          <View style={styles.agentCards}>
            {installedRows.map((row) => (
              <InstalledAgentCard
                key={row.id}
                row={row}
                pendingDefault={pendingDefault === row.id}
                pendingUpdate={pendingUpdate === row.id}
                onSelect={() => void selectDefault(row)}
                onUpdate={() => void updateAgent(row)}
                onAccounts={() =>
                  router.push(row.accountPath as `/orcam-accounts?hostId=${string}`)
                }
              />
            ))}
          </View>
        )}
      </SettingsSection>

      <SettingsSection
        title={t('orcam.agents.installableHeading', '可安装的智能体')}
        separatorInset={LIST_LEADING_INSET}
        footer={
          !runtimeReady
            ? (runtime.hostState.errorMessage ??
              runtime.lastError ??
              t('orcam.agents.runtimeUnavailable', '本机引擎尚未就绪，暂时无法安装或更新。'))
            : undefined
        }
      >
        {installableRows.length === 0 ? (
          <ListRow
            title={t('orcam.agents.allInstallableReady', 'OpenCode、Codex、Antigravity 均已安装')}
          />
        ) : (
          installableRows.map((row) => (
            <ListRow
              key={row.id}
              title={row.name}
              leading={
                <OrcaMBrandMark brand={row.id as 'opencode' | 'codex' | 'antigravity'} size={24} />
              }
              value={
                pendingInstall === row.id
                  ? t('orcam.agents.installing', '安装中…')
                  : t('orcam.agents.install', '安装')
              }
              valueColor={pendingInstall === row.id ? colors.textMuted : colors.accentBlue}
              busy={pendingInstall === row.id}
              disabled={!runtimeReady || pendingInstall !== null}
              accessibilityLabel={`${row.name}, ${t('orcam.agents.install', '安装')}`}
              onPress={() => void installAgent(row)}
            />
          ))
        )}
      </SettingsSection>

      <SettingsSection title={t('orcam.agents.behaviorHeading', '偏好与保活')}>
        <HostSwitchRow
          host={hostSettings}
          settingKey="codexShareHistoryAcrossAccounts"
          title={t('orcam.agents.shareCodexHistory', '跨 Codex 账号共享历史')}
          subtitle={t('orcam.agents.shareCodexHistoryHint', '多个账号共用会话历史')}
          fallback
        />
        <HostSwitchRow
          host={hostSettings}
          settingKey="agentStatusHooksEnabled"
          title={t('orcam.agents.statusHooks', '智能体状态钩子')}
          subtitle={t('orcam.agents.statusHooksHint', '准确显示运行与等待状态')}
          fallback
        />
        <PreferenceSwitchRow
          prefKey="keepScreenOn"
          title={t('orcam.agents.keepScreenOn', '保持屏幕常亮')}
        />
        <PreferenceSwitchRow
          prefKey="keepAwake"
          title={t('orcam.agents.keepAwake', '保持后台运行')}
        />
        <PreferenceSwitchRow
          prefKey="autoTrustFolders"
          title={t('orcam.agents.autoTrust', '自动信任项目文件夹')}
          subtitle={t('orcam.agents.autoTrustHint', '打开项目时不再询问')}
        />
        <PreferenceSwitchRow
          prefKey="autoGenerateTitles"
          title={t('orcam.agents.autoTitles', '自动生成会话标题')}
        />
        <PreferenceChoiceRow
          prefKey="cacheTimerMinutes"
          title={t('orcam.agents.cacheTimer', '提示缓存计时器')}
          options={[
            { value: 5, label: t('orcam.agents.cache5m', '5 分钟') },
            { value: 60, label: t('orcam.agents.cache60m', '1 小时') }
          ]}
        />
        <PreferenceChoiceRow
          prefKey="cliUpdatePolicy"
          title={t('orcam.agents.cliUpdatePolicy', '智能体自动更新')}
          options={[
            { value: 'off', label: t('orcam.agents.cliUpdateOff', '关闭') },
            { value: 'remind', label: t('orcam.agents.cliUpdateRemind', '提醒') },
            { value: 'auto', label: t('orcam.agents.cliUpdateAuto', '自动') }
          ]}
        />
      </SettingsSection>
    </SettingsScreen>
  )
}
const stylesSheet = themedStyleSheet(() => ({
  agentCards: { paddingVertical: spacing.sm }
}))
