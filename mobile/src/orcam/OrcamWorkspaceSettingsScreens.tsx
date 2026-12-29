import { useRouter } from 'expo-router'
import { Linking } from 'react-native'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsSection } from '../settings/settings-screen-frame'
import {
  HostChoiceRow,
  HostSwitchRow,
  HostTextRow,
  PreferenceChoiceRow,
  PreferenceSwitchRow,
  useOrcamHostSettings
} from './orcam-host-settings'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { useLocalStoragePaths } from './LocalRuntimeCard'
import { NavRow, Page } from './OrcamSettingsPageFrame'

export function OrcamWorkspaceSettingsScreen() {
  const t = useMobileTranslation()
  const host = useOrcamHostSettings()
  const router = useRouter()
  const paths = useLocalStoragePaths()
  const defaultProjectsRoot = resolveDefaultProjectsRoot(paths ?? undefined)
  return (
    <Page title={t('orcam.settings.workspace.title', 'Workspaces and cleanup')}>
      <SettingsSection first>
        <ListRow
          title={t('orcam.settings.workspace.defaultRoot', 'Default parent folder for projects')}
          value={defaultProjectsRoot}
          navigates
          onPress={() => router.push('/orcam-projects')}
        />
        <HostTextRow
          host={host}
          settingKey="workspaceDir"
          title={t('orcam.settings.workspace.workspaceDir', 'Workspace folder')}
          placeholder={defaultProjectsRoot}
        />
        <HostSwitchRow
          host={host}
          settingKey="nestWorkspaces"
          title={t('orcam.settings.workspace.nest', 'Group by project')}
          fallback
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.workspace.cleanup', 'Automatic cleanup')}>
        <ListRow
          title={t('orcam.settings.workspace.review', 'Review and clean up workspaces manually')}
          navigates
          onPress={() => router.push('/orcam-projects')}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteMerged"
          title={t('orcam.settings.workspace.deleteMerged', 'Remove merged workspaces')}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteUnchanged"
          title={t('orcam.settings.workspace.deleteUnchanged', 'Remove unchanged workspaces')}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteInactive"
          title={t('orcam.settings.workspace.deleteInactive', 'Clean up inactive workspaces')}
        />
        <PreferenceChoiceRow
          prefKey="cleanupInactiveDays"
          title={t('orcam.settings.workspace.inactiveDays', 'Days inactive')}
          options={[
            { value: 7, label: t('orcam.settings.workspace.days7', '7 days') },
            { value: 14, label: t('orcam.settings.workspace.days14', '14 days') },
            { value: 30, label: t('orcam.settings.workspace.days30', '30 days') },
            { value: 60, label: t('orcam.settings.workspace.days60', '60 days') }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteFinishedBots"
          title={t('orcam.settings.workspace.deleteBots', 'Remove completed bot workspaces')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.workspace.protection', 'Protection')}>
        <ListRow title={t('orcam.settings.workspace.alwaysKept', 'Always keep')} />
        <PreferenceSwitchRow
          prefKey="cleanupKeepIgnoredFiles"
          title={t('orcam.settings.workspace.keepIgnored', 'Keep workspaces with ignored files')}
        />
      </SettingsSection>
    </Page>
  )
}

export function OrcamGitSettingsScreen() {
  const t = useMobileTranslation()
  const host = useOrcamHostSettings()
  const router = useRouter()
  return (
    <Page title={t('orcam.settings.git.title', 'Git and reviews')}>
      <SettingsSection first>
        <HostChoiceRow
          host={host}
          settingKey="branchPrefix"
          title={t('orcam.settings.git.branchPrefix', 'Branch prefix')}
          options={[
            {
              value: 'git-username',
              label: t('orcam.settings.git.prefixUsername', 'Git username')
            },
            { value: 'custom', label: t('orcam.settings.git.prefixCustom', 'Custom') },
            { value: 'none', label: t('orcam.settings.git.prefixNone', 'None') }
          ]}
          fallback="git-username"
        />
        <HostTextRow
          host={host}
          settingKey="branchPrefixCustom"
          title={t('orcam.settings.git.branchPrefixCustom', 'Custom branch prefix')}
          placeholder="feature"
        />
        <HostSwitchRow
          host={host}
          settingKey="refreshLocalBaseRefOnWorktreeCreate"
          title={t('orcam.settings.git.keepMainUpToDate', 'Keep local main up to date')}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="deleteChatHistoryWithWorkspace"
          title={t(
            'orcam.settings.git.deleteHistoryWithWorkspace',
            'Delete agent history with workspace'
          )}
          fallback={false}
        />
        <PreferenceSwitchRow
          prefKey="confirmRunningSession"
          title={t('orcam.settings.git.confirmRunning', 'Confirm before stopping active sessions')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.git.aiAndReview', 'AI and code review')}>
        <NavRow
          title={t('orcam.settings.git.sourceControlAi', 'Commit and review prompts')}
          icon="git-review"
          onPress={() => router.push('/orcam-settings/projects?page=source-control')}
        />
        <NavRow
          title={t('orcam.settings.git.openProjects', 'Open projects and workspaces')}
          icon="projects"
          onPress={() => router.push('/orcam-projects')}
        />
        <ListRow title={t('orcam.settings.git.apiBudget', 'GitHub / GitLab limits')} />
      </SettingsSection>
    </Page>
  )
}

export function OrcamIntegrationsSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <Page title={t('orcam.settings.integrations.title', 'Integrations and connectors')}>
      <SettingsSection title={t('orcam.settings.integrations.review', 'Reviews and tasks')} first>
        <PreferenceSwitchRow prefKey="integrationGithub" title="GitHub" />
        <PreferenceSwitchRow prefKey="integrationGitlab" title="GitLab" />
        <PreferenceSwitchRow prefKey="integrationBitbucket" title="Bitbucket" />
        <PreferenceSwitchRow prefKey="integrationAzureDevops" title="Azure DevOps" />
        <PreferenceSwitchRow prefKey="integrationGitea" title="Gitea" />
        <PreferenceSwitchRow prefKey="integrationLinear" title="Linear" />
        <PreferenceSwitchRow prefKey="integrationJira" title="Jira" />
        <PreferenceSwitchRow
          prefKey="showTasksInTasks"
          title={t('orcam.settings.integrations.showInTasks', 'Show in tasks')}
        />
      </SettingsSection>
      <SettingsSection>
        <NavRow
          title={t('orcam.settings.integrations.openTasks', 'Open tasks')}
          icon="tasks"
          onPress={() => router.push(`/h/${ORCAM_LOCAL_HOST_ID}/tasks`)}
        />
        <NavRow
          title={t('orcam.settings.integrations.openGit', 'Git and review settings')}
          icon="git-review"
          onPress={() => router.push('/orcam-settings/git')}
        />
      </SettingsSection>
    </Page>
  )
}

export function OrcamPrivacySettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <Page title={t('orcam.settings.privacy.title', 'Privacy, search and diagnostics')}>
      <SettingsSection first>
        <PreferenceSwitchRow
          prefKey="telemetryEnabled"
          title={t('orcam.settings.privacy.telemetry', 'Share anonymous usage data')}
        />
        <PreferenceSwitchRow
          prefKey="sessionSearchEnabled"
          title={t('orcam.settings.privacy.sessionSearch', 'Search within sessions')}
        />
        <PreferenceSwitchRow
          prefKey="sessionSearchOpenInSidebar"
          title={t('orcam.settings.privacy.sessionSearchSidebar', 'Open search in sidebar')}
        />
        <PreferenceSwitchRow
          prefKey="diagnosticsReviewBeforeShare"
          title={t('orcam.settings.privacy.reviewDiagnostics', 'Review diagnostics before sending')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.privacy.diagnostics', 'Diagnostics and logs')}>
        <NavRow
          title={t('orcam.settings.privacy.troubleshoot', 'Troubleshooting')}
          icon="experimental"
          onPress={() => router.push('/troubleshoot')}
        />
        <NavRow
          title={t('orcam.settings.privacy.connectionLog', 'Connection logs')}
          icon="engine"
          onPress={() =>
            router.push({ pathname: '/connection-log', params: { hostId: ORCAM_LOCAL_HOST_ID } })
          }
        />
        <NavRow
          title={t('orcam.settings.privacy.about', 'About and privacy policy')}
          icon="info"
          onPress={() => router.push('/about')}
        />
        <ListRow
          title={t('orcam.settings.privacy.policy', 'Privacy policy (orca.dev/privacy)')}
          navigates
          onPress={() => void Linking.openURL('https://orca.dev/privacy').catch(() => undefined)}
        />
      </SettingsSection>
    </Page>
  )
}

export function OrcamExperimentalSettingsScreen() {
  const t = useMobileTranslation()
  const host = useOrcamHostSettings()
  return (
    <Page title={t('orcam.settings.experimental.title', 'Experimental features')}>
      <SettingsSection first>
        <PreferenceSwitchRow
          prefKey="experimentIdleSleepEnabled"
          title={t('orcam.settings.experimental.idleSleep', 'Put idle agents to sleep')}
        />
        <PreferenceChoiceRow
          prefKey="experimentIdleSleepMinutes"
          title={t('orcam.settings.experimental.idleMinutes', 'Idle minutes')}
          options={[
            { value: 15, label: '15' },
            { value: 30, label: '30' },
            { value: 60, label: '60' }
          ]}
        />
        <HostSwitchRow
          host={host}
          settingKey="experimentalShallowCloneRepack"
          title={t('orcam.settings.experimental.shallowRepack', 'Shallow clone storage cleanup')}
          fallback={false}
        />
        <PreferenceSwitchRow
          prefKey="experimentTerminalDiagnostics"
          title={t('orcam.settings.experimental.terminalDiagnostics', 'Diagnostic records')}
        />
      </SettingsSection>
    </Page>
  )
}
