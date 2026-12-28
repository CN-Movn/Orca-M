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
        title={`${t('orcam.projectSettings.title', '项目设置')} · ${t(
          `orcam.projectSettings.${meta.id}.title`,
          meta.titleZh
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
          {t(
            'orcam.projectSettings.localNote',
            '桌面端第 9 项 Windows / WSL 运行时子页在 Android 本机 PRoot 模式下裁剪；以上偏好保存在本机配置，项目文件与 hooks 由 PRoot 内 orcad 执行。'
          )}
        </SettingsNote>
      </SettingsScreen>
    )
  }

  return (
    <SettingsScreen
      title={t('orcam.projectSettings.title', '项目设置 Hub（8 子页）')}
      onBack={() => router.back()}
    >
      <SettingsSection
        first
        separatorInset={LIST_LEADING_INSET}
        footer={t(
          'orcam.projectSettings.hubFooter',
          '与 Orca 桌面端项目设置对应的 8 个本机适用子页；图标、仓库成员与 MCP 配置在 PRoot 项目目录中生效。'
        )}
      >
        {ORCAM_PROJECT_SETTING_PAGES.map((item) => (
          <ListRow
            key={item.id}
            title={t(`orcam.projectSettings.${item.id}.title`, item.titleZh)}
            subtitle={t(`orcam.projectSettings.${item.id}.desc`, item.descriptionZh)}
            subtitleLines={2}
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
          title={t('orcam.projectSettings.openProjects', '打开项目与工作区')}
          subtitle={t('orcam.projectSettings.openProjectsHint', '新建、克隆或打开本机 PRoot 项目')}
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
        title={t('orcam.projectSettings.general.displayName', '显示名称')}
        subtitle={t('orcam.projectSettings.general.displayNameHint', '保存后用于项目标识')}
      />
      <PreferenceTextRow
        prefKey="projectIconColor"
        title={t('orcam.projectSettings.general.iconColor', '项目图标颜色')}
        placeholder="#225be3"
      />
      <PreferenceTextRow
        prefKey="projectDefaultJiraProject"
        title={t('orcam.projectSettings.general.jiraProject', '默认 Jira 项目')}
        placeholder={t('orcam.projectSettings.general.jiraProjectPlaceholder', '例如 PROJ')}
      />
      <PreferenceSwitchRow
        prefKey="projectHideFromSidebar"
        title={t('orcam.projectSettings.general.hideSidebar', '在侧栏隐藏此项目')}
      />
    </SettingsSection>
  )
}

function RepositoriesPage() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <SettingsSection
      first
      footer={t(
        'orcam.projectSettings.repositories.footer',
        '桌面端多主机与远程仓库成员在本机模式收口为仅本机 PRoot 项目目录；添加与移除项目请在项目页完成。'
      )}
    >
      <ListRow
        title={t('orcam.projectSettings.repositories.open', '管理本机项目与仓库')}
        subtitle={t('orcam.projectSettings.repositories.openHint', '打开、新建、克隆或移除项目')}
        navigates
        onPress={() => router.push('/orcam-projects')}
      />
      <ListRow
        title={t('orcam.projectSettings.repositories.location', '项目默认落盘目录')}
        subtitle={t(
          'orcam.projectSettings.repositories.locationHint',
          '默认 /sdcard/Download；可在新建 / 克隆表单中切换父目录'
        )}
      />
    </SettingsSection>
  )
}

function SecretsPage() {
  const t = useMobileTranslation()
  return (
    <SettingsSection
      first
      footer={t(
        'orcam.projectSettings.secrets.footer',
        '环境变量与 Secret 按 KEY=VALUE 校验后保存在本机偏好 / Android 安全存储；AWS Secrets Manager 与 1Password 通过 PRoot CLI 可用性检查。'
      )}
    >
      <PreferenceTextRow
        prefKey="projectEnvVars"
        title={t('orcam.projectSettings.secrets.envVars', '环境变量')}
        subtitle={t('orcam.projectSettings.secrets.envVarsHint', '每行一条 KEY=VALUE')}
        placeholder="API_BASE=https://example.com"
      />
      <ListRow
        title={t('orcam.projectSettings.secrets.valueStorage', 'Secret 值存储')}
        value={t('orcam.projectSettings.secrets.localSecure', '本机安全存储')}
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
          title={t('orcam.projectSettings.hooks.setup', 'Setup 脚本')}
          placeholder="npm install"
        />
        <PreferenceTextRow
          prefKey="projectHooksArchiveScript"
          title={t('orcam.projectSettings.hooks.archive', 'Archive 脚本')}
          placeholder="清理临时代理文件"
        />
        <PreferenceChoiceRow
          prefKey="projectHooksRunPolicy"
          title={t('orcam.projectSettings.hooks.runPolicy', '运行时机')}
          options={[
            { value: 'ask', label: t('orcam.projectSettings.hooks.ask', '每次询问') },
            { value: 'run', label: t('orcam.projectSettings.hooks.run', '默认运行') },
            { value: 'skip', label: t('orcam.projectSettings.hooks.skip', '默认跳过') }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="projectHooksWait"
          title={t('orcam.projectSettings.hooks.wait', '等待 Setup 完成后再启动智能体')}
        />
        <PreferenceChoiceRow
          prefKey="projectHooksSource"
          title={t('orcam.projectSettings.hooks.source', '命令来源')}
          options={[
            {
              value: 'orca-yaml',
              label: t('orcam.projectSettings.hooks.sourceYaml', '仅 orca.yaml')
            },
            { value: 'local', label: t('orcam.projectSettings.hooks.sourceLocal', '仅本地') },
            { value: 'both', label: t('orcam.projectSettings.hooks.sourceBoth', '两者都用') }
          ]}
        />
      </SettingsSection>
      <SettingsSection title={t('orcam.projectSettings.hooks.cleanup', '项目清理规则')}>
        <PreferenceChoiceRow
          prefKey="projectCleanupMode"
          title={t('orcam.projectSettings.hooks.cleanupMode', '工作区清理')}
          options={[
            { value: 'off', label: t('orcam.projectSettings.hooks.cleanupOff', '关闭') },
            { value: 'global', label: t('orcam.projectSettings.hooks.cleanupGlobal', '跟随全局') },
            { value: 'custom', label: t('orcam.projectSettings.hooks.cleanupCustom', '自定义') }
          ]}
        />
      </SettingsSection>
    </>
  )
}

function WorktreesPage() {
  const t = useMobileTranslation()
  return (
    <SettingsSection
      first
      footer={t(
        'orcam.projectSettings.worktrees.footer',
        '工作树位置留空时沿用 PRoot 默认目录；Formatter 命令在 PRoot 内执行（stdin → stdout）。'
      )}
    >
      <PreferenceTextRow
        prefKey="projectWorktreeLocation"
        title={t('orcam.projectSettings.worktrees.location', '工作树位置')}
        placeholder={t('orcam.projectSettings.worktrees.locationPlaceholder', '相对项目根目录')}
      />
      <PreferenceTextRow
        prefKey="projectFormatterCommand"
        title={t('orcam.projectSettings.worktrees.formatter', 'Formatter 命令')}
        placeholder="prettier --stdin-filepath ${relativeFile}"
      />
    </SettingsSection>
  )
}

function TrustPage() {
  const t = useMobileTranslation()
  return (
    <SettingsSection
      first
      footer={t(
        'orcam.projectSettings.trust.footer',
        '信任仓库后跳过智能体信任提示并加载 hooks；桌面浏览器配置文件 / Cookie / 扩展在本机模式裁剪，改用手机 WebView。'
      )}
    >
      <PreferenceChoiceRow
        prefKey="projectTrustMode"
        title={t('orcam.projectSettings.trust.mode', '智能体信任')}
        options={[
          { value: 'trust', label: t('orcam.projectSettings.trust.trust', '预先信任仓库') },
          { value: 'ask', label: t('orcam.projectSettings.trust.ask', '让智能体询问') }
        ]}
      />
    </SettingsSection>
  )
}

function McpPage() {
  const t = useMobileTranslation()
  const router = useRouter()
  return (
    <SettingsSection
      first
      footer={t(
        'orcam.projectSettings.mcp.footer',
        '项目级 .mcp.json 由 orcad 扫描；服务器登录、添加、启用与工作区范围在 MCP 页面管理。'
      )}
    >
      <PreferenceChoiceRow
        prefKey="projectMcpMode"
        title={t('orcam.projectSettings.mcp.mode', '项目 MCP 策略')}
        options={[
          { value: 'inherit', label: t('orcam.projectSettings.mcp.inherit', '继承全局') },
          { value: 'override', label: t('orcam.projectSettings.mcp.override', '项目覆盖') },
          { value: 'off', label: t('orcam.projectSettings.mcp.off', '在此项目关闭') }
        ]}
      />
      <ListRow
        title={t('orcam.projectSettings.mcp.open', '打开 MCP 服务器')}
        subtitle={t(
          'orcam.projectSettings.mcp.openHint',
          '管理本机 orcad MCP 目录、自定义服务器与 OAuth'
        )}
        navigates
        onPress={() => router.push('/orcam-skills')}
      />
      <ListRow
        title={t('orcam.projectSettings.mcp.hostPage', '打开宿主 MCP 设置页')}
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
          title={t('orcam.projectSettings.sourceControl.ai', '显示源代码管理 AI 操作')}
          subtitle={t(
            'orcam.projectSettings.sourceControl.aiHint',
            '生成提交信息、PR 详情、分支名、冲突解决与审阅回复'
          )}
        />
        <PreferenceSwitchRow
          prefKey="projectForkSync"
          title={t('orcam.projectSettings.sourceControl.forkSync', '保持 Fork 同步')}
          subtitle={t(
            'orcam.projectSettings.sourceControl.forkSyncHint',
            'fast-forward 同步上游 fork'
          )}
        />
        <PreferenceSwitchRow
          prefKey="projectPrDraftByDefault"
          title={t('orcam.projectSettings.sourceControl.draftPr', '默认创建草稿 PR')}
        />
      </SettingsSection>
      <SettingsSection>
        <ListRow
          title={t('orcam.projectSettings.sourceControl.githubAccount', 'GitHub 账号')}
          subtitle={t(
            'orcam.projectSettings.sourceControl.githubAccountHint',
            '使用 PRoot 内 gh CLI 登录态；支持刷新账号'
          )}
        />
        <ListRow
          title={t('orcam.projectSettings.sourceControl.openGit', '打开 Git 与审查设置')}
          navigates
          onPress={() => router.push('/orcam-settings/git')}
        />
      </SettingsSection>
    </>
  )
}
