import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsAppUpdateSection } from '../settings/settings-app-update-section'
import { SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useAppUpdateState } from '../app-update/app-update-runtime'
import { LocalRuntimeCard } from './LocalRuntimeCard'
import { PreferenceChoiceRow } from './orcam-host-settings'

export function OrcamEngineSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const update = useAppUpdateState()
  const lastChecked =
    update.lastCheckedAt === null
      ? t('orcam.engine.neverChecked', '从未检查')
      : new Date(update.lastCheckedAt).toLocaleString()
  return (
    <SettingsScreen title={t('orcam.engine.title', '本机引擎与更新')} onBack={() => router.back()}>
      <LocalRuntimeCard first onOpenAgents={() => router.push('/orcam-agents')} />
      <SettingsSection title={t('orcam.engine.updatePolicy', '应用更新')}>
        <PreferenceChoiceRow
          prefKey="updateCheckPolicy"
          title={t('orcam.engine.checkFrequency', '检查更新频率')}
          options={[
            { value: 'daily', label: t('orcam.engine.daily', '按天检查（每 24 小时）') },
            { value: 'every-launch', label: t('orcam.engine.everyLaunch', '每次启动检查') }
          ]}
        />
        <ListRow title={t('orcam.engine.lastChecked', '最近检查')} value={lastChecked} />
      </SettingsSection>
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
