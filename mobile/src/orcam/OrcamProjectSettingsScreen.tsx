import { useLocalSearchParams, useRouter } from 'expo-router'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { PreferenceChoiceRow, PreferenceSwitchRow, PreferenceTextRow } from './orcam-host-settings'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { OrcaMIcon } from './ui/orcam-icon-adapter'

export type OrcamProjectSettingPageId =
  | 'general'
  | 'repositories'
  | 'secrets'
  | 'hooks'
  | 'worktrees'
  | 'trust'
  | 'mcp'
  | 'source-control'

export const ORCAM_PROJECT_SETTING_PAGES: readonly {
  id: OrcamProjectSettingPageId
  titleZh: string
  titleEn: string
  descriptionZh: string
  descriptionEn: string
}[] = [
  {
    id: 'general',
    titleZh: '通用',
    titleEn: 'General',
    descriptionZh: '项目名称、图标与颜色、默认 Jira 项目、侧栏隐藏',
    descriptionEn: 'Project name, icon and color, default Jira project, sidebar visibility'
  },
  {
    id: 'repositories',
    titleZh: '仓库与文件夹',
    titleEn: 'Repositories & folders',
    descriptionZh: '项目成员、远端、基线分支与本地 PRoot 目录',
    descriptionEn: 'Members, remotes, base branches and local PRoot folders'
  },
  {
    id: 'secrets',
    titleZh: '密钥与环境',
    titleEn: 'Secrets & environment',
    descriptionZh: '环境变量、.env 导入与本地安全存储中的 Secret',
    descriptionEn: 'Environment variables, .env import and secrets in local secure storage'
  },
  {
    id: 'hooks',
    titleZh: 'Hooks 与清理',
    titleEn: 'Hooks & cleanup',
    descriptionZh: 'Setup / Archive 脚本、orca.yaml 来源与项目清理规则',
    descriptionEn: 'Setup/archive scripts, orca.yaml source and project cleanup rules'
  },
  {
    id: 'worktrees',
    titleZh: '工作树与文件',
    titleEn: 'Worktrees & files',
    descriptionZh: '工作树位置、稀疏预设与 Formatter',
    descriptionEn: 'Worktree location, sparse presets and formatter'
  },
  {
    id: 'trust',
    titleZh: '智能体信任与浏览器',
    titleEn: 'Agent trust & browser',
    descriptionZh: '仓库信任策略与手机浏览器配置文件',
    descriptionEn: 'Repository trust policy and phone browser profile'
  },
  {
    id: 'mcp',
    titleZh: '项目 MCP 服务器',
    titleEn: 'Project MCP servers',
    descriptionZh: '继承全局或项目覆盖，管理 .mcp.json',
    descriptionEn: 'Inherit global or override per project, manage .mcp.json'
  },
  {
    id: 'source-control',
    titleZh: '源码管理与 GitHub',
    titleEn: 'Source Control & GitHub',
    descriptionZh: 'Fork 同步、GitHub 账号、AI 提交 / PR 食谱与托管审查默认值',
    descriptionEn: 'Fork sync, GitHub account, AI commit/PR recipes and hosted review defaults'
  }
]

function isProjectPage(value: unknown): value is OrcamProjectSettingPageId {
  return ORCAM_PROJECT_SETTING_PAGES.some((page) => page.id === value)
}

