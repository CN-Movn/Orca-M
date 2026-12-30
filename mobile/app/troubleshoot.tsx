import { Linking, Platform } from 'react-native'
import { isLocalOnlyMode } from '../src/orcam/local-mode-config'
import { SettingsScreen, SettingsSection } from '../src/settings/settings-screen-frame'
import { ListRow } from '../src/components/list/ListGroup'
import { useMobileTranslation } from '../src/i18n/use-mobile-translation'
import { useRouter } from 'expo-router'
import { MobileWebBundleProbeRow } from '../src/diagnostics/mobile-web-bundle-probe-row'
import { MobileWebShellUpdateFailureRow } from '../src/diagnostics/mobile-web-shell-update-failure-row'
import { TroubleshootView } from '../src/diagnostics/troubleshoot-view'
import { useTroubleshootDiagnostics } from '../src/diagnostics/use-troubleshoot-diagnostics'

// Guard __DEV__ outside RN. Static import keeps graph/schemas in release, but mounts no row and makes no host lookup/request.
// Trimming it needs shell support for conditional imports; existing mobile require calls are Metro assets.
const isDevelopmentBuild = typeof __DEV__ !== 'undefined' && __DEV__

export default function NativeTroubleshootRoute() {
  const t = useMobileTranslation()
  const router = useRouter()
  if (!isLocalOnlyMode()) {
    return <RemoteDiagnostics />
  }
  const openSettings = () => {
    void Linking.openSettings().catch(() => undefined)
  }
  const openBatterySettings = () => {
    if (Platform.OS === 'android') {
      void Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS')
        .catch(() => Linking.openSettings())
        .catch(() => undefined)
      return
    }
    openSettings()
  }
  return (
    <SettingsScreen
      title={t('settings.notificationDisplayTest.troubleshooting', 'Troubleshooting')}
      onBack={() => router.back()}
    >
      <SettingsSection first>
        <ListRow
          title={t('orcam.permission', 'Notifications')}
          subtitle={t(
            'orcam.permissionHelp',
            'Allow notifications for Orca-M in Android settings.'
          )}
          navigates
          onPress={openSettings}
        />
        <ListRow
          title={t('orcam.battery', 'Background activity')}
          subtitle={t(
            'orcam.batteryHelp',
            'Allow background battery use so the local engine can keep running.'
          )}
          navigates
          onPress={openBatterySettings}
        />
        <ListRow
          title={t('orcam.storage', 'Storage')}
          subtitle={t('orcam.storageHelp', 'Check that Orca-M can access the project folder.')}
          navigates
          onPress={openSettings}
        />
        <ListRow
          title={t('orcam.runtime.engine', 'Local engine')}
          subtitle={t('orcam.restartHelp', 'Open engine settings and restart the local engine.')}
          navigates
          onPress={() => router.push('/host-settings')}
        />
      </SettingsSection>
    </SettingsScreen>
  )
}
function RemoteDiagnostics() {
  const router = useRouter()
  const { rootRef, diagnosticStatus, checks, hostEndpoints, runDiagnostics } =
    useTroubleshootDiagnostics()
  return (
    <TroubleshootView
      rootRef={rootRef}
      diagnosticStatus={diagnosticStatus}
      checks={checks}
      hostEndpoints={hostEndpoints}
      runDiagnostics={() => void runDiagnostics()}
      onBack={() => router.back()}
      onConnectionLog={() => router.push('/connection-log')}
      onIssue={(id) => router.push({ pathname: '/troubleshoot-issue', params: { id } })}
      developerRow={
        // The bundle probe stays development-only: it fetches.
        <>
          {isDevelopmentBuild ? <MobileWebBundleProbeRow /> : null}
          <MobileWebShellUpdateFailureRow />
        </>
      }
    />
  )
}
