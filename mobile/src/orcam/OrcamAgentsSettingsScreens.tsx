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
          title={t('orcam.settings.bots.enabled', '启用 Bots')}
          fallback
        />
        <HostChoiceRow
          host={host}
          settingKey="botFollowUps"
          title={t('orcam.settings.bots.followUps', 'Bot 工作时排队跟进')}
          options={[
            { value: 'queue', label: t('orcam.settings.bots.queue', '排队等待完成后处理') },
            { value: 'steer', label: t('orcam.settings.bots.steer', '立即插入当前步骤') }
          ]}
          fallback="queue"
        />
        <PreferenceSwitchRow
          prefKey="botAskBeforeSwitchAgent"
          title={t('orcam.settings.bots.askSwitch', '切换 Bot 智能体前询问')}
        />
        <PreferenceSwitchRow
          prefKey="botQueueFollowUps"
          title={t('orcam.settings.bots.queueFollowUps', '工作时排队跟进')}
        />
        <PreferenceSwitchRow
          prefKey="botDeleteFinishedWorkspaces"
          title={t('orcam.settings.bots.cleanupFinished', '自动删除已完成的 Bot 工作区')}
          subtitle={t('orcam.settings.bots.cleanupFinishedHint', '保留未提交更改与未合并分支')}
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
    <Page title={t('orcam.settings.chatVoice.title', '对话与语音')}>
      <SettingsSection first>
        <NavRow
          title={t('orcam.settings.chatVoice.chatLayout', '聊天文字与排版')}
          icon="chat-voice"
          onPress={() => router.push('/native-chat-settings')}
        />
        <NavRow
          title={t('orcam.settings.chatVoice.voice', '语音与听写')}
          icon="mic"
          onPress={() => router.push('/voice-settings')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.chatVoice.hostSettings', '对话')}>
        <HostSwitchRow
          host={host}
          settingKey="nativeChatAutoName"
          title={t('orcam.settings.chatVoice.autoName', '自动命名会话')}
          fallback
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatResumeWorkOnRestart"
          title={t('orcam.settings.chatVoice.resumeOnRestart', '重启后恢复未完成工作')}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatAutoContinueAfterUsageLimit"
          title={t('orcam.settings.chatVoice.continueAfterLimit', '达到用量限制后自动继续')}
          fallback
        />
        <HostNumberRow
          host={host}
          settingKey="nativeChatIdleStopMinutes"
          title={t('orcam.settings.chatVoice.idleStop', '空闲自动停止（分钟）')}
          subtitle={t('orcam.settings.chatVoice.idleStopHint', '0 表示不自动停止')}
          fallback={30}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatIdleCompaction"
          title={t('orcam.settings.chatVoice.idleCompaction', '空闲时压缩上下文')}
          fallback
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatBackgroundCompaction"
          title={t('orcam.settings.chatVoice.backgroundCompaction', '后台压缩上下文')}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatClaudeArtifactTool"
          title={t('orcam.settings.chatVoice.claudeArtifactTool', 'Claude Artifacts 工具')}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatPromptSuggestionsFallback"
          title={t('orcam.settings.chatVoice.promptFallback', '提示建议回退')}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="nativeChatInheritShellEnvironment"
          title={t('orcam.settings.chatVoice.inheritShellEnv', '继承 Shell 环境变量')}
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
    <Page title={t('orcam.settings.orchestration.title', '编排')}>
      <SettingsSection first>
        <HostNumberRow
          host={host}
          settingKey="nestedWorkerMaxDepth"
          title={t('orcam.settings.orchestration.maxDepth', 'Worker 最大嵌套深度')}
          subtitle={t('orcam.settings.orchestration.maxDepthHint', '1 表示禁止子 Worker')}
          fallback={4}
        />
        <HostSwitchRow
          host={host}
          settingKey="orchestrationWorkerAutoReleaseEnabled"
          title={t('orcam.settings.orchestration.autoRelease', '自动释放已完成 Worker')}
          fallback
        />
        <HostSwitchRow
          host={host}
          settingKey="orchestrationCoordinatorApprovalsEnabled"
          title={t(
            'orcam.settings.orchestration.coordinatorApprovals',
            '协调者代答 Worker 权限审批'
          )}
          fallback={false}
          readOnly
        />
      </SettingsSection>
      <SettingsSection>
        <NavRow
          title={t('orcam.settings.orchestration.automations', '自动化')}
          icon="automations"
          onPress={() => router.push(`/h/${ORCAM_LOCAL_HOST_ID}/automations`)}
        />
        <NavRow
          title={t('orcam.settings.orchestration.agents', '智能体')}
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
    <Page title={t('orcam.settings.stats.title', '用量统计')}>
      <SettingsSection title={t('orcam.settings.stats.summary', '智能体统计')} first>
        {stats ? (
          <>
            <ListRow
              title={t('orcam.settings.stats.agentsSpawned', '已启动智能体')}
              value={String(stats.totalAgentsSpawned)}
              leading={<OrcaMIcon name="agents" size={18} color={colors.textSecondary} />}
            />
            <ListRow
              title={t('orcam.settings.stats.agentTime', '累计工作时间')}
              value={formatHomeAgentTime(stats.totalAgentTimeMs, t)}
              leading={<OrcaMIcon name="clock" size={18} color={colors.textSecondary} />}
            />
            <ListRow
              title={t('orcam.settings.stats.prsCreated', '创建的 PR')}
              value={String(stats.totalPRsCreated)}
              leading={<OrcaMIcon name="git-review" size={18} color={colors.textSecondary} />}
            />
          </>
        ) : (
          <ListRow
            title={
              statsQuery.isLoading
                ? t('orcam.settings.stats.loading', '正在读取统计…')
                : t('orcam.settings.stats.unavailable', '暂无统计数据')
            }
          />
        )}
        <NavRow
          title={t('orcam.settings.stats.accounts', 'AI 提供商账户与额度')}
          icon="accounts"
          onPress={() => router.push(`/orcam-accounts?hostId=${ORCAM_LOCAL_HOST_ID}`)}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.stats.display', '用量条显示')}>
        <ListRow
          title={t('orcam.settings.stats.showUsed', '显示已用百分比')}
          selected={usageDisplay === 'used'}
          onPress={() => setUsagePercentageDisplay('used')}
        />
        <ListRow
          title={t('orcam.settings.stats.showRemaining', '显示剩余百分比')}
          selected={usageDisplay === 'remaining'}
          onPress={() => setUsagePercentageDisplay('remaining')}
        />
      </SettingsSection>
      {connected ? null : (
        <SettingsNote error>
          {t('orcam.settings.stats.offline', '本机引擎尚未连接，统计将在连接后刷新。')}
        </SettingsNote>
      )}
    </Page>
  )
}
