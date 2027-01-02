import { isLocalOnlyMode } from '../../orcam/local-mode-config'
import { ListRow } from '../../components/list/ListGroup'
import { SettingsSection } from '../settings-screen-frame'
import { NotificationDisplayTest } from '../notification-display-test'
import { NativeNotificationDeliverySettings } from '../native-notification-delivery-settings'
import { useRouteHandoff } from '../../navigation/route-handoff'
import NotificationsScreen from '../notification-settings-screen'
import { nativeNotificationSettingsOperations } from '../native-notification-settings-operations'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'

export default function NotificationSettingsPage() {
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  return (
    <NotificationsScreen
      operations={nativeNotificationSettingsOperations}
      onBack={() => router.back()}
      description={
        isLocalOnlyMode()
          ? t('orcam.localAlerts', 'Receive alerts from agents running on this device.')
          : t(
              'app.notifications.description',
              'Get agent alerts even when the app is closed. Delivered through Orca?s push service and Apple or Google.'
            )
      }
    >
      {(enabled) => (
        <>
          {isLocalOnlyMode() ? (
            <SettingsSection>
              <ListRow
                title={t('settings.notificationDisplayTest.troubleshooting', 'Troubleshooting')}
                navigates
                onPress={() => router.push('/troubleshoot')}
              />
            </SettingsSection>
          ) : (
            <NativeNotificationDeliverySettings enabled={enabled}>
              <NotificationDisplayTest onTroubleshoot={() => router.push('/troubleshoot')} />
            </NativeNotificationDeliverySettings>
          )}
        </>
      )}
    </NotificationsScreen>
  )
}
