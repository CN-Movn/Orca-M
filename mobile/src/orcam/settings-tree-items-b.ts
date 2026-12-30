import type { OrcamSettingsItem } from './settings-tree-types'

export const ORCAM_SETTINGS_ITEMS_B: readonly OrcamSettingsItem[] = [
  {
    id: 'workspace',
    group: 'workspace',
    icon: 'cleanup',
    titleZh: '工作区',
    titleEn: 'Workspaces',
    descriptionZh: '工作区目录与项目分组',
    descriptionEn: 'Workspace directory and grouping by project',
    keywords: ['workspace', 'project', '目录', '工作区'],
    route: '/orcam-settings/workspace'
  },
  {
    id: 'git',
    group: 'workspace',
    icon: 'git-review',
    titleZh: 'Git 与审查',
    titleEn: 'Git & Review',
    descriptionZh: '分支前缀、工作区创建与删除',
    descriptionEn: 'Branch prefixes and workspace creation and deletion',
    keywords: ['git', 'branch', '分支', 'review'],
    route: '/orcam-settings/git'
  },
  {
    id: 'projects',
    group: 'workspace',
    icon: 'project-settings',
    titleZh: '项目设置',
    titleEn: 'Project Settings',
    descriptionZh: '项目目录、Git 仓库与 MCP 服务器',
    descriptionEn: 'Project folders, Git repositories and MCP servers',
    keywords: ['project', '项目', '仓库', 'git', 'mcp'],
    route: '/orcam-settings/projects'
  },
  {
    id: 'account',
    group: 'apps',
    icon: 'accounts',
    titleZh: 'Orca Cloud 账户',
    titleEn: 'Orca Cloud Account',
    descriptionZh: '登录 Orca Cloud，连接 GitHub / Linear / Slack 与 Webhooks',
    descriptionEn: 'Sign in to Orca Cloud to connect GitHub, Linear, Slack and Webhooks',
    keywords: ['account', 'orca cloud', 'login', '账户', '登录', '云', 'connectors'],
    route: '/orcam-account'
  },
  {
    id: 'integrations',
    group: 'apps',
    icon: 'integrations',
    titleZh: '集成与连接器',
    titleEn: 'Integrations & Connectors',
    descriptionZh: '任务来源与 Git 设置',
    descriptionEn: 'Task sources and Git settings',
    keywords: ['tasks', 'git', '任务', '集成'],
    route: '/orcam-settings/integrations'
  },
  {
    id: 'browser',
    group: 'apps',
    icon: 'browser',
    titleZh: '内置浏览器',
    titleEn: 'Browser',
    descriptionZh: '链接打开方式',
    descriptionEn: 'Choose how links open',
    keywords: ['browser', '浏览器'],
    route: '/browser-settings'
  },
  {
    id: 'notifications',
    group: 'apps',
    icon: 'notifications',
    titleZh: '通知',
    titleEn: 'Notifications',
    descriptionZh: '通知权限和后台运行排查',
    descriptionEn: 'Notification permissions and background activity',
    keywords: ['notifications', '通知'],
    route: '/notifications'
  },
  {
    id: 'privacy',
    group: 'workflow',
    icon: 'privacy',
    titleZh: '隐私与诊断',
    titleEn: 'Privacy & Diagnostics',
    descriptionZh: '故障排查、连接日志和项目主页',
    descriptionEn: 'Troubleshooting, connection logs and project homepage',
    keywords: ['privacy', '隐私', '诊断', 'logs'],
    route: '/orcam-settings/privacy'
  },
  {
    id: 'experimental',
    group: 'local',
    icon: 'experimental',
    titleZh: '实验功能',
    titleEn: 'Experimental',
    descriptionZh: '浅克隆 Git 存储整理',
    descriptionEn: 'Repack shallow Git clones',
    keywords: ['experimental', 'git', '实验'],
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
  },
  {
    id: 'about',
    group: 'local',
    icon: 'info',
    titleZh: '关于与更新',
    titleEn: 'About and updates',
    descriptionZh: '版本、更新与项目主页',
    descriptionEn: 'Version, updates and project homepage',
    keywords: ['about', 'version', '关于', '版本'],
    route: '/about'
  }
]
