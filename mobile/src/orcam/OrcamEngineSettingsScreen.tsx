import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsAppUpdateSection } from '../settings/settings-app-update-section'
import { SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { LocalRuntimeCard } from './LocalRuntimeCard'

export function OrcamEngineSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <SettingsScreen title={t('orcam.engine.title', '本机引擎与更新')} onBack={() => router.back()}>
      <LocalRuntimeCard first onOpenAgents={() => router.push('/orcam-agents')} />
      <SettingsAppUpdateSection />
      <SettingsSection title={t('orcam.engine.links', '更多')}>
        <ListRow
          title={t('orcam.engine.hostSettings', '本机连接与诊断')}
          navigates
          onPress={() => router.push('/host-settings')}
        />
        <ListRow
          title={t('orcam.engine.about', '关于 Orca-M')}
          navigates
          onPress={() => router.push('/about')}
        />
      </SettingsSection>
    </SettingsScreen>
  )
}
