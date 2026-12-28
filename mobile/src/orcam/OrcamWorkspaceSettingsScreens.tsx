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
    <Page title={t('orcam.settings.workspace.title', '工作区与清理')}>
      <SettingsSection first>
        <ListRow
          title={t('orcam.settings.workspace.defaultRoot', '项目默认父目录')}
          value={defaultProjectsRoot}
          navigates
          onPress={() => router.push('/orcam-projects')}
        />
        <HostTextRow
          host={host}
          settingKey="workspaceDir"
          title={t('orcam.settings.workspace.workspaceDir', '工作区目录')}
          placeholder={defaultProjectsRoot}
        />
        <HostSwitchRow
          host={host}
          settingKey="nestWorkspaces"
          title={t('orcam.settings.workspace.nest', '按项目分文件夹')}
          fallback
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.workspace.cleanup', '自动清理')}>
        <ListRow
          title={t('orcam.settings.workspace.review', '审查并手动清理工作区')}
          navigates
          onPress={() => router.push('/orcam-projects')}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteMerged"
          title={t('orcam.settings.workspace.deleteMerged', '删除已合并工作区')}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteUnchanged"
          title={t('orcam.settings.workspace.deleteUnchanged', '删除无改动工作区')}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteInactive"
          title={t('orcam.settings.workspace.deleteInactive', '清理不活跃工作区')}
        />
        <PreferenceChoiceRow
          prefKey="cleanupInactiveDays"
          title={t('orcam.settings.workspace.inactiveDays', '不活跃天数')}
          options={[
            { value: 7, label: t('orcam.settings.workspace.days7', '7 天') },
            { value: 14, label: t('orcam.settings.workspace.days14', '14 天') },
            { value: 30, label: t('orcam.settings.workspace.days30', '30 天') },
            { value: 60, label: t('orcam.settings.workspace.days60', '60 天') }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteFinishedBots"
          title={t('orcam.settings.workspace.deleteBots', '删除已完成的 Bot 工作区')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.workspace.protection', '保护')}>
        <ListRow
          title={t('orcam.settings.workspace.alwaysKept', '始终保留')}
          subtitle={t(
            'orcam.settings.workspace.alwaysKeptList',
            '已固定、运行中的智能体、未保存的更改与未提交、未推送的提交'
          )}
          subtitleLines={2}
          wrapTitle
        />
        <PreferenceSwitchRow
          prefKey="cleanupKeepIgnoredFiles"
          title={t('orcam.settings.workspace.keepIgnored', '保留含忽略文件的工作区')}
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
    <Page title={t('orcam.settings.git.title', 'Git 与审查')}>
      <SettingsSection first>
        <HostChoiceRow
          host={host}
          settingKey="branchPrefix"
          title={t('orcam.settings.git.branchPrefix', '分支前缀')}
          options={[
            { value: 'git-username', label: t('orcam.settings.git.prefixUsername', 'Git 用户名') },
            { value: 'custom', label: t('orcam.settings.git.prefixCustom', '自定义') },
            { value: 'none', label: t('orcam.settings.git.prefixNone', '无') }
          ]}
          fallback="git-username"
        />
        <HostTextRow
          host={host}
          settingKey="branchPrefixCustom"
          title={t('orcam.settings.git.branchPrefixCustom', '自定义分支前缀')}
          placeholder="feature"
        />
        <HostSwitchRow
          host={host}
          settingKey="refreshLocalBaseRefOnWorktreeCreate"
          title={t('orcam.settings.git.keepMainUpToDate', '保持本地 main 最新')}
          subtitle={t('orcam.settings.git.keepMainUpToDateHint', '创建工作区时更新主线')}
          fallback={false}
        />
        <HostSwitchRow
          host={host}
          settingKey="deleteChatHistoryWithWorkspace"
          title={t('orcam.settings.git.deleteHistoryWithWorkspace', '随工作区删除智能体历史')}
          fallback={false}
        />
        <PreferenceSwitchRow
          prefKey="confirmRunningSession"
          title={t('orcam.settings.git.confirmRunning', '停止运行中会话前确认')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.git.aiAndReview', 'AI 与代码审查')}>
        <NavRow
          title={t('orcam.settings.git.sourceControlAi', '提交与审查提示词')}
          icon="git-review"
          onPress={() => router.push('/orcam-settings/projects?page=source-control')}
        />
        <NavRow
          title={t('orcam.settings.git.openProjects', '打开项目与工作区')}
          icon="projects"
          onPress={() => router.push('/orcam-projects')}
        />
        <ListRow title={t('orcam.settings.git.apiBudget', 'GitHub / GitLab 额度')} />
      </SettingsSection>
    </Page>
  )
}

export function OrcamIntegrationsSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <Page title={t('orcam.settings.integrations.title', '集成与连接器')}>
      <SettingsSection title={t('orcam.settings.integrations.review', '评审与任务')} first>
        <PreferenceSwitchRow prefKey="integrationGithub" title="GitHub" />
        <PreferenceSwitchRow prefKey="integrationGitlab" title="GitLab" />
        <PreferenceSwitchRow prefKey="integrationBitbucket" title="Bitbucket" />
        <PreferenceSwitchRow prefKey="integrationAzureDevops" title="Azure DevOps" />
        <PreferenceSwitchRow prefKey="integrationGitea" title="Gitea" />
        <PreferenceSwitchRow prefKey="integrationLinear" title="Linear" />
        <PreferenceSwitchRow prefKey="integrationJira" title="Jira" />
        <PreferenceSwitchRow
          prefKey="showTasksInTasks"
          title={t('orcam.settings.integrations.showInTasks', '在任务中显示')}
        />
      </SettingsSection>
      <SettingsSection>
        <NavRow
          title={t('orcam.settings.integrations.openTasks', '打开任务')}
          icon="tasks"
          onPress={() => router.push(`/h/${ORCAM_LOCAL_HOST_ID}/tasks`)}
        />
        <NavRow
          title={t('orcam.settings.integrations.openGit', 'Git 与审查设置')}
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
    <Page title={t('orcam.settings.privacy.title', '隐私 / 搜索 / 诊断')}>
      <SettingsSection first>
        <PreferenceSwitchRow
          prefKey="telemetryEnabled"
          title={t('orcam.settings.privacy.telemetry', '共享匿名使用数据')}
        />
        <PreferenceSwitchRow
          prefKey="sessionSearchEnabled"
          title={t('orcam.settings.privacy.sessionSearch', '搜索会话内部')}
        />
        <PreferenceSwitchRow
          prefKey="sessionSearchOpenInSidebar"
          title={t('orcam.settings.privacy.sessionSearchSidebar', '在侧栏打开搜索')}
        />
        <PreferenceSwitchRow
          prefKey="diagnosticsReviewBeforeShare"
          title={t('orcam.settings.privacy.reviewDiagnostics', '发送诊断前先审阅')}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.privacy.diagnostics', '诊断与日志')}>
        <NavRow
          title={t('orcam.settings.privacy.troubleshoot', '故障排查')}
          icon="experimental"
          onPress={() => router.push('/troubleshoot')}
        />
        <NavRow
          title={t('orcam.settings.privacy.connectionLog', '连接日志')}
          icon="engine"
          onPress={() =>
            router.push({ pathname: '/connection-log', params: { hostId: ORCAM_LOCAL_HOST_ID } })
          }
        />
        <NavRow
          title={t('orcam.settings.privacy.about', '关于与隐私政策')}
          icon="info"
          onPress={() => router.push('/about')}
        />
        <ListRow
          title={t('orcam.settings.privacy.policy', '隐私政策（orca.dev/privacy）')}
          subtitle={t('orcam.settings.privacy.policyHint', '在系统浏览器中打开')}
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
    <Page title={t('orcam.settings.experimental.title', '实验功能')}>
      <SettingsSection first>
        <PreferenceSwitchRow
          prefKey="experimentIdleSleepEnabled"
          title={t('orcam.settings.experimental.idleSleep', '空闲智能体休眠')}
          subtitle={t('orcam.settings.experimental.idleSleepHint', '后台空闲时释放内存与电量')}
        />
        <PreferenceChoiceRow
          prefKey="experimentIdleSleepMinutes"
          title={t('orcam.settings.experimental.idleMinutes', '空闲分钟数')}
          options={[
            { value: 15, label: '15' },
            { value: 30, label: '30' },
            { value: 60, label: '60' }
          ]}
        />
        <HostSwitchRow
          host={host}
          settingKey="experimentalShallowCloneRepack"
          title={t('orcam.settings.experimental.shallowRepack', '浅克隆 Git 存储整理')}
          fallback={false}
        />
        <PreferenceSwitchRow
          prefKey="experimentTerminalDiagnostics"
          title={t('orcam.settings.experimental.terminalDiagnostics', '诊断记录')}
        />
      </SettingsSection>
    </Page>
  )
}
