import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { useLocalStoragePaths } from './LocalRuntimeCard'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
export function OrcamProjectSettingsScreen() {
  const router = useRouter()
  const t = useMobileTranslation()
  const paths = useLocalStoragePaths()
  return (
    <SettingsScreen title={t('orcam.projects.title', 'Projects')} onBack={() => router.back()}>
      <SettingsSection first>
        <ListRow
          title={t(
            'orcam.projectSettings.repositories.open',
            'Manage local projects and repositories'
          )}
          navigates
          onPress={() => router.push('/orcam-projects')}
        />
        <ListRow
          title={t('orcam.projectSettings.repositories.location', 'Default project folder')}
          value={resolveDefaultProjectsRoot(paths ?? undefined)}
        />
      </SettingsSection>
      <SettingsSection>
        <ListRow
          title={t('orcam.projectSettings.mcp.open', 'Open MCP servers')}
          navigates
          onPress={() => router.push(`/h/${ORCAM_LOCAL_HOST_ID}/mcp`)}
        />
      </SettingsSection>
    </SettingsScreen>
  )
}
