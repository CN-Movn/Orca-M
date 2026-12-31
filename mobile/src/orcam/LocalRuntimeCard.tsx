import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useEffect, useState } from 'react'
import { Alert, View } from 'react-native'
import { StatusDot } from '../components/feedback/StatusDot'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { useMobileUiLocale, useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { LocalHostStoragePaths, LocalHostState } from './local-host-bridge'
import { getLocalRuntimeBridge, useLocalRuntimeSnapshot } from './local-runtime'
import { BackgroundSwitch } from './BackgroundSwitch'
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
  if (state.orcadReady && state.phase === 'ready' && connection === 'connected') {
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
  if (state.phase === 'starting_orcad') {
    return t('orcam.runtime.status.starting', 'Starting engine')
  }
  if (state.orcadReady && state.phase === 'ready') {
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
  const [stopping, setStopping] = useState(false)
  const paths = useLocalStoragePaths()
  const defaultProjectsRoot = resolveDefaultProjectsRoot(
    paths ?? { defaultProjectsRoot: undefined }
  )
  const busy = restarting || stopping
  const locale = useMobileUiLocale()
  const attempt = useRef(0)
  useFocusEffect(
    useCallback(() => {
      setRestarting(false)
      setStopping(false)
      return () => {
        attempt.current++
      }
    }, [])
  )
  const status = engineStatusLabel(state, snapshot.hostConnectionState, t)
  const errorText = state.errorMessage ?? snapshot.lastError
  const failure = snapshot.lastFailure
  const logLines = [failure?.code, failure?.message ?? errorText].filter((line): line is string =>
    Boolean(line)
  )
  const timestamp = failure?.at ?? state.updatedAtMs
  const updatedAt = timestamp
    ? new Date(timestamp).toLocaleTimeString(locale, { hour12: !locale.startsWith('zh') })
    : null

  const stopEngine = async () => {
    if (busy) {
      return
    }
    const id = ++attempt.current
    setStopping(true)
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        getLocalRuntimeBridge().stopOrcad(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(t('orcam.stopTimeout', 'Stop timed out. Try again.'))),
            30000
          )
        })
      ])
    } catch (error) {
      if (attempt.current === id) {
        Alert.alert(
          t('orcam.runtime.stopFailed', 'Could not stop local engine'),
          error instanceof Error ? error.message : String(error),
          [{ text: t('common.ok', 'OK') }]
        )
      }
    } finally {
      clearTimeout(timer)
      if (attempt.current === id) {
        setStopping(false)
      }
    }
  }

  const restartEngine = async () => {
    if (busy) {
      return
    }
    const id = ++attempt.current
    setRestarting(true)
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        getLocalRuntimeBridge().restartOrcad(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(t('orcam.restartTimeout', 'Restart timed out. Try again.'))),
            45000
          )
        })
      ])
    } catch (error) {
      if (attempt.current === id) {
        Alert.alert(
          t('orcam.runtime.restartFailed', 'Could not restart local engine'),
          error instanceof Error ? error.message : String(error),
          [{ text: t('common.ok', 'OK') }]
        )
      }
    } finally {
      clearTimeout(timer)
      if (attempt.current === id) {
        setRestarting(false)
      }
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
        <BackgroundSwitch />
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
        <ListRow
          title={t('orcam.runtime.stop', 'Stop local engine')}
          subtitle={t(
            'orcam.runtime.stopHint',
            'Stops the engine now, removes the notification and releases background resources.'
          )}
          wrapTitle
          leading={<OrcaMIcon name="engine" size={18} color={colors.textSecondary} />}
          disabled={busy}
          busy={stopping}
          onPress={() => void stopEngine()}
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
