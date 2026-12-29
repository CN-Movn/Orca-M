import { requireOptionalNativeModule } from 'expo-modules-core'
import { useEffect } from 'react'
import { MobileSwitch } from '../components/controls/MobileSwitch'
import { useOrcamPreference } from './orcam-preferences'
import {
  changeInstall,
  useInstalledRevision,
  useInstallItems,
  type InstallItem
} from './agent-install-queue'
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
  isOrcamInstallableAgent,
  type OrcamAgentRow,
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
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { orcaMIconButton } from './ui/orcam-icon-adapter'
import { LocalOpenCodeConfigSheet } from '../accounts/LocalOpenCodeConfigSheet'
import { LocalAntigravityLoginSheet } from '../accounts/LocalAntigravityLoginSheet'
import { AntigravityCardAuth, CodexCardAuth, OpenCodeCardAuth } from './LocalAgentAuthSections'
import { useLocalCodexAccount } from './use-local-codex-account'

const RefreshIcon = orcaMIconButton('refresh')

export function LocalAgentsScreen() {
  const updatePolicy = useOrcamPreference('cliUpdatePolicy')
  const t = useMobileTranslation()
  const colors = useMobileColors()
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
  const completed = useInstalledRevision()
  const [auth, setAuth] = useState<
    Record<string, import('./local-host-contract').LocalAgentAuthState>
  >({})
  const [pendingDefault, setPendingDefault] = useState<string | null>(null)
  const [pendingUpdate, setPendingUpdate] = useState<string | null>(null)
  const [openCodeConfigVisible, setOpenCodeConfigVisible] = useState(false)
  const [antigravityLoginVisible, setAntigravityLoginVisible] = useState(false)

  const reloadAuth = useCallback(async () => {
    try {
      const value = await getLocalHostBridge().readAgentAuth()
      setAuth(value.agents)
    } catch {
      setAuth({})
    }
  }, [])

  const codex = useLocalCodexAccount({
    fallbackSignedIn: auth.codex?.signedIn,
    fallbackSummary: auth.codex?.summary ?? null,
    onChanged: () => void reloadAuth()
  })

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
        if (updatePolicy !== 'off' || refreshPath) {
          void checkHostAgentCliUpdates(ORCAM_LOCAL_HOST_ID, host.client, {
            force: refreshPath
          }).catch(() => undefined)
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : String(reason))
      }
    },
    [host.client, host.state, updatePolicy]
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
        reloadAuth(),
        getLocalHostBridge()
          .refreshAgents()
          .catch(() => undefined)
      ])
    } finally {
      setLoading(false)
    }
  }, [hostSettings, loadOrcad, loading, reloadAuth])

  useFocusEffect(
    useCallback(() => {
      void loadOrcad(false)
      void reloadAuth()
      return undefined
    }, [loadOrcad, completed, reloadAuth])
  )

  const updates = useMemo<OrcamOrcadUpdate[]>(
    () =>
      (updatePolicy === 'off' ? [] : cliUpdates.updates).map((update) => ({
        agent: update.agent,
        installedVersion: update.installedVersion,
        latestVersion: update.latestVersion,
        runnable: update.runnable
      })),
    [cliUpdates.updates, updatePolicy]
  )
  const rows = useMemo(
    () =>
      mergeOrcamAgents({
        orcad: {
          installed: snapshot?.installed ?? [],
          defaultAgent:
            pendingDefault ??
            (typeof hostSettings.settings?.defaultTuiAgent === 'string'
              ? hostSettings.settings.defaultTuiAgent
              : (snapshot?.defaultAgent ?? null)),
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
    [
      runtime.hostState.agents,
      runtime.hostState.phase,
      snapshot,
      updates,
      pendingDefault,
      hostSettings.settings
    ]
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
      setSnapshot((previous) => previous && { ...previous, defaultAgent: row.id })
    } catch (reason) {
      Alert.alert(
        t('orcam.agents.setDefaultFailed', '切换默认智能体失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setPendingDefault(null)
    }
  }

  const updateAgent = async (row: OrcamAgentRow) => {
    if (!host.client || !isAgentCliUpdateAgent(row.id) || pendingUpdate) {
      return
    }
    setPendingUpdate(row.id)
    try {
      if (!(await runHostAgentCliUpdate(ORCAM_LOCAL_HOST_ID, host.client, row.id))) {
        throw new Error('更新未完成，请稍后重试')
      }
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
      {host.state !== 'connected' || error || hostSettings.error ? (
        <SettingsNote error>
          {error ??
            hostSettings.error ??
            t('orcam.agents.notConnected', '本机引擎连接后将自动显示可用的智能体。')}
        </SettingsNote>
      ) : null}

      {snapshot === null && !error && host.state === 'connected' ? (
        <ActivityIndicator color={colors.textSecondary} />
      ) : null}
      {snapshot !== null &&
        installedRows.map((row) => (
          <InstalledAgentCard
            key={row.id}
            row={row}
            onUninstall={() =>
              Alert.alert('卸载 ' + row.name + '？', '将保留账户和会话。', [
                { text: '取消', style: 'cancel' },
                {
                  text: '卸载',
                  style: 'destructive',
                  onPress: async () => {
                    const id = row.id
                    if (!isOrcamInstallableAgent(id)) {
                      return
                    }
                    try {
                      await getLocalHostBridge().uninstallAgentBinary(id)
                      const fallback = installedRows.find((other) => other.id !== id)
                      if (row.isDefault) {
                        await hostSettings.update({ defaultTuiAgent: fallback?.id ?? null })
                      }
                      await loadOrcad(true)
                    } catch {
                      setError('卸载失败，请重试')
                    }
                  }
                }
              ])
            }
            pendingDefault={pendingDefault === row.id}
            pendingUpdate={pendingUpdate === row.id}
            onSelect={() => void selectDefault(row)}
            onUpdate={() => void updateAgent(row)}
          >
            {row.id === 'opencode' ? (
              <OpenCodeCardAuth
                state={auth.opencode}
                onConfigure={() => setOpenCodeConfigVisible(true)}
              />
            ) : null}
            {row.id === 'codex' ? <CodexCardAuth codex={codex} /> : null}
            {row.id === 'antigravity' ? (
              <AntigravityCardAuth
                state={auth.antigravity}
                onLogin={() => setAntigravityLoginVisible(true)}
                onChanged={() => void reloadAuth()}
              />
            ) : null}
          </InstalledAgentCard>
        ))}

      {snapshot !== null && installableRows.length > 0 && (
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
          {installableRows.map((row) => (
            <InstallRow
              key={row.id}
              row={row}

              ready={runtimeReady}
            />
          ))}
        </SettingsSection>
      )}

      <SettingsSection title={t('orcam.agents.behaviorHeading', '偏好与保活')}>
        <HostSwitchRow
          host={hostSettings}
          settingKey="codexShareHistoryAcrossAccounts"
          title={t('orcam.agents.shareCodexHistory', '跨 Codex 账号共享历史')}
          fallback
        />
        <HostSwitchRow
          host={hostSettings}
          settingKey="agentStatusHooksEnabled"
          title={t('orcam.agents.statusHooks', '智能体状态钩子')}
          fallback
        />
        <PreferenceSwitchRow
          prefKey="keepScreenOn"
          title={t('orcam.agents.keepScreenOn', '保持屏幕常亮')}
        />
        <BackgroundSwitch />
        <PreferenceChoiceRow
          prefKey="cliUpdatePolicy"
          title={t('orcam.agents.updateChecks', '检查智能体更新')}
          options={[
            { value: 'off', label: t('orcam.agents.cliUpdateOff', '关闭') },
            { value: 'remind', label: t('orcam.agents.cliUpdateRemind', '提醒') }
          ]}
        />
      </SettingsSection>
      <LocalOpenCodeConfigSheet
        visible={openCodeConfigVisible}
        onClose={() => setOpenCodeConfigVisible(false)}
        onChanged={() => void reloadAuth()}
      />
      <LocalAntigravityLoginSheet
        visible={antigravityLoginVisible}
        onClose={() => setAntigravityLoginVisible(false)}
        onChanged={() => void reloadAuth()}
      />
      {codex.overlay}
    </SettingsScreen>
  )
}
const stylesSheet = themedStyleSheet(() => ({
  track: {
    height: 3,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    overflow: 'hidden',
    borderRadius: 2
  }
}))

function InstallRow({ row, ready }: { row: OrcamAgentRow; ready: boolean }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const mb = (bytes: number) => (bytes / 1048576).toFixed(1)
  const item: InstallItem | undefined = useInstallItems().find((entry) => entry.agentId === row.id)
  const status = item?.status
  const cancel = status === 'queued' || status === 'downloading'
  const busy = status === 'extracting' || status === 'activating' || status === 'verifying'
  const label = cancel ? '取消' : status === 'failed' ? '重试' : busy ? '处理中' : '安装'
  const detail = item
    ? {
        queued: '排队中 · 第 ' + item.queuePosition + ' 位',
        downloading: item.totalBytes
          ? '下载中 ' +
            Math.floor(item.progress * 100) +
            '% · ' +
            mb(item.downloadedBytes) +
            ' / ' +
            mb(item.totalBytes) +
            ' MB'
          : '下载中 · ' + mb(item.downloadedBytes) + ' MB',
        verifying: '校验中',
        extracting: '解压中',
        activating: '配置中',
        installed: undefined,
        failed: item.errorMessage ?? '安装失败',
        cancelled: undefined
      }[item.status]
    : undefined
  return (
    <View>
      <ListRow
        title={row.name}
        subtitle={detail}
        leading={<MobileAgentIcon agentId={row.id} size={24} />}
        value={label}
        valueColor={colors.accentBlue}
        disabled={busy || (!ready && !cancel)}
        onPress={() =>
          void changeInstall(row.id, cancel).catch(() => Alert.alert('无法操作安装队列，请重试'))
        }
      />
      {item?.status === 'downloading' &&
        (item.totalBytes ? (
          <View style={[styles.track, { backgroundColor: colors.borderSubtle }]}>
            <View
              style={{
                height: 3,
                width: (item.progress * 100 + '%') as `${number}%`,
                backgroundColor: colors.accentBlue
              }}
            />
          </View>
        ) : (
          <ActivityIndicator size="small" color={colors.accentBlue} />
        ))}
    </View>
  )
}

const background = requireOptionalNativeModule<{
  backgroundEnabled(): Promise<boolean>
  setBackgroundEnabled(enabled: boolean): Promise<boolean>
}>('OrcaMLocalHost')
function BackgroundSwitch() {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const t = useMobileTranslation()
  const title = t('orcam.agents.keepAwake', '保持后台运行')
  useEffect(() => {
    void background
      ?.backgroundEnabled?.()
      .then(setEnabled)
      .catch(() => setEnabled(null))
  }, [])
  if (!background || enabled === null) {
    return null
  }
  return (
    <ListRow
      title={title}
      accessory={
        <MobileSwitch
          accessibilityLabel={title}
          value={enabled}
          disabled={saving}
          onValueChange={(next) => {
            setSaving(true)
            setEnabled(next)
            void background
              .setBackgroundEnabled(next)
              .catch(() => {
                setEnabled(!next)
                Alert.alert('无法更改后台运行设置，请检查通知权限和存储空间')
              })
              .finally(() => setSaving(false))
          }}
        />
      }
    />
  )
}
