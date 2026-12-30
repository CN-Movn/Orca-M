import { accountSettingsItem } from '../../account/account-settings-item'
import { isLocalOnlyMode } from '../../orcam/local-mode-config'
import { OrcamSettingsTreeScreen } from '../../orcam/OrcamSettingsTreeScreen'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useRouteHandoff } from '../../navigation/route-handoff'
import { openExternalLink } from '../../platform/external-links/external-link'
import { PendingCredentialCleanupCard } from '../pending-credential-cleanup-card'
import { useSettingsAppFacts } from '../settings-app-facts'
import SettingsMenuScreen from '../settings-menu-screen'

export default function SettingsHomeScreen() {
  if (isLocalOnlyMode()) {
    return <OrcamSettingsTreeScreen />
  }
  return <UpstreamSettingsHomeScreen />
}

function UpstreamSettingsHomeScreen() {
  const router = useRouteHandoff()
  const t = useMobileTranslation()
  const { account, version, updateAvailable } = useSettingsAppFacts()
  return (
    <SettingsMenuScreen
      push={(route) => router.push(route)}
      accountItem={accountSettingsItem(account, (route) => router.push(route), t)}
      openExternal={openExternalLink}
      aboutValue={
        updateAvailable
          ? t('settings.menuItems.updateAvailable', 'Update available')
          : (version ?? undefined)
      }
    >
      <PendingCredentialCleanupCard />
    </SettingsMenuScreen>
  )
}
