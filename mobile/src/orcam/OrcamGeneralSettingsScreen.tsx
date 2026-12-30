import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { useLocalStoragePaths } from './LocalRuntimeCard'
import { OrcaMIcon } from './ui/orcam-icon-adapter'
import { Page } from './OrcamSettingsPageFrame'

export function OrcamGeneralSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const paths = useLocalStoragePaths()
  const defaultProjectsRoot = resolveDefaultProjectsRoot(paths ?? undefined)
  const colors = useMobileColors()
  return (
    <Page title={t('orcam.settings.general.title', 'General')}>
      <SettingsSection first>
        <ListRow
          title={t('orcam.settings.general.workspace', 'Workspaces')}
          subtitle={t(
            'orcam.settings.general.workspaceHint',
            'Workspace folders, grouping and project directory'
          )}
          value={defaultProjectsRoot}
          leading={<OrcaMIcon name="folder" size={18} color={colors.textSecondary} />}
          navigates
          onPress={() => router.push('/orcam-settings/workspace')}
        />
        <ListRow
          title={t('orcam.settings.general.appearance', 'Appearance and language')}
          subtitle={t('orcam.settings.general.appearanceHint', 'Theme, language and file tree')}
          leading={<OrcaMIcon name="appearance" size={18} color={colors.textSecondary} />}
          navigates
          onPress={() => router.push('/appearance-settings')}
        />
      </SettingsSection>
    </Page>
  )
}
