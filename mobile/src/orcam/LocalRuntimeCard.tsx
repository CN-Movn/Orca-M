import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { StatusDot } from '../components/feedback/StatusDot'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { LocalHostStoragePaths, LocalHostState } from './local-host-bridge'
import { getLocalRuntimeBridge, useLocalRuntimeSnapshot } from './local-runtime'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { OrcaMAppLogo, OrcaMIcon } from './ui/orcam-icon-adapter'

function engineStatusLabel(
  state: LocalHostState,
  connection: ReturnType<typeof useLocalRuntimeSnapshot>['hostConnectionState'],
  t: ReturnType<typeof useMobileTranslation>
): string {
  if (state.phase === 'error') {
    return t('orcam.runtime.status.error', 'Startup failed')
  }
  if (connection === 'connected') {
    return t('orcam.runtime.status.connected', 'Connected')
  }
  if (state.phase === 'ready') {
    return t('orcam.runtime.status.connecting', 'Connecting')
  }
  if (state.phase === 'installing_runtime') {
    return t('orcam.runtime.status.installing', 'Installing runtime')
  }
  if (state.phase === 'starting_orcad') {
    return t('orcam.runtime.status.starting', 'Starting engine')
  }
  if (state.phase === 'stopping') {
    return t('orcam.runtime.status.stopping', 'Stopping')
  }
  return t('orcam.runtime.status.idle', 'Stopped')
}

function phaseLabel(state: LocalHostState, t: ReturnType<typeof useMobileTranslation>): string {
  if (state.orcadReady || state.orcadPid !== null) {
    return t('orcam.runtime.engineRunning', 'Running')
  }
  return t('orcam.runtime.engineStopped', 'Stopped')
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
  const failure = snapshot.lastFailure
  const logLines = [failure?.code, failure?.message ?? errorText].filter((line): line is string =>
    Boolean(line)
  )
  const timestamp = failure?.at ?? state.updatedAtMs
  const updatedAt = timestamp ? new Date(timestamp).toLocaleTimeString() : null

  const restartEngine = async () => {
    if (restarting) {
      return
    }
    setRestarting(true)
    try {
      await getLocalRuntimeBridge().restartOrcad()
    } catch (error) {
      Alert.alert(
        t('orcam.runtime.restartFailed', 'Could not restart local engine'),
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
            ? (errorText ??
              t(
                'orcam.runtime.errorFallback',
                'The local engine encountered an error. Try restarting it.'
              ))
            : undefined
        }
      >
        <ListRow
          title={t('orcam.localDevice', 'This device')}
          subtitle={status}
          subtitleIcon={<StatusDot state={snapshot.hostConnectionState ?? 'disconnected'} />}
          leading={<OrcaMAppLogo size={24} />}
        />
        <ListRow
          title={t('orcam.runtime.version', 'Runtime version')}
          value={state.runtimeVersion ?? t('orcam.runtime.unknown', 'Unknown')}
          leading={<OrcaMIcon name="agents" size={18} color={colors.textSecondary} />}
        />
        <ListRow
          title={t('orcam.runtime.engine', 'Local engine')}
          subtitle={phaseLabel(state, t)}
          leading={<OrcaMIcon name="engine" size={18} color={colors.textSecondary} />}
          disabled={busy}
          onPress={() => void restartEngine()}
          accessory={
            restarting ? <ActivityIndicator size="small" color={colors.textSecondary} /> : undefined
          }
        />
        <ListRow
          title={t('orcam.runtime.rootfs', 'Local runtime')}
          value={
            state.rootfsReady
              ? t('orcam.runtime.ready', 'Ready')
              : t('orcam.runtime.notReady', 'Not ready')
          }
          leading={<OrcaMIcon name="proot" size={18} color={colors.textSecondary} />}
        />
        <ListRow
          title={t('orcam.runtime.restart', 'Restart local engine')}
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
          footer={t('orcam.runtime.defaultDirNote', 'Projects are saved to {{dir}} by default.', {
            dir: defaultProjectsRoot
          })}
        >
          <ListRow
            title={t('orcam.runtime.defaultDir', 'Default project folder')}
            value={defaultProjectsRoot}
            leading={<OrcaMIcon name="folder" size={18} color={colors.textSecondary} />}
          />
          {paths?.runtimeDir ? (
            <ListRow
              title={t('orcam.runtime.runtimeDir', 'Runtime folder')}
              subtitle={paths.runtimeDir}
              wrapTitle
              leading={<OrcaMIcon name="folder" size={18} color={colors.textSecondary} />}
            />
          ) : null}
        </SettingsSection>
      ) : null}

      <SettingsSection
        title={t('orcam.runtime.logsHeading', 'Engine logs')}
        separatorInset={LIST_LEADING_INSET}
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
            title={t('orcam.runtime.noLogs', 'No errors logged')}
            subtitle={
              updatedAt
                ? t('orcam.runtime.lastUpdated', 'Last updated {{time}}', { time: updatedAt })
                : undefined
            }
            leading={<OrcaMIcon name="check" size={18} color={colors.textSecondary} />}
          />
        )}
        {onOpenAgents ? (
          <ListRow
            title={t('orcam.runtime.agents', 'Manage and update agents')}
            leading={<OrcaMIcon name="agents" size={18} color={colors.textSecondary} />}
            navigates
            onPress={onOpenAgents}
          />
        ) : null}
      </SettingsSection>
    </>
  )
}
