import type { OrcamSettingsItem } from './settings-tree-types'

export const ORCAM_SETTINGS_ITEMS_B: readonly OrcamSettingsItem[] = [
  {
    id: 'workspace',
    group: 'workspace',
    icon: 'cleanup',
    titleZh: '工作区与清理',
    titleEn: 'Workspaces & Cleanup',
    descriptionZh: '工作区目录、按项目分文件夹、手动/自动清理、归档与保护规则',
    descriptionEn: 'Workspace directory, folder per project, cleanup rules, archive and protection',
    keywords: [
      'workspace',
      '工作区',
      'cleanup',
      '清理',
      'archive',
      '归档',
      'download',
      '/sdcard/download',
      'merged',
      'inactive',
      'worktree',
      '目录'
    ],
    route: '/orcam-settings/workspace'
  },
  {
    id: 'terminal',
    group: 'workspace',
    icon: 'terminal',
    titleZh: '终端',
    titleEn: 'Terminal',
    descriptionZh: '预测回显、手机按键行、字体字号、快捷命令、回滚与 PRoot Shell / 会话管理',
    descriptionEn:
      'Predictive echo, mobile keys, font, quick commands, scrollback and PRoot shell/sessions',
    keywords: [
      'terminal',
      '终端',
      'shell',
      'pty',
      'font',
      '字体',
      'keys',
      '按键',
      'keyboard',
      'quick commands',
      '快捷命令',
      'scrollback',
      '回滚',
      'echo'
    ],
    route: '/terminal-settings'
  },
  {
    id: 'git',
    group: 'workspace',
    icon: 'git-review',
    titleZh: 'Git 与审查',
    titleEn: 'Git & Review',
    descriptionZh: '分支前缀、自动重命名、AI Commit/PR 食谱、API 额度、Diff / PR / 代码审查',
    descriptionEn:
      'Branch prefix, auto-rename, AI commit/PR recipes, API budgets, diff, PR and review',
    keywords: [
      'git',
      'review',
      '审查',
      'branch',
      '分支',
      'commit',
      '提交',
      'pr',
      'pull request',
      'diff',
      'api',
      'budget',
      '额度',
      'recipe',
      '食谱',
      'source control',
      '源码管理'
    ],
    route: '/orcam-settings/git'
  },
  {
    id: 'projects',
    group: 'workspace',
    icon: 'project-settings',
    titleZh: '项目设置 Hub（8 子页）',
    titleEn: 'Project Settings (8 pages)',
    descriptionZh:
      '通用、成员与仓库、密钥与环境、Hooks、工作树与格式化、信任、项目 MCP、GitHub 与 AI 食谱',
    descriptionEn:
      'General, repositories, secrets and env, hooks, worktrees and formatter, trust, project MCP, GitHub and AI recipes',
    keywords: [
      'project',
      '项目',
      '项目设置',
      'hub',
      'hooks',
      'orca.yaml',
      'env',
      'secrets',
      '密钥',
      'formatter',
      'sparse',
      'trust',
      '信任',
      'mcp',
      'github',
      'fork',
      'ai recipes'
    ],
    route: '/orcam-settings/projects'
  },
  {
    id: 'integrations',
    group: 'apps',
    icon: 'integrations',
    titleZh: '集成与连接器',
    titleEn: 'Integrations & Connectors',
    descriptionZh: 'GitHub / GitLab / Bitbucket / Azure DevOps / Gitea、Linear、Jira 与任务提供商',
    descriptionEn:
      'GitHub, GitLab, Bitbucket, Azure DevOps, Gitea, Linear, Jira and task providers',
    keywords: [
      'integrations',
      '集成',
      '连接器',
      'connectors',
      'github',
      'gitlab',
      'bitbucket',
      'azure devops',
      'gitea',
      'linear',
      'jira',
      'tasks',
      '任务',
      'review providers'
    ],
    route: '/orcam-settings/integrations'
  },
  {
    id: 'browser',
    group: 'apps',
    icon: 'browser',
    titleZh: '内置浏览器',
    titleEn: 'Browser',
    descriptionZh: '链接打开方式、默认主页 / 搜索引擎、站点权限与 Browser Use',
    descriptionEn: 'Link opening, home page and search engine, site permissions and browser use',
    keywords: [
      'browser',
      '浏览器',
      'webview',
      'links',
      '链接',
      'homepage',
      '主页',
      'search engine',
      'permissions',
      '站点权限'
    ],
    route: '/browser-settings'
  },
  {
    id: 'notifications',
    group: 'apps',
    icon: 'notifications',
    titleZh: '通知',
    titleEn: 'Notifications',
    descriptionZh: '启用通知、离开时 / 仅需要我时、声音、震动、聚焦静音与测试通知',
    descriptionEn:
      'Enable notifications, away/needs-me policies, sound, vibration, focus mute and test',
    keywords: [
      'notifications',
      '通知',
      '提醒',
      'alert',
      'sound',
      '声音',
      '震动',
      'vibrate',
      'focus',
      '静音',
      'push',
      '测试通知'
    ],
    route: '/notifications'
  },
  {
    id: 'privacy',
    group: 'workflow',
    icon: 'privacy',
    titleZh: '隐私 / 搜索 / 诊断',
    titleEn: 'Privacy, Search & Diagnostics',
    descriptionZh: '匿名遥测、会话全文搜索、脱敏诊断导出、连接日志与常见问题',
    descriptionEn:
      'Telemetry, session full-text search, redacted diagnostics, connection logs and troubleshooting',
    keywords: [
      'privacy',
      '隐私',
      'telemetry',
      '遥测',
      'search',
      '搜索',
      'session search',
      '会话',
      'diagnostics',
      '诊断',
      '日志',
      'log',
      'connection log',
      'troubleshoot',
      '故障排查',
      '安全',
      'security'
    ],
    route: '/orcam-settings/privacy'
  },
  {
    id: 'experimental',
    group: 'local',
    icon: 'experimental',
    titleZh: '实验功能',
    titleEn: 'Experimental',
    descriptionZh: '空闲智能体休眠与分钟数、浅克隆 Git 存储整理等本机实验开关',
    descriptionEn: 'Idle agent sleep, shallow clone Git repack and local experimental switches',
    keywords: [
      'experimental',
      '实验',
      '实验功能',
      'idle',
      'sleep',
      '休眠',
      'shallow',
      'repack',
      'git',
      'beta'
    ],
    route: '/orcam-settings/experimental'
  },
  {
    id: 'engine',
    group: 'local',
    icon: 'engine',
    titleZh: '本机引擎与更新',
    titleEn: 'Local Engine & Updates',
    descriptionZh:
      '本机 PRoot 运行时、orcad 状态 / 重启 / 日志、GitHub Release 更新策略（按天 / 每次启动）',
    descriptionEn:
      'PRoot runtime, orcad status/restart/logs, GitHub Release update policy (daily / every launch)',
    keywords: [
      'engine',
      'runtime',
      '本机',
      '引擎',
      'orcad',
      'proot',
      'updates',
      '更新',
      'release',
      'github release',
      '检查更新',
      '每天',
      '每次启动',
      'daily',
      'launch'
    ],
    route: '/orcam-settings/engine'
  }
]
