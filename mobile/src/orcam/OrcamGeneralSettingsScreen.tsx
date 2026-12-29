import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { HostSwitchRow, HostTextRow, useOrcamHostSettings } from './orcam-host-settings'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { useLocalStoragePaths } from './LocalRuntimeCard'
import { OrcaMIcon } from './ui/orcam-icon-adapter'
import { Page } from './OrcamSettingsPageFrame'

export function OrcamGeneralSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const host = useOrcamHostSettings()
  const paths = useLocalStoragePaths()
  const defaultProjectsRoot = resolveDefaultProjectsRoot(paths ?? undefined)
  const colors = useMobileColors()
  return (
    <Page title={t('orcam.settings.general.title', 'General')}>
      {host.error ? <SettingsNote error>{host.error}</SettingsNote> : null}
      <SettingsSection title={t('orcam.settings.general.workspace', 'Workspaces')} first>
        <ListRow
          title={t(
            'orcam.settings.general.defaultProjectsRoot',
            'Default parent folder for projects'
          )}
          value={defaultProjectsRoot}
          leading={<OrcaMIcon name="folder" size={18} color={colors.textSecondary} />}
          navigates
          onPress={() => router.push('/orcam-settings/workspace')}
        />
        <HostTextRow
          host={host}
          settingKey="workspaceDir"
          title={t('orcam.settings.general.workspaceDir', 'Workspace folder')}
          placeholder={defaultProjectsRoot}
        />
        <HostSwitchRow
          host={host}
          settingKey="nestWorkspaces"
          title={t('orcam.settings.general.folderPerProject', 'Group by project')}
          fallback
        />
      </SettingsSection>
    </Page>
  )
}
