import { useEffect, useRef, useState } from 'react'
import { AppState, ScrollView, Text, View } from 'react-native'
import { useIsFocused } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { IndeterminateProgressBar } from '../components/feedback/IndeterminateProgressBar'
import { SheetPrimaryButton } from '../components/sheets/SheetPrimaryButton'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { LocalHostState } from './local-host-bridge'
import { getLocalBrandConfig, isLocalOnlyMode } from './local-mode-config'
import { reconnectLocalRuntime, retryLocalRuntime, useLocalRuntimeSnapshot } from './local-runtime'
import { OrcaMAppLogo, OrcaMIcon, orcaMIconButton } from './ui/orcam-icon-adapter'

const RetryIcon = orcaMIconButton('refresh')

export function localProgressFraction(progress: number | null): number | null {
  if (progress === null || !Number.isFinite(progress)) {
    return null
  }
  const fraction = progress > 1 ? progress / 100 : progress
  return Math.min(1, Math.max(0, fraction))
}

function phaseCopy(
  state: LocalHostState,
  failed: boolean,
  hostSynced: boolean,
  recovering: boolean,
  t: ReturnType<typeof useMobileTranslation>
): { title: string; message: string } {
  if (failed) {
    return {
      title: t('orcam.setup.errorTitle', 'Local engine failed to start'),
      message: t(
        'orcam.setup.errorMessage',
        'Try again. If the problem continues, check the engine logs.'
      )
    }
  }
  if (state.phase === 'installing_runtime') {
    return {
      title: t('orcam.setup.installingTitle', 'Installing local runtime'),
      message: t(
        'orcam.setup.installingMessage',
        'Preparing the runtime and engine files for first use.'
      )
    }
  }
  if (state.phase === 'starting_orcad') {
    return {
      title: t('orcam.setup.startingTitle', 'Starting local engine'),
      message: t('orcam.setup.startingMessage', 'Starting the Orca-M engine on this device…')
    }
  }
  if (state.phase === 'ready' && !hostSynced) {
    return {
      title: t('orcam.setup.syncingTitle', 'Setting up local connection'),
      message: t('orcam.setup.syncingMessage', 'Establishing a secure local connection…')
    }
  }
  if (state.phase === 'ready') {
    return {
      title: t('orcam.setup.connectingTitle', 'Connecting to local engine'),
      message: t(
        'orcam.setup.connectingMessage',
        'Connecting over an end-to-end encrypted channel…'
      )
    }
  }
  if (state.phase === 'stopping') {
    return {
      title: t('orcam.setup.stoppingTitle', 'Stopping local engine'),
      message: t('orcam.setup.stoppingMessage', 'Shutting down safely…')
    }
  }
  if (state.phase === 'uninitialized' && hostSynced) {
    if (!recovering) {
      return {
        title: t('orcam.setup.stoppedTitle', 'Local engine is stopped'),
        message: t('orcam.setup.stoppedMessage', 'Start the local engine to continue.')
      }
    }
    return {
      title: t('orcam.setup.startingTitle', 'Starting local engine'),
      message: t('orcam.setup.startingMessage', 'Starting the Orca-M engine on this device…')
    }
  }
  return {
    title: t('orcam.setup.preparingTitle', 'Preparing local runtime'),
    message: t('orcam.setup.preparingMessage', 'First-time setup runs automatically.')
  }
}

