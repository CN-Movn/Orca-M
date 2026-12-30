import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { LocalRuntimeCard } from './LocalRuntimeCard'

export function OrcamEngineSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <SettingsScreen
      title={t('orcam.engine.title', 'Local engine and updates')}
      onBack={() => router.back()}
    >
      <LocalRuntimeCard first onOpenAgents={() => router.push('/orcam-agents')} />
      <SettingsSection title={t('orcam.engine.links', 'More')}>
        <ListRow
          title={t('orcam.engine.hostSettings', 'Local connection and diagnostics')}
          navigates
          onPress={() => router.push('/host-settings')}
        />
        <ListRow
          title={t('orcam.engine.about', 'About and updates')}
          subtitle={t(
            'orcam.engine.aboutHint',
            'Version, GitHub Release updates and project homepage'
          )}
          navigates
          onPress={() => router.push('/about')}
        />
      </SettingsSection>
    </SettingsScreen>
  )
}
