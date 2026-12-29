import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { HOST_LIST_TARGET, NO_HOST_LIST_INPUT } from '../host-screen/catalog/host-list-queries'
import { useHostQuery } from '../query/host-query'
import { homeStatsQuery } from '../stats/home-stats-summary-read'
import { formatHomeAgentTime, totalHomeStats } from '../stats/home-stats-total'
import {
  setUsagePercentageDisplay,
  useUsagePercentageDisplay
} from '../accounts/usage/usage-percentage-display-preference'
import {
  HostChoiceRow,
  HostNumberRow,
  HostSwitchRow,
  PreferenceSwitchRow,
  useOrcamHostSettings
} from './orcam-host-settings'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { OrcaMIcon } from './ui/orcam-icon-adapter'
import { NavRow, Page } from './OrcamSettingsPageFrame'

export function OrcamBotsSettingsScreen() {
  const t = useMobileTranslation()
  const host = useOrcamHostSettings()
  return (
    <Page title={t('orcam.settings.bots.title', 'Bots')}>
      <SettingsSection first>
        <HostSwitchRow
          host={host}
          settingKey="botsEnabled"
          title={t('orcam.settings.bots.enabled', 'Enable bots')}
          fallback
        />
        <HostChoiceRow
          host={host}
          settingKey="botFollowUps"
          title={t('orcam.settings.bots.followUps', 'Queue follow-ups while a bot is working')}
          options={[
            { value: 'queue', label: t('orcam.settings.bots.queue', 'Queue until done') },
            { value: 'steer', label: t('orcam.settings.bots.steer', 'Interrupt the current step') }
          ]}
          fallback="queue"
        />
        <PreferenceSwitchRow
          prefKey="botAskBeforeSwitchAgent"
          title={t('orcam.settings.bots.askSwitch', 'Ask before switching bot agents')}
        />
        <PreferenceSwitchRow
          prefKey="botQueueFollowUps"
          title={t('orcam.settings.bots.queueFollowUps', 'Queue follow-ups while working')}
        />
        <PreferenceSwitchRow
          prefKey="botDeleteFinishedWorkspaces"
          title={t(
            'orcam.settings.bots.cleanupFinished',
            'Automatically remove completed bot workspaces'
          )}
        />
      </SettingsSection>
    </Page>
  )
}

