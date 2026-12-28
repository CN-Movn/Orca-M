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
    <Page
      title={t('orcam.settings.workspace.title', '工作区与清理')}
      footer={t(
        'orcam.settings.workspace.footer',
        '手动清理与归档在项目页完成；自动清理规则、保护策略与已保存的本机偏好在此管理，实际清理由 orcad 在 PRoot 中执行。'
      )}
    >
      <SettingsSection first>
        <ListRow
          title={t('orcam.settings.workspace.defaultRoot', '项目默认父目录')}
          subtitle={t(
            'orcam.settings.workspace.defaultRootHint',
            '新建或克隆项目默认保存到此处；可切换到其他用户可见目录'
          )}
          value={defaultProjectsRoot}
          navigates
          onPress={() => router.push('/orcam-projects')}
        />
        <HostTextRow
          host={host}
          settingKey="workspaceDir"
          title={t('orcam.settings.workspace.workspaceDir', '工作区目录')}
          subtitle={t('orcam.settings.workspace.workspaceDirHint', '留空使用本机默认目录')}
          placeholder={defaultProjectsRoot}
        />
        <HostSwitchRow
          host={host}
          settingKey="nestWorkspaces"
          title={t('orcam.settings.workspace.nest', '按项目分文件夹')}
          fallback
        />
      </SettingsSection>
      <SettingsSection
        title={t('orcam.settings.workspace.cleanup', '自动清理规则（预留本机配置）')}
      >
        <ListRow
          title={t('orcam.settings.workspace.review', '审查并手动清理工作区')}
          subtitle={t(
            'orcam.settings.workspace.reviewHint',
            '打开项目与工作区列表，选择要删除或归档的工作区'
          )}
          navigates
          onPress={() => router.push('/orcam-projects')}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteMerged"
          title={t('orcam.settings.workspace.deleteMerged', '删除已合并工作区')}
          subtitle={t(
            'orcam.settings.workspace.deleteMergedHint',
            '所有更改已进入合并后的基线分支'
          )}
        />
        <PreferenceSwitchRow
          prefKey="cleanupDeleteUnchanged"
          title={t('orcam.settings.workspace.deleteUnchanged', '删除无改动工作区')}
          subtitle={t('orcam.settings.workspace.deleteUnchangedHint', '相对基线没有编辑或提交')}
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
            '已固定、运行中的智能体或终端、未保存的编辑器更改、未提交更改与未推送提交'
          )}
          subtitleLines={3}
          wrapTitle
        />
        <PreferenceSwitchRow
          prefKey="cleanupKeepIgnoredFiles"
          title={t('orcam.settings.workspace.keepIgnored', '保留含忽略文件的工作区')}
          subtitle={t(
            'orcam.settings.workspace.keepIgnoredHint',
            '.env / 本地配置可能被删除且不可恢复'
          )}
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
    <Page
      title={t('orcam.settings.git.title', 'Git 与审查')}
      footer={t(
        'orcam.settings.git.footer',
        '分支与审查配置直读或写本机 orcad；PR 创建、Diff 与代码审查在对应项目会话中完成；多主机复制与远程仓库成员在本机模式裁剪。'
      )}
    >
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
          subtitle={t(
            'orcam.settings.git.keepMainUpToDateHint',
            '创建工作区时 fetch 并 fast-forward 本地基线分支'
          )}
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
          title={t('orcam.settings.git.sourceControlAi', '源代码管理 AI 食谱')}
          subtitle={t(
            'orcam.settings.git.sourceControlAiHint',
            'Commit 消息、PR 详情、分支名、冲突解决与审阅食谱'
          )}
          icon="git-review"
          onPress={() => router.push('/orcam-settings/projects?page=source-control')}
        />
        <NavRow
          title={t('orcam.settings.git.openProjects', '打开项目与工作区')}
          subtitle={t(
            'orcam.settings.git.openProjectsHint',
            '在项目会话中查看 Changes / Diff / PR'
          )}
          icon="projects"
          onPress={() => router.push('/orcam-projects')}
        />
        <ListRow
          title={t('orcam.settings.git.apiBudget', 'GitHub / GitLab API 额度')}
          subtitle={t(
            'orcam.settings.git.apiBudgetHint',
            '使用 PRoot 内 gh / glab CLI 的本地登录状态进行查询'
          )}
        />
      </SettingsSection>
    </Page>
  )
}

