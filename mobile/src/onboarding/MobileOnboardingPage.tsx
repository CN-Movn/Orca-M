import { ScrollView, Text, View } from 'react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { mobileOnboardingStylesSheet } from './mobile-onboarding-styles'
import { NotificationOnboardingPreview } from './NotificationOnboardingPreview'
import { SheetPrimaryButton } from '../components/sheets/SheetPrimaryButton'
import { SheetSecondaryButton } from '../components/sheets/SheetSecondaryButton'
import { useThemedStyles } from '../theme/themed-styles'

export type NotificationOnboardingChoice = 'enable' | 'skip'
export type MobileOnboardingBusyChoice = NotificationOnboardingChoice | null

type Props = {
  width: number
  active: boolean
  busyChoice: MobileOnboardingBusyChoice
  error: string | null
  onNotificationChoice: (choice: NotificationOnboardingChoice) => void
}

export function MobileOnboardingPage({
  width,
  active,
  busyChoice,
  error,
  onNotificationChoice
}: Props) {
  const styles = useThemedStyles(mobileOnboardingStylesSheet)
  const t = useMobileTranslation()
  const busy = busyChoice !== null

  return (
    <ScrollView
      style={[styles.page, { width }]}
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    >
      <View style={[styles.content, styles.notificationContent]}>
        <NotificationOnboardingPreview active={active} />
        <Text style={styles.title}>
          {t('onboarding.onboardingPage.notificationsTitle', 'Don’t miss when an agent needs you')}
        </Text>
        <Text style={styles.body}>
          {t(
            'onboarding.onboardingPage.notificationsLine',
            'Orca-M can alert this phone when an agent finishes or needs you.'
          )}
        </Text>
      </View>

      <View style={styles.footer}>
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <NotificationChoices
          busyChoice={busyChoice}
          disabled={busy}
          onChoice={onNotificationChoice}
        />
      </View>
    </ScrollView>
  )
}

function NotificationChoices({
  busyChoice,
  disabled,
  onChoice
}: {
  busyChoice: MobileOnboardingBusyChoice
  disabled: boolean
  onChoice: (choice: NotificationOnboardingChoice) => void
}) {
  const t = useMobileTranslation()
  return (
    <>
      <SheetPrimaryButton
        label={t('onboarding.onboardingPage.enableNotifications', 'Enable notifications')}
        busy={busyChoice === 'enable'}
        disabled={disabled}
        onPress={() => onChoice('enable')}
      />
      <SheetSecondaryButton
        label={t('onboarding.onboardingPage.notNow', 'Not now')}
        accessibilityLabel={t(
          'onboarding.onboardingPage.skipNotifications',
          'Skip notifications for now'
        )}
        busy={busyChoice === 'skip'}
        disabled={disabled}
        onPress={() => onChoice('skip')}
      />
    </>
  )
}
