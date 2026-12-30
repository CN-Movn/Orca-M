import { useRouter } from 'expo-router'

import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection } from '../settings/settings-screen-frame'
import {
  HostChoiceRow,
  HostSwitchRow,
  HostTextRow,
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
    <Page title={t('orcam.settings.workspace.title', 'Workspaces')}>
      {host.error ? <SettingsNote error>{host.error}</SettingsNote> : null}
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
    </Page>
  )
}

export function OrcamGitSettingsScreen() {
  const t = useMobileTranslation()
  const host = useOrcamHostSettings()
  const router = useRouter()
  return (
    <Page title={t('orcam.settings.git.title', 'Git and reviews')}>
      {host.error ? <SettingsNote error>{host.error}</SettingsNote> : null}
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
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.git.aiAndReview', 'AI and code review')}>
        <NavRow
          title={t('orcam.settings.git.openProjects', 'Open projects and workspaces')}
          icon="projects"
          onPress={() => router.push('/orcam-projects')}
        />
      </SettingsSection>
    </Page>
  )
}

export function OrcamIntegrationsSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <Page title={t('orcam.settings.integrations.title', 'Integrations and connectors')}>
      <SettingsSection first>
        <NavRow
          title={t('orcam.account.title', 'Orca Cloud account')}
          subtitle={t(
            'orcam.account.signInDescription',
            'Sign in on this device to connect GitHub, Linear, Slack, Webhooks and share bots.'
          )}
          icon="accounts"
          onPress={() => router.push('/orcam-account')}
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
    <Page title={t('orcam.settings.privacy.title', 'Privacy and diagnostics')}>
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
          title={t('orcam.settings.privacy.about', 'About and project homepage')}
          icon="info"
          onPress={() => router.push('/about')}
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
      {host.error ? <SettingsNote error>{host.error}</SettingsNote> : null}
      <SettingsSection first>
        <HostSwitchRow
          host={host}
          settingKey="experimentalShallowCloneRepack"
          title={t('orcam.settings.experimental.shallowRepack', 'Shallow clone storage cleanup')}
          fallback={false}
        />
      </SettingsSection>
    </Page>
  )
}
