import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import type { OrcamSettingsItem } from './settings-tree-types'

export const ORCAM_SETTINGS_ITEMS_A: readonly OrcamSettingsItem[] = [
  {
    id: 'general',
    group: 'basics',
    icon: 'general',
    titleZh: '基础',
    titleEn: 'General',
    descriptionZh: '工作区目录与分组',
    descriptionEn: 'Workspace folders and grouping',
    keywords: ['directory', '目录', '文件夹'],
    route: '/orcam-settings/general'
  },
  {
    id: 'appearance',
    group: 'basics',
    icon: 'appearance',
    titleZh: '外观',
    titleEn: 'Appearance',
    descriptionZh: '主题、语言与文件树',
    descriptionEn: 'Theme, language and files',
    keywords: ['appearance', '外观', '主题', '语言', 'language'],
    route: '/appearance-settings'
  },
  {
    id: 'agents',
    group: 'agents',
    icon: 'agents',
    titleZh: '智能体',
    titleEn: 'Agents',
    descriptionZh: '账户管理、已安装检测、CLI 更新、权限、保活',
    descriptionEn: 'Accounts, installed detection, CLI updates, permissions, keep-awake',
    keywords: [
      'agents',
      '智能体',
      '代理',
      'accounts',
      '账户',
      'opencode',
      'codex',
      'antigravity',
      '权限',
      'permissions',
      '安装',
      'update',
      'cli'
    ],
    route: '/orcam-agents'
  },

  {
    id: 'bots',
    group: 'agents',
    icon: 'bots',
    titleZh: 'Bots',
    titleEn: 'Bots',
    descriptionZh: '启用 Bot 与跟进消息队列',
    descriptionEn: 'Enable bots and queue follow-ups',
    keywords: ['bots', '机器人', 'follow-up', '队列'],
    route: '/orcam-settings/bots'
  },
  {
    id: 'chat-voice',
    group: 'agents',
    icon: 'chat-voice',
    titleZh: '对话与语音',
    titleEn: 'Chat & Voice',
    descriptionZh: '字号 / 代码字号 / 行高、回显摘要、续跑与压缩、朗读与听写',
    descriptionEn: 'Text size, line height, idle stop and compaction, dictation and voice',
    keywords: [
      'chat',
      'voice',
      '对话',
      '聊天',
      '语音',
      '听写',
      'dictation',
      'speech',
      '朗读',
      '字号',
      'font',
      'idle',
      'compaction',
      '压缩',
      'native chat'
    ],
    route: '/orcam-settings/chat-voice'
  },
  {
    id: 'orchestration',
    group: 'workflow',
    icon: 'orchestration',
    titleZh: '编排',
    titleEn: 'Orchestration',
    descriptionZh: '查看 Worker 嵌套深度、自动释放与协调者审批',
    descriptionEn: 'View worker nesting, automatic release and coordinator approvals',
    keywords: [
      'orchestration',
      '编排',
      'worker',
      'worker-start',
      '嵌套',
      'nested',
      'worker 深度',
      'coordinator',
      'autorelease',
      '审批'
    ],
    route: '/orcam-settings/orchestration'
  },
  {
    id: 'automations',
    group: 'workflow',
    icon: 'automations',
    titleZh: '自动化',
    titleEn: 'Automations',
    descriptionZh: '定时任务、Cron 调度、后台运行与运行历史',
    descriptionEn: 'Scheduled tasks, cron schedules, background runs and history',
    keywords: ['automations', '自动化', 'cron', '定时', 'schedule', '任务', 'workflow'],
    route: `/h/${ORCAM_LOCAL_HOST_ID}/automations`
  },
  {
    id: 'skills-mcp',
    group: 'workflow',
    icon: 'skills',
    titleZh: '技能与 MCP',
    titleEn: 'Skills & MCP',
    descriptionZh: '本机技能目录、扫描与刷新、MCP 服务器',
    descriptionEn: 'Local skills catalog and MCP servers',
    keywords: [
      'skills',
      '技能',
      'mcp',
      'mcp servers',
      'server',
      'oauth',
      'tool',
      '.mcp.json',
      'skill'
    ],
    route: '/orcam-skills'
  },
  {
    id: 'stats',
    group: 'workflow',
    icon: 'usage',
    titleZh: '用量统计',
    titleEn: 'Stats & Usage',
    descriptionZh: '智能体统计、用量分析、提供商额度与用量显示方式',
    descriptionEn: 'Agent stats, usage analytics, provider quota and usage display',
    keywords: [
      'stats',
      'usage',
      '用量',
      '统计',
      'quota',
      '额度',
      '账单',
      'billing',
      'analytics',
      'worker',
      'pr'
    ],
    route: '/orcam-settings/stats'
  }
]
