import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsScreen } from '../settings/settings-screen-frame'
import {
  OrcamBotsSettingsScreen,
  OrcamChatVoiceSettingsScreen,
  OrcamExperimentalSettingsScreen,
  OrcamGeneralSettingsScreen,
  OrcamGitSettingsScreen,
  OrcamIntegrationsSettingsScreen,
  OrcamOrchestrationSettingsScreen,
  OrcamPrivacySettingsScreen,
  OrcamStatsSettingsScreen,
  OrcamWorkspaceSettingsScreen
} from './OrcamSettingsPages'
import { OrcamEngineSettingsScreen } from './OrcamEngineSettingsScreen'
import { OrcamProjectSettingsScreen } from './OrcamProjectSettingsScreen'

export function OrcamSettingsSectionRoute() {
  const params = useLocalSearchParams<{ section?: string }>()
  const section = Array.isArray(params.section) ? params.section[0] : params.section
  switch (section) {
    case 'general':
      return <OrcamGeneralSettingsScreen />
    case 'bots':
      return <OrcamBotsSettingsScreen />
    case 'chat-voice':
      return <OrcamChatVoiceSettingsScreen />
    case 'orchestration':
      return <OrcamOrchestrationSettingsScreen />
    case 'stats':
      return <OrcamStatsSettingsScreen />
    case 'workspace':
      return <OrcamWorkspaceSettingsScreen />
    case 'git':
      return <OrcamGitSettingsScreen />
    case 'projects':
      return <OrcamProjectSettingsScreen />
    case 'integrations':
      return <OrcamIntegrationsSettingsScreen />
    case 'privacy':
      return <OrcamPrivacySettingsScreen />
    case 'experimental':
      return <OrcamExperimentalSettingsScreen />
    case 'engine':
      return <OrcamEngineSettingsScreen />
    default:
      return <UnknownSection />
  }
}

function UnknownSection() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <SettingsScreen title={t('common.settings', 'Settings')} onBack={() => router.back()}>
      <SettingsNote error>
        {t('orcam.settings.unknownSection', 'Page not found. Go back and choose another setting.')}
      </SettingsNote>
    </SettingsScreen>
  )
}
