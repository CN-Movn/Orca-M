import { CircleAlert, RefreshCw, Smartphone } from 'lucide-react-native'
import { ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { IndeterminateProgressBar } from '../components/feedback/IndeterminateProgressBar'
import { SheetPrimaryButton } from '../components/sheets/SheetPrimaryButton'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { LocalHostState } from './local-host-bridge'
import { getLocalBrandConfig } from './local-mode-config'
import { retryLocalRuntime, useLocalRuntimeSnapshot } from './local-runtime'
import { OrcaMAppLogo } from './ui/orcam-icon-adapter'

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
  t: ReturnType<typeof useMobileTranslation>
): { title: string; message: string } {
  if (failed) {
    return {
      title: t('orcam.setup.errorTitle', '本机引擎启动失败'),
      message: t('orcam.setup.errorMessage', '请检查设备存储空间后重试。')
    }
  }
  if (state.phase === 'installing_runtime') {
    return {
      title: t('orcam.setup.installingTitle', '正在安装本机运行时'),
      message:
        state.message ??
        t('orcam.setup.installingMessage', '首次启动需要准备 PRoot 运行时与引擎文件。')
    }
  }
  if (state.phase === 'starting_orcad') {
    return {
      title: t('orcam.setup.startingTitle', '正在启动本机引擎'),
      message: state.message ?? t('orcam.setup.startingMessage', '正在启动本机 Orca-M 引擎服务…')
    }
  }
  if (state.phase === 'ready' && !hostSynced) {
    return {
      title: t('orcam.setup.syncingTitle', '正在配置本机连接'),
      message: t('orcam.setup.syncingMessage', '正在写入本机配对信息并建立加密连接…')
    }
  }
  if (state.phase === 'ready') {
    return {
      title: t('orcam.setup.connectingTitle', '正在连接本机引擎'),
      message: t('orcam.setup.connectingMessage', '正在通过端到端加密通道连接本机引擎…')
    }
  }
  if (state.phase === 'stopping') {
    return {
      title: t('orcam.setup.stoppingTitle', '正在停止本机引擎'),
      message: state.message ?? t('orcam.setup.stoppingMessage', '正在安全关闭本机引擎…')
    }
  }
  return {
    title: t('orcam.setup.preparingTitle', '正在准备本机运行时'),
    message:
      state.message ??
      t('orcam.setup.preparingMessage', '首次启动将自动准备运行时，无需扫码或电脑。')
  }
}

export function LocalHostSetupScreen() {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const snapshot = useLocalRuntimeSnapshot()
  const state = snapshot.hostState
  const brand = getLocalBrandConfig()
  const failed =
    snapshot.status === 'error' || state.phase === 'error' || snapshot.status === 'retrying'
  const errorMessage = state.errorMessage ?? snapshot.lastError
  const errorCode = state.errorCode ?? snapshot.errorCode
  const copy = phaseCopy(state, failed, snapshot.hostSynced, t)
  const progress = localProgressFraction(state.progress)
  const showProgress =
    state.phase === 'installing_runtime' ||
    state.phase === 'starting_orcad' ||
    state.phase === 'stopping'
  const busyRetry = snapshot.status === 'starting' && failed

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <View style={styles.brandTile}>
            <OrcaMAppLogo size={44} />
          </View>
          <Text style={styles.brandName}>{brand.appName}</Text>
          <Text style={styles.hostName}>{brand.localHostTitle}</Text>
        </View>

        <View style={styles.center}>
          <View style={[styles.iconTile, failed && styles.iconTileError]}>
            {failed ? (
              <CircleAlert size={28} color={colors.statusRed} strokeWidth={1.8} />
            ) : (
              <Smartphone size={28} color={colors.textPrimary} strokeWidth={1.8} />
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
                  accessibilityLabel={t('orcam.setup.progressLabel', '本机运行时启动进度')}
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
                  ? t('orcam.setup.errorCode', '错误代码：{{code}}', { code: errorCode })
                  : t('orcam.setup.errorFallbackTitle', '无法继续启动')}
              </Text>
              {errorMessage ? <Text style={styles.errorDetail}>{errorMessage}</Text> : null}
              {snapshot.status === 'retrying' ? (
                <Text style={styles.errorDetail}>
                  {t('orcam.setup.autoRetrying', '正在自动重试（第 {{attempt}} 次）…', {
                    attempt: snapshot.attempts
                  })}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={styles.footer}>
          {failed ? (
            <SheetPrimaryButton
              icon={RefreshCw}
              label={t('orcam.setup.retry', '重试')}
              busy={busyRetry}
              onPress={() => {
                void retryLocalRuntime()
              }}
            />
          ) : (
            <View style={styles.phasePill}>
              <View style={styles.phaseDot} />
              <Text style={styles.phaseText}>
                {state.phase === 'ready'
                  ? t('orcam.setup.phaseConnecting', '连接本机引擎')
                  : t('orcam.setup.phaseRunning', '正在准备本机环境')}
              </Text>
            </View>
          )}
          <Text style={styles.footnote}>
            {t('orcam.setup.footnote', '本机运行，无需扫码或远程电脑 · 项目默认保存到 {{dir}}', {
              dir: brand.defaultProjectDir
            })}
          </Text>
        </View>
      </ScrollView>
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
  brandTile: {
    width: 52,
    height: 52,
    borderRadius: radii.surface,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sheetGroup,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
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
  progressBlock: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  progressTrack: {
    width: 220,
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
  footer: { gap: spacing.sm, paddingTop: spacing.md },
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