export function LocalHostSetupScreen({
  autoRecover = false
}: {
  autoRecover?: boolean
} = {}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const snapshot = useLocalRuntimeSnapshot()
  const state = snapshot.hostState
  const brand = getLocalBrandConfig()
  const focused = useIsFocused()
  const [appActive, setAppActive] = useState(AppState.currentState === 'active')
  const [recoveryInFlight, setRecoveryInFlight] = useState(false)
  const recoveryRequested = useRef(false)
  const awayDuringStop = useRef(false)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) =>
      setAppActive(next === 'active')
    )
    return () => subscription.remove()
  }, [])
  useEffect(() => {
    if (state.phase !== 'uninitialized') {
      awayDuringStop.current = false
      recoveryRequested.current = false
      return
    }
    if (!focused || !appActive) {
      awayDuringStop.current = true
      return
    }
    if (snapshot.status === 'error' || snapshot.status === 'retrying') {
      recoveryRequested.current = false
      return
    }
    if (
      !isLocalOnlyMode() ||
      recoveryRequested.current ||
      (!awayDuringStop.current && !autoRecover)
    ) {
      return
    }
    recoveryRequested.current = true
    awayDuringStop.current = false
    setRecoveryInFlight(true)
    void reconnectLocalRuntime().finally(() => setRecoveryInFlight(false))
  }, [appActive, autoRecover, focused, snapshot.status, state.phase])
  const failed =
    snapshot.status === 'error' || state.phase === 'error' || snapshot.status === 'retrying'
  const stoppedRecoverable = state.phase === 'uninitialized' && snapshot.hostSynced && !failed
  const errorMessage = state.errorMessage ?? snapshot.lastError
  const errorCode = state.errorCode ?? snapshot.errorCode
  const copy = phaseCopy(state, failed, snapshot.hostSynced, recoveryInFlight, t)
  const progress = localProgressFraction(state.progress)
  const showProgress =
    state.phase === 'installing_runtime' ||
    state.phase === 'starting_orcad' ||
    state.phase === 'stopping' ||
    (state.phase === 'uninitialized' && snapshot.hostSynced && recoveryInFlight)
  const busyRetry = snapshot.status === 'starting' && failed
  const startRecovery = () => {
    if (recoveryInFlight) {
      return
    }
    setRecoveryInFlight(true)
    void reconnectLocalRuntime().finally(() => setRecoveryInFlight(false))
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brand}>
          <OrcaMAppLogo size={48} />
          <Text style={styles.brandName}>{brand.appName}</Text>
          <Text style={styles.hostName}>{t('orcam.localDevice', 'This device')}</Text>
        </View>

        <View style={styles.center}>
          <View style={[styles.iconTile, failed && styles.iconTileError]}>
            {failed ? (
              <OrcaMIcon name="alert" size={28} color={colors.statusRed} />
            ) : (
              <OrcaMIcon name="hosts" size={28} color={colors.textPrimary} />
            )}
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {copy.title}
          </Text>
          <Text style={styles.message}>{copy.message}</Text>

          {showProgress ? (
            <View style={styles.progressBlock}>
              {progress !== null ? (
                <View
                  style={styles.progressTrack}
                  accessibilityRole="progressbar"
                  accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
                >
                  <View
                    style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]}
                  />
                </View>
              ) : (
                <IndeterminateProgressBar
                  accessibilityLabel={t(
                    'orcam.setup.progressLabel',
                    'Local runtime startup progress'
                  )}
                />
              )}
              {progress !== null ? (
                <Text style={styles.progressLabel}>{Math.round(progress * 100)}%</Text>
              ) : null}
            </View>
          ) : null}

          {failed ? (
            <View style={styles.errorBox} accessibilityRole="alert">
              <Text style={styles.errorTitle}>
                {errorCode
                  ? t('orcam.setup.errorCode', 'Error code: {{code}}', { code: errorCode })
                  : t('orcam.setup.errorFallbackTitle', 'Unable to start')}
              </Text>
              {errorMessage ? (
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled
                  style={styles.trace}
                >
                  <Text selectable style={styles.errorDetail}>
                    {errorMessage}
                  </Text>
                </ScrollView>
              ) : null}
              {snapshot.status === 'retrying' ? (
                <Text style={styles.errorDetail}>
                  {t('orcam.setup.autoRetrying', 'Retrying automatically (attempt {{attempt}})…', {
                    attempt: snapshot.attempts
                  })}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {failed ? (
          <SheetPrimaryButton
            icon={RetryIcon}
            label={t('orcam.setup.retry', 'Retry')}
            busy={busyRetry}
            onPress={() => {
              void retryLocalRuntime()
            }}
          />
        ) : stoppedRecoverable && !recoveryInFlight ? (
          <SheetPrimaryButton
            icon={RetryIcon}
            label={t('orcam.setup.start', 'Start local engine')}
            busy={recoveryInFlight}
            onPress={startRecovery}
          />
        ) : (
          <View style={styles.phasePill}>
            <View style={styles.phaseDot} />
            <Text style={styles.phaseText}>
              {state.phase === 'ready'
                ? t('orcam.setup.phaseConnecting', 'Connecting to local engine')
                : state.phase === 'uninitialized' && snapshot.hostSynced
                  ? t('orcam.setup.startingTitle', 'Starting local engine')
                  : t('orcam.setup.phaseRunning', 'Preparing this device')}
            </Text>
          </View>
        )}
        <Text style={styles.footnote}>
          {t(
            'orcam.setup.footnote',
            'Runs on this device. Projects are saved to {{dir}} by default.',
            {
              dir: brand.defaultProjectDir
            }
          )}
        </Text>
      </View>
    </SafeAreaView>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  container: { flex: 1, backgroundColor: colors.groupedPage },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg
  },
  brand: { alignItems: 'center', gap: spacing.xxs },
  brandName: { ...type.sectionHeaderProminent, color: colors.textPrimary, marginTop: spacing.sm },
  hostName: { ...type.meta, color: colors.textMuted },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.md
  },
  iconTile: {
    width: 64,
    height: 64,
    borderRadius: radii.tile,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sheetGroup
  },
  iconTileError: { backgroundColor: colors.statusRedTint },
  title: { ...type.pageTitle, color: colors.textPrimary, textAlign: 'center' },
  message: { ...type.body, color: colors.textSecondary, textAlign: 'center', maxWidth: 320 },
  progressBlock: { width: '100%', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  progressTrack: {
    width: '100%',
    maxWidth: 220,
    height: 6,
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: colors.bgRaised
  },
  progressFill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.accentBlue },
  progressLabel: { ...type.meta, color: colors.textMuted },
  errorBox: {
    width: '100%',
    maxWidth: 360,
    borderRadius: radii.surface,
    backgroundColor: colors.sheetGroup,
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  errorTitle: { ...type.rowSubtitle, color: colors.statusRed, fontWeight: '600' },
  errorDetail: { ...type.footnote, color: colors.textSecondary },
  trace: { maxHeight: 120 },
  footer: { gap: spacing.sm, padding: spacing.lg },
  phasePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 44
  },
  phaseDot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.accentBlue },
  phaseText: { ...type.footnote, color: colors.textSecondary },
  footnote: { ...type.meta, color: colors.textMuted, textAlign: 'center' }
}))
