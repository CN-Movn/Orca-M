import { BackgroundSwitch } from './BackgroundSwitch'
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

  const [retryUpdates, setRetryUpdates] = useState<OrcamOrcadUpdate[]>([])
  const updates = useMemo<OrcamOrcadUpdate[]>(
    () =>
      (updatePolicy === 'off'
        ? []
        : [
            ...cliUpdates.updates,
            ...retryUpdates.filter(
              (row) => !cliUpdates.updates.some((update) => update.agent === row.agent)
            )
          ]
      ).map((update) => ({
        agent: update.agent,
        installedVersion: update.installedVersion,
        latestVersion: update.latestVersion,
        runnable: update.runnable
      })),
    [cliUpdates.updates, updatePolicy, retryUpdates]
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
        throw new Error(
          hostSettings.error ??
            t('orcam.agents.rejected', 'The local engine rejected the default agent setting')
        )
      }
      setSnapshot((previous) => previous && { ...previous, defaultAgent: row.id })
    } catch (reason) {
      Alert.alert(
        t('orcam.agents.setDefaultFailed', 'Could not change the default agent'),
        reason instanceof Error ? reason.message : String(reason),
        [{ text: t('common.ok', 'OK') }]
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
        throw new Error(t('orcam.agents.retryUpdate', 'Update incomplete. Try again later.'))
      }
      setRetryUpdates((prev) => prev.filter((update) => update.agent !== row.id))
      await loadOrcad(true)
    } catch (reason) {
      const target = updates.find((update) => update.agent === row.id)
      if (target) {
        setRetryUpdates((prev) => [...prev.filter((update) => update.agent !== row.id), target])
      }
      Alert.alert(
        t('orcam.agents.updateFailed', 'Update failed'),
        reason instanceof Error ? reason.message : String(reason),
        [{ text: t('common.ok', 'OK') }]
      )
    } finally {
      setPendingUpdate(null)
    }
  }

  const runtimeReady = runtime.hostState.phase === 'ready'
  return (
    <SettingsScreen
      title={t('orcam.agents.title', 'Agents')}
      onBack={() => router.back()}
      trailing={
        <NavBarButton
          icon={RefreshIcon}
          accessibilityLabel={t('orcam.agents.refresh', 'Refresh agents')}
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
            t(
              'orcam.agents.notConnected',
              'Available agents will appear when the local engine connects.'
            )}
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
              Alert.alert(
                t('orcam.agents.confirm', 'Uninstall {{name}}?', { name: row.name }),
                t('orcam.agents.retain', 'Accounts and sessions will be kept.'),
                [
                  { text: t('orcam.agents.cancel', 'Cancel'), style: 'cancel' },
                  {
                    text: t('orcam.agents.remove', 'Uninstall'),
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
                        setError(t('orcam.agents.removeFailed', 'Could not uninstall. Try again.'))
                      }
                    }
                  }
                ]
              )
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
          title={t('orcam.agents.installableHeading', 'Available to install')}
          separatorInset={LIST_LEADING_INSET}
          footer={
            !runtimeReady
              ? (runtime.hostState.errorMessage ??
                runtime.lastError ??
                t(
                  'orcam.agents.runtimeUnavailable',
                  'Wait for the local engine before installing or updating agents.'
                ))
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

      <SettingsSection
        title={t('orcam.agents.behaviorHeading', 'Preferences and background activity')}
      >
        <HostSwitchRow
          host={hostSettings}
          settingKey="codexShareHistoryAcrossAccounts"
          title={t('orcam.agents.shareCodexHistory', 'Share history across Codex accounts')}
          fallback
        />
        <HostSwitchRow
          host={hostSettings}
          settingKey="agentStatusHooksEnabled"
          title={t('orcam.agents.statusHooks', 'Agent status hooks')}
          fallback
        />
        <PreferenceSwitchRow
          prefKey="keepScreenOn"
          title={t('orcam.agents.keepScreenOn', 'Keep screen on')}
        />
        <BackgroundSwitch />
        <PreferenceChoiceRow
          prefKey="cliUpdatePolicy"
          title={t('orcam.agents.updateChecks', 'Check for agent updates')}
          options={[
            { value: 'off', label: t('orcam.agents.cliUpdateOff', 'Off') },
            { value: 'remind', label: t('orcam.agents.cliUpdateRemind', 'Notify me') }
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
  pendingProgress: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    alignSelf: 'flex-start'
  },
  track: {
    height: 3,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    overflow: 'hidden',
    borderRadius: 2
  }
}))

function InstallRow({ row, ready }: { row: OrcamAgentRow; ready: boolean }) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const mb = (bytes: number) => (bytes / 1048576).toFixed(1)
  const item: InstallItem | undefined = useInstallItems().find((entry) => entry.agentId === row.id)
  const status = item?.status
  const cancel = status === 'queued' || status === 'downloading'
  const busy = status === 'extracting' || status === 'activating' || status === 'verifying'
  const label = cancel
    ? t('orcam.agents.cancel', 'Cancel')
    : status === 'failed'
      ? t('orcam.agents.retry', 'Retry')
      : busy
        ? t('orcam.agents.busy', 'Working')
        : t('orcam.agents.install', 'Install')
  const detail = item
    ? {
        queued: t('orcam.agents.queued', 'Queued · position {{position}}', {
          position: item.queuePosition
        }),
        downloading: t('orcam.agents.download', 'Downloading {{progress}}', {
          progress: item.totalBytes
            ? Math.floor(item.progress * 100) +
              '% · ' +
              mb(item.downloadedBytes) +
              ' / ' +
              mb(item.totalBytes) +
              ' MB'
            : mb(item.downloadedBytes) + ' MB'
        }),
        verifying: t('orcam.agents.verify', 'Verifying'),
        extracting: t('orcam.agents.extract', 'Extracting'),
        activating: t('orcam.agents.configure', 'Configuring'),
        installed: undefined,
        failed:
          item.errorMessage === 'insufficient_storage'
            ? t('orcam.agents.noSpace', 'Free up storage and try again.')
            : item.errorMessage === 'checksum_failed'
              ? t('orcam.agents.checksumFailed', 'Download verification failed. Try again.')
              : item.errorMessage === 'download_timeout'
                ? t('orcam.agents.downloadTimeout', 'Download timed out. Check your connection.')
                : t('orcam.agents.failed', 'Installation failed'),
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
          void changeInstall(row.id, cancel).catch(() =>
            Alert.alert(
              t('orcam.agents.queueFailed', 'Could not update the install queue. Try again.'),
              undefined,
              [{ text: t('common.ok', 'OK') }]
            )
          )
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
          <ActivityIndicator
            style={styles.pendingProgress}
            size="small"
            color={colors.accentBlue}
          />
        ))}
    </View>
  )
}