export function OrcamChatVoiceSettingsScreen() {
  const t = useMobileTranslation()
  const host = useOrcamHostSettings()
  const router = useRouter()
  return (
    <Page title={t('orcam.settings.chatVoice.title', 'Chat and voice')}>
      <SettingsSection first>
        <NavRow
          title={t('orcam.settings.chatVoice.chatLayout', 'Chat text and layout')}
          icon="chat-voice"
          onPress={() => router.push('/native-chat-settings')}
        />
        <NavRow
          title={t('orcam.settings.chatVoice.voice', 'Voice and dictation')}
          icon="mic"
          onPress={() => router.push('/voice-settings')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.chatVoice.hostSettings', 'Chat')}>
        <HostSwitchRow
          host={host}
          settingKey="nativeChatAutoName"
          title={t('orcam.settings.chatVoice.autoName', 'Name sessions automatically')}
          fallback
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatResumeWorkOnRestart"
          title={t(
            'orcam.settings.chatVoice.resumeOnRestart',
            'Resume unfinished work after restart'
          )}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatAutoContinueAfterUsageLimit"
          title={t(
            'orcam.settings.chatVoice.continueAfterLimit',
            'Resume automatically after usage limits reset'
          )}
          fallback
        />
        <HostNumberRow
          host={host}
          settingKey="nativeChatIdleStopMinutes"
          title={t('orcam.settings.chatVoice.idleStop', 'Stop after inactivity (minutes)')}
          fallback={30}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatIdleCompaction"
          title={t('orcam.settings.chatVoice.idleCompaction', 'Compact context when idle')}
          fallback
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatBackgroundCompaction"
          title={t(
            'orcam.settings.chatVoice.backgroundCompaction',
            'Compact context in background'
          )}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatPromptSuggestionsFallback"
          title={t('orcam.settings.chatVoice.promptFallback', 'Prompt suggestion fallback')}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatInheritShellEnvironment"
          title={t(
            'orcam.settings.chatVoice.inheritShellEnv',
            'Inherit shell environment variables'
          )}
          fallback
        />
      </SettingsSection>
    </Page>
  )
}

export function OrcamOrchestrationSettingsScreen() {
  const t = useMobileTranslation()
  const host = useOrcamHostSettings()
  const router = useRouter()
  return (
    <Page title={t('orcam.settings.orchestration.title', 'Orchestration')}>
      <SettingsSection first>
        <HostNumberRow
          host={host}
          settingKey="nestedWorkerMaxDepth"
          title={t('orcam.settings.orchestration.maxDepth', 'Maximum worker nesting depth')}
          fallback={4}
        />
        <HostSwitchRow
          host={host}
          settingKey="orchestrationWorkerAutoReleaseEnabled"
          title={t(
            'orcam.settings.orchestration.autoRelease',
            'Release completed workers automatically'
          )}
          fallback
        />
        <HostSwitchRow
          host={host}
          settingKey="orchestrationCoordinatorApprovalsEnabled"
          title={t(
            'orcam.settings.orchestration.coordinatorApprovals',
            'Allow the coordinator to approve worker permissions'
          )}
          fallback={false}
          readOnly
        />
      </SettingsSection>
      <SettingsSection>
        <NavRow
          title={t('orcam.settings.orchestration.automations', 'Automations')}
          icon="automations"
          onPress={() => router.push(`/h/${ORCAM_LOCAL_HOST_ID}/automations`)}
        />
        <NavRow
          title={t('orcam.settings.orchestration.agents', 'Agents')}
          icon="agents"
          onPress={() => router.push('/orcam-agents')}
        />
      </SettingsSection>
    </Page>
  )
}

export function OrcamStatsSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const host = useHostClient(ORCAM_LOCAL_HOST_ID)
  const connected = host.state === 'connected'
  const statsQuery = useHostQuery(
    homeStatsQuery,
    { hostId: ORCAM_LOCAL_HOST_ID, client: host.client },
    HOST_LIST_TARGET,
    NO_HOST_LIST_INPUT,
    { enabled: connected }
  )
  const stats = totalHomeStats({ [ORCAM_LOCAL_HOST_ID]: statsQuery.data ?? null }, [
    ORCAM_LOCAL_HOST_ID
  ])
  const usageDisplay = useUsagePercentageDisplay()
  const colors = useMobileColors()
  return (
    <Page title={t('orcam.settings.stats.title', 'Usage')}>
      <SettingsSection title={t('orcam.settings.stats.summary', 'Agent statistics')} first>
        {stats ? (
          <>
            <ListRow
              title={t('orcam.settings.stats.agentsSpawned', 'Agents started')}
              value={String(stats.totalAgentsSpawned)}
              leading={<OrcaMIcon name="agents" size={18} color={colors.textSecondary} />}
            />
            <ListRow
              title={t('orcam.settings.stats.agentTime', 'Total work time')}
              value={formatHomeAgentTime(stats.totalAgentTimeMs, t)}
              leading={<OrcaMIcon name="clock" size={18} color={colors.textSecondary} />}
            />
            <ListRow
              title={t('orcam.settings.stats.prsCreated', 'PRs created')}
              value={String(stats.totalPRsCreated)}
              leading={<OrcaMIcon name="git-review" size={18} color={colors.textSecondary} />}
            />
          </>
        ) : (
          <ListRow
            title={
              statsQuery.isLoading
                ? t('orcam.settings.stats.loading', 'Loading statistics…')
                : t('orcam.settings.stats.unavailable', 'No statistics yet')
            }
          />
        )}
        <NavRow
          title={t('orcam.settings.stats.accounts', 'Agent sign-in and usage limits')}
          icon="accounts"
          onPress={() => router.push('/orcam-agents')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.stats.display', 'Usage bar')}>
        <ListRow
          title={t('orcam.settings.stats.showUsed', 'Show percentage used')}
          selected={usageDisplay === 'used'}
          onPress={() => setUsagePercentageDisplay('used')}
        />
        <ListRow
          title={t('orcam.settings.stats.showRemaining', 'Show percentage remaining')}
          selected={usageDisplay === 'remaining'}
          onPress={() => setUsagePercentageDisplay('remaining')}
        />
      </SettingsSection>
      {connected ? null : (
        <SettingsNote error>
          {t(
            'orcam.settings.stats.offline',
            'Statistics will refresh when the local engine connects.'
          )}
        </SettingsNote>
      )}
    </Page>
  )
}
