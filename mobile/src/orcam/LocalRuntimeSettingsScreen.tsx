import { useRouter } from 'expo-router'
import { SettingsScreen } from '../settings/settings-screen-frame'
import { LocalRuntimeCard } from './LocalRuntimeCard'
import { getLocalBrandConfig } from './local-mode-config'

export function LocalRuntimeSettingsScreen() {
  const router = useRouter()
  const brand = getLocalBrandConfig()
  return (
    <SettingsScreen title={brand.localHostTitle} onBack={() => router.back()}>
      <LocalRuntimeCard first onOpenAgents={() => router.push('/orcam-agents')} />
    </SettingsScreen>
  )
}