export function OrcamIntegrationsSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <Page
      title={t('orcam.settings.integrations.title', '集成与连接器')}
      footer={t(
        'orcam.settings.integrations.footer',
        '连接器凭据保存在本机 PRoot CLI 或 Android 安全存储中；多主机徽标与云端 GitHub App 在本机模式裁剪。'
      )}
    >
      <SettingsSection title={t('orcam.settings.integrations.review', '评审与任务提供商')} first>
        <PreferenceSwitchRow
          prefKey="integrationGithub"
          title="GitHub"
          subtitle={t('orcam.settings.integrations.githubHint', 'PR、Issues、Checks 与评审')}
        />
        <PreferenceSwitchRow
          prefKey="integrationGitlab"
          title="GitLab"
          subtitle={t('orcam.settings.integrations.gitlabHint', 'Merge Requests 与 Issues')}
        />
        <PreferenceSwitchRow prefKey="integrationBitbucket" title="Bitbucket" />
        <PreferenceSwitchRow prefKey="integrationAzureDevops" title="Azure DevOps" />
        <PreferenceSwitchRow prefKey="integrationGitea" title="Gitea" />
        <PreferenceSwitchRow
          prefKey="integrationLinear"
          title="Linear"
          subtitle={t('orcam.settings.integrations.linearHint', 'Linear 任务与问题关联')}
        />
        <PreferenceSwitchRow
          prefKey="integrationJira"
          title="Jira"
          subtitle={t('orcam.settings.integrations.jiraHint', 'Jira 项目与问题键')}
        />
        <PreferenceSwitchRow
          prefKey="showTasksInTasks"
          title={t('orcam.settings.integrations.showInTasks', '在任务中显示')}
          subtitle={t('orcam.settings.integrations.showInTasksHint', '至少保留一个任务提供商')}
        />
      </SettingsSection>
      <SettingsSection>
        <NavRow
          title={t('orcam.settings.integrations.openTasks', '打开 Tasks')}
          subtitle={t(
            'orcam.settings.integrations.openTasksHint',
            '查看 GitHub / GitLab / Linear / Jira 任务'
          )}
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
    <Page
      title={t('orcam.settings.privacy.title', '隐私 / 搜索 / 诊断')}
      footer={t(
        'orcam.settings.privacy.footer',
        '遥测默认关闭；诊断导出仅在本机生成脱敏文件，不会自动上传；macOS TCC 权限与远程服务器诊断已裁剪。'
      )}
    >
      <SettingsSection first>
        <PreferenceSwitchRow
          prefKey="telemetryEnabled"
          title={t('orcam.settings.privacy.telemetry', '共享匿名使用数据')}
          subtitle={t('orcam.settings.privacy.telemetryHint', '仅本机统计，不包含会话内容或文件')}
        />
        <PreferenceSwitchRow
          prefKey="sessionSearchEnabled"
          title={t('orcam.settings.privacy.sessionSearch', '搜索会话内部')}
          subtitle={t(
            'orcam.settings.privacy.sessionSearchHint',
            '在本机 orcad 索引的智能体会话中搜索'
          )}
        />
        <PreferenceSwitchRow
          prefKey="sessionSearchOpenInSidebar"
          title={t('orcam.settings.privacy.sessionSearchSidebar', '在侧栏打开搜索')}
        />
        <PreferenceSwitchRow
          prefKey="diagnosticsReviewBeforeShare"
          title={t('orcam.settings.privacy.reviewDiagnostics', '发送诊断前先审阅')}
          subtitle={t(
            'orcam.settings.privacy.reviewDiagnosticsHint',
            '生成脱敏诊断文件后由你决定是否分享'
          )}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.settings.privacy.diagnostics', '诊断与日志')}>
        <NavRow
          title={t('orcam.settings.privacy.troubleshoot', '故障排查')}
          subtitle={t('orcam.settings.privacy.troubleshootHint', '运行本机检查并查看常见问题')}
          icon="experimental"
          onPress={() => router.push('/troubleshoot')}
        />
        <NavRow
          title={t('orcam.settings.privacy.connectionLog', '连接日志')}
          subtitle={t('orcam.settings.privacy.connectionLogHint', '查看本机 orcad 连接与重连日志')}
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
    <Page
      title={t('orcam.settings.experimental.title', '实验功能')}
      footer={t(
        'orcam.settings.experimental.footer',
        '桌面端的宠物、独立 Agent 面板、共享 Codex 服务器、Bun AOT 与云 VM 配方不适用于本机 Android，已裁剪。'
      )}
    >
      <SettingsSection first>
        <PreferenceSwitchRow
          prefKey="experimentIdleSleepEnabled"
          title={t('orcam.settings.experimental.idleSleep', '空闲智能体休眠')}
          subtitle={t(
            'orcam.settings.experimental.idleSleepHint',
            '后台空闲时休眠智能体会话以节省电量与内存'
          )}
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
          subtitle={t(
            'orcam.settings.experimental.shallowRepackHint',
            '由本机 PRoot git repack 整理浅克隆'
          )}
          fallback={false}
        />
        <PreferenceSwitchRow
          prefKey="experimentTerminalDiagnostics"
          title={t('orcam.settings.experimental.terminalDiagnostics', '终端渲染诊断记录')}
          subtitle={t(
            'orcam.settings.experimental.terminalDiagnosticsHint',
            '记录终端输入输出诊断摘要'
          )}
        />
      </SettingsSection>
    </Page>
  )
}
