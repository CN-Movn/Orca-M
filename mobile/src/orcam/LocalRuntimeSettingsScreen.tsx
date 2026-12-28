import { useRouter } from 'expo-router'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsScreen } from '../settings/settings-screen-frame'
import { LocalRuntimeCard } from './LocalRuntimeCard'
import { getLocalBrandConfig } from './local-mode-config'

export function LocalRuntimeSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const brand = getLocalBrandConfig()
  return (
    <SettingsScreen title={brand.localHostTitle} onBack={() => router.back()}>
      <LocalRuntimeCard first onOpenAgents={() => router.push('/orcam-agents')} />
      <SettingsNote>
        {t(
          'orcam.runtime.localOnlyNote',
          '本机模式已隐藏二维码配对、多主机选择、云端 Relay 与远程电脑更新入口。'
        )}
      </SettingsNote>
    </SettingsScreen>
  )
}