export function OrcamProjectSettingsScreen() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const router = useRouter()
  const params = useLocalSearchParams<{ page?: string }>()
  const page = isProjectPage(params.page) ? params.page : null
  const meta = page ? ORCAM_PROJECT_SETTING_PAGES.find((item) => item.id === page) : null

  if (meta) {
    return (
      <SettingsScreen
        title={`${t('orcam.projectSettings.title', 'Project settings')} · ${t(
          `orcam.projectSettings.${meta.id}.title`,
          meta.titleEn
        )}`}
        onBack={() => router.back()}
      >
        {page === 'general' ? <GeneralPage /> : null}
        {page === 'repositories' ? <RepositoriesPage /> : null}
        {page === 'secrets' ? <SecretsPage /> : null}
        {page === 'hooks' ? <HooksPage /> : null}
        {page === 'worktrees' ? <WorktreesPage /> : null}
        {page === 'trust' ? <TrustPage /> : null}
        {page === 'mcp' ? <McpPage /> : null}
        {page === 'source-control' ? <SourceControlPage /> : null}
        <SettingsNote>
          {t('orcam.projectSettings.localNote', 'These preferences are saved only on this device.')}
        </SettingsNote>
      </SettingsScreen>
    )
  }

  return (
    <SettingsScreen
      title={t('orcam.projectSettings.title', 'Project settings')}
      onBack={() => router.back()}
    >
      <SettingsSection first separatorInset={LIST_LEADING_INSET}>
        {ORCAM_PROJECT_SETTING_PAGES.map((item) => (
          <ListRow
            key={item.id}
            title={t(`orcam.projectSettings.${item.id}.title`, item.titleEn)}
            leading={
              <OrcaMIcon
                name={
                  item.id === 'repositories'
                    ? 'folder'
                    : item.id === 'secrets'
                      ? 'lock'
                      : item.id === 'hooks'
                        ? 'orchestration'
                        : item.id === 'worktrees'
                          ? 'worktree'
                          : item.id === 'trust'
                            ? 'shield'
                            : item.id === 'mcp'
                              ? 'integrations'
                              : item.id === 'source-control'
                                ? 'git-review'
                                : 'projects'
                }
                size={18}
                color={colors.textSecondary}
              />
            }
            navigates
            onPress={() =>
              router.push({ pathname: '/orcam-settings/projects', params: { page: item.id } })
            }
          />
        ))}
      </SettingsSection>
      <SettingsSection>
        <ListRow
          title={t('orcam.projectSettings.openProjects', 'Open projects and workspaces')}
          navigates
          onPress={() => router.push('/orcam-projects')}
        />
      </SettingsSection>
    </SettingsScreen>
  )
}

function GeneralPage() {
  const t = useMobileTranslation()
  return (
    <SettingsSection first>
      <PreferenceTextRow
        prefKey="projectDisplayName"
        title={t('orcam.projectSettings.general.displayName', 'Display name')}
      />
      <PreferenceTextRow
        prefKey="projectIconColor"
        title={t('orcam.projectSettings.general.iconColor', 'Project icon color')}
        placeholder="#225be3"
      />
      <PreferenceTextRow
        prefKey="projectDefaultJiraProject"
        title={t('orcam.projectSettings.general.jiraProject', 'Default Jira project')}
        placeholder={t('orcam.projectSettings.general.jiraProjectPlaceholder', 'For example, PROJ')}
      />
      <PreferenceSwitchRow
        prefKey="projectHideFromSidebar"
        title={t('orcam.projectSettings.general.hideSidebar', 'Hide this project in the sidebar')}
      />
    </SettingsSection>
  )
}

function RepositoriesPage() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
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
        value="/sdcard/Download"
      />
    </SettingsSection>
  )
}

function SecretsPage() {
  const t = useMobileTranslation()
  return (
    <SettingsSection first>
      <PreferenceTextRow
        prefKey="projectEnvVars"
        title={t('orcam.projectSettings.secrets.envVars', 'Environment variables')}
        subtitle={t('orcam.projectSettings.secrets.envVarsHint', 'One KEY=VALUE per line')}
        placeholder="API_BASE=https://example.com"
      />
      <ListRow
        title={t('orcam.projectSettings.secrets.valueStorage', 'Secret storage')}
        value={t('orcam.projectSettings.secrets.localSecure', 'Secure device storage')}
      />
    </SettingsSection>
  )
}

