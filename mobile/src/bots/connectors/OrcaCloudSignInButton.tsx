import { View, type StyleProp, type ViewStyle } from 'react-native'
import { useRouteHandoff } from '../../navigation/route-handoff'
import { SheetPrimaryButton } from '../../components/sheets/SheetPrimaryButton'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'

/** One step to the Orca Cloud account page from a connector's signed-out state. */
export function OrcaCloudSignInButton({ style }: { style?: StyleProp<ViewStyle> }) {
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  return (
    <View style={[{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }, style]}>
      <SheetPrimaryButton
        label={t('orcam.account.signIn', 'Sign in to Orca Cloud')}
        onPress={() => router.push('/orcam-account')}
      />
    </View>
  )
}
