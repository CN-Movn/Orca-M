import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import {
  HostSwitchRow,
  HostTextRow,
  PreferenceChoiceRow,
  PreferenceSwitchRow,
  PreferenceTextRow,
  useOrcamHostSettings
} from './orcam-host-settings'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { useLocalStoragePaths } from './LocalRuntimeCard'
import { OrcaMIcon } from './ui/orcam-icon-adapter'
import { NavRow, Page } from './OrcamSettingsPageFrame'

export function OrcamGeneralSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const host = useOrcamHostSettings()
  const paths = useLocalStoragePaths()
  const defaultProjectsRoot = resolveDefaultProjectsRoot(paths ?? undefined)
  const colors = useMobileColors()
  return (
    <Page title={t('orcam.settings.general.title', 'General')}>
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

      <SettingsSection title={t('orcam.settings.general.editor', 'Editor and diffs')}>
        <PreferenceSwitchRow
          prefKey="editorAutoSave"
          title={t('orcam.settings.general.autoSave', 'Auto save')}
        />
        <PreferenceSwitchRow
          prefKey="editorFormatOnSave"
          title={t('orcam.settings.general.formatOnSave', 'Format on save')}
        />
        <PreferenceSwitchRow
          prefKey="editorInsertFinalNewline"
          title={t('orcam.settings.general.finalNewline', 'Insert final newline')}
        />
        <PreferenceChoiceRow
          prefKey="editorLineEndings"
          title={t('orcam.settings.general.lineEndings', 'Line endings')}
          options={[
            { value: 'auto', label: t('orcam.settings.general.lineEndingsAuto', 'Automatic') },
            { value: 'lf', label: 'LF' },
            { value: 'crlf', label: 'CRLF' }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="editorWrapLines"
          title={t('orcam.settings.general.wrapLines', 'Wrap lines in editor')}
        />
        <PreferenceChoiceRow
          prefKey="editorLigatures"
          title={t('orcam.settings.general.ligatures', 'Ligatures')}
          options={[
            { value: 'off', label: t('orcam.settings.general.off', 'Off') },
            { value: 'auto', label: t('orcam.settings.general.auto', 'Automatic') },
            { value: 'on', label: t('orcam.settings.general.on', 'On') }
          ]}
        />
        <PreferenceChoiceRow
          prefKey="editorKeybindings"
          title={t('orcam.settings.general.keybindings', 'Editor keybindings')}
          options={[
            { value: 'default', label: t('orcam.settings.general.keybindingsDefault', 'Default') },
            { value: 'vim', label: 'Vim' }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="editorInlineGitBlame"
          title={t('orcam.settings.general.inlineBlame', 'Inline Git blame')}
        />
        <PreferenceChoiceRow
          prefKey="diffView"
          title={t('orcam.settings.general.diffView', 'Default diff view')}
          options={[
            { value: 'inline', label: t('orcam.settings.general.diffInline', 'Inline') },
            {
              value: 'side-by-side',
              label: t('orcam.settings.general.diffSideBySide', 'Side by side')
            }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="diffWrapLines"
          title={t('orcam.settings.general.diffWrapLines', 'Wrap lines in diffs')}
        />
      </SettingsSection>

      <SettingsSection title={t('orcam.settings.general.confirmations', 'Confirmations')}>
        <PreferenceSwitchRow
          prefKey="confirmDeleteWorkspace"
          title={t(
            'orcam.settings.general.confirmDeleteWorkspace',
            'Confirm before deleting a workspace'
          )}
        />
        <PreferenceSwitchRow
          prefKey="confirmDeleteAutomation"
          title={t(
            'orcam.settings.general.confirmDeleteAutomation',
            'Confirm before deleting an automation'
          )}
        />
        <PreferenceSwitchRow
          prefKey="confirmDeleteChat"
          title={t('orcam.settings.general.confirmDeleteChat', 'Confirm before deleting a chat')}
        />
        <PreferenceSwitchRow
          prefKey="confirmDeleteArtifact"
          title={t(
            'orcam.settings.general.confirmDeleteArtifact',
            'Confirm before deleting an artifact'
          )}
        />
        <PreferenceSwitchRow
          prefKey="confirmRunningSession"
          title={t(
            'orcam.settings.general.confirmRunning',
            'Confirm before closing an active session'
          )}
        />
      </SettingsSection>

      <SettingsSection title={t('orcam.settings.general.cli', 'Advanced')}>
        <PreferenceSwitchRow
          prefKey="cliRegisterInProot"
          title={t('orcam.settings.general.cliRegister', 'Register the orca command')}
        />
        <PreferenceTextRow
          prefKey="proxyUrl"
          title={t('orcam.settings.general.proxyUrl', 'HTTP proxy')}
          placeholder="http://proxy.example:8080"
        />
        <PreferenceTextRow
          prefKey="proxyBypass"
          title={t('orcam.settings.general.proxyBypass', 'Proxy bypass rules')}
        />
        <PreferenceTextRow
          prefKey="nodeMirror"
          title={t('orcam.settings.general.nodeMirror', 'Node.js download mirror')}
          placeholder="https://npmmirror.com/mirrors/node/"
        />
        <NavRow
          title={t('orcam.settings.general.engine', 'Local engine and updates')}
          icon="engine"
          onPress={() => router.push('/orcam-settings/engine')}
        />
      </SettingsSection>
    </Page>
  )
}