function HooksPage() {
  const t = useMobileTranslation()
  return (
    <>
      <SettingsSection first>
        <PreferenceTextRow
          prefKey="projectHooksSetupScript"
          title={t('orcam.projectSettings.hooks.setup', 'Setup script')}
          placeholder="npm install"
        />
        <PreferenceTextRow
          prefKey="projectHooksArchiveScript"
          title={t('orcam.projectSettings.hooks.archive', 'Archive script')}
          placeholder={t('orcam.projectSettings.hooks.cleanup', 'Clean up temporary agent files')}
        />
        <PreferenceChoiceRow
          prefKey="projectHooksRunPolicy"
          title={t('orcam.projectSettings.hooks.runPolicy', 'When to run')}
          options={[
            { value: 'ask', label: t('orcam.projectSettings.hooks.ask', 'Always ask') },
            { value: 'run', label: t('orcam.projectSettings.hooks.run', 'Run by default') },
            { value: 'skip', label: t('orcam.projectSettings.hooks.skip', 'Skip by default') }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="projectHooksWait"
          title={t('orcam.projectSettings.hooks.wait', 'Wait for setup before starting agents')}
        />
        <PreferenceChoiceRow
          prefKey="projectHooksSource"
          title={t('orcam.projectSettings.hooks.source', 'Command source')}
          options={[
            {
              value: 'orca-yaml',
              label: t('orcam.projectSettings.hooks.sourceYaml', 'orca.yaml only')
            },
            { value: 'local', label: t('orcam.projectSettings.hooks.sourceLocal', 'Local only') },
            { value: 'both', label: t('orcam.projectSettings.hooks.sourceBoth', 'Both') }
          ]}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.projectSettings.hooks.cleanup', 'Project cleanup rules')}>
        <PreferenceChoiceRow
          prefKey="projectCleanupMode"
          title={t('orcam.projectSettings.hooks.cleanupMode', 'Workspace cleanup')}
          options={[
            { value: 'off', label: t('orcam.projectSettings.hooks.cleanupOff', 'Off') },
            {
              value: 'global',
              label: t('orcam.projectSettings.hooks.cleanupGlobal', 'Use global settings')
            },
            { value: 'custom', label: t('orcam.projectSettings.hooks.cleanupCustom', 'Custom') }
          ]}
        />
      </SettingsSection>
    </>
  )
}

function WorktreesPage() {
  const t = useMobileTranslation()
  return (
    <SettingsSection first>
      <PreferenceTextRow
        prefKey="projectWorktreeLocation"
        title={t('orcam.projectSettings.worktrees.location', 'Worktree location')}
        placeholder={t(
          'orcam.projectSettings.worktrees.locationPlaceholder',
          'Relative to project root'
        )}
      />
      <PreferenceTextRow
        prefKey="projectFormatterCommand"
        title={t('orcam.projectSettings.worktrees.formatter', 'Formatter command')}
        placeholder="prettier --stdin-filepath ${relativeFile}"
      />
    </SettingsSection>
  )
}

function TrustPage() {
  const t = useMobileTranslation()
  return (
    <SettingsSection first>
      <PreferenceChoiceRow
        prefKey="projectTrustMode"
        title={t('orcam.projectSettings.trust.mode', 'Agent trust')}
        options={[
          {
            value: 'trust',
            label: t('orcam.projectSettings.trust.trust', 'Trust repository in advance')
          },
          { value: 'ask', label: t('orcam.projectSettings.trust.ask', 'Let agents ask') }
        ]}
      />
    </SettingsSection>
  )
}

function McpPage() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <SettingsSection first>
      <PreferenceChoiceRow
        prefKey="projectMcpMode"
        title={t('orcam.projectSettings.mcp.mode', 'Project MCP policy')}
        options={[
          {
            value: 'inherit',
            label: t('orcam.projectSettings.mcp.inherit', 'Use global settings')
          },
          { value: 'override', label: t('orcam.projectSettings.mcp.override', 'Project override') },
          { value: 'off', label: t('orcam.projectSettings.mcp.off', 'Disable for this project') }
        ]}
      />
      <ListRow
        title={t('orcam.projectSettings.mcp.open', 'Open MCP servers')}
        navigates
        onPress={() => router.push('/orcam-skills')}
      />
      <ListRow
        title={t('orcam.projectSettings.mcp.hostPage', 'Open host MCP settings')}
        subtitle={`/h/${ORCAM_LOCAL_HOST_ID}/mcp`}
        navigates
        onPress={() => router.push(`/h/${ORCAM_LOCAL_HOST_ID}/mcp`)}
      />
    </SettingsSection>
  )
}

function SourceControlPage() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <>
      <SettingsSection first>
        <PreferenceSwitchRow
          prefKey="projectSourceControlAi"
          title={t('orcam.projectSettings.sourceControl.ai', 'Show AI actions in source control')}
        />
        <PreferenceSwitchRow
          prefKey="projectForkSync"
          title={t('orcam.projectSettings.sourceControl.forkSync', 'Keep fork in sync')}
        />
        <PreferenceSwitchRow
          prefKey="projectPrDraftByDefault"
          title={t('orcam.projectSettings.sourceControl.draftPr', 'Create draft PRs by default')}
        />
      </SettingsSection>
      <SettingsSection>
        <ListRow title={t('orcam.projectSettings.sourceControl.githubAccount', 'GitHub account')} />
        <ListRow
          title={t('orcam.projectSettings.sourceControl.openGit', 'Open Git and review settings')}
          navigates
          onPress={() => router.push('/orcam-settings/git')}
        />
      </SettingsSection>
    </>
  )
}
