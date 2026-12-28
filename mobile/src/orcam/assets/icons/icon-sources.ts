import { ORCAM_ASSET_SPEC } from '../spec'
import type { OrcaMCustomIconName } from './custom-icons'

export type OrcaMLucideIconName =
  | 'Bell'
  | 'Zap'
  | 'ListTodo'
  | 'Files'
  | 'Settings'
  | 'SunMoon'
  | 'Cpu'
  | 'SlidersHorizontal'
  | 'GitPullRequest'
  | 'MonitorSmartphone'
  | 'User'
  | 'Users'
  | 'Search'
  | 'Plus'
  | 'X'
  | 'Check'
  | 'Minus'
  | 'ChevronRight'
  | 'ChevronDown'
  | 'ChevronLeft'
  | 'ChevronUp'
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowUpRight'
  | 'RotateCcw'
  | 'RefreshCw'
  | 'Lock'
  | 'Info'
  | 'TriangleAlert'
  | 'Copy'
  | 'Pencil'
  | 'Trash2'
  | 'Share2'
  | 'Download'
  | 'Upload'
  | 'Filter'
  | 'ArrowUpDown'
  | 'Calendar'
  | 'Clock'
  | 'Play'
  | 'Pause'
  | 'Square'
  | 'Mic'
  | 'Paperclip'
  | 'Send'
  | 'Forward'
  | 'Folder'
  | 'Link'
  | 'Pin'
  | 'Star'
  | 'Eye'
  | 'EyeOff'
  | 'Wifi'
  | 'WifiOff'
  | 'Sun'
  | 'Moon'
  | 'Monitor'
  | 'Globe'
  | 'Wrench'
  | 'Shield'
  | 'LifeBuoy'
  | 'BellOff'
  | 'GitFork'
  | 'FolderInput'
  | 'History'
  | 'PanelRight'

export type OrcaMIconSource =
  | {
      readonly kind: 'custom'
      readonly glyph: OrcaMCustomIconName
      readonly defaultColor?: string
    }
  | {
      readonly kind: 'lucide'
      readonly icon: OrcaMLucideIconName
    }

const custom = (glyph: OrcaMCustomIconName, defaultColor?: string): OrcaMIconSource =>
  defaultColor ? { kind: 'custom', glyph, defaultColor } : { kind: 'custom', glyph }

const lucide = (icon: OrcaMLucideIconName): OrcaMIconSource => ({ kind: 'lucide', icon })

// Insertion order is the catalogue order shown in docs and the contact sheet.
export const ORCAM_ICON_SOURCES = {
  // Bottom bar & Home destinations
  feed: custom('feed'),
  bots: custom('bots'),
  bot: custom('bots'),
  projects: custom('projects'),
  more: custom('more'),
  sessions: custom('sessions'),
  activity: lucide('Bell'),
  usage: custom('usage'),
  automations: lucide('Zap'),
  tasks: lucide('ListTodo'),
  artifacts: lucide('Files'),
  skills: custom('skills'),

  // Settings tree (20 entries share these semantic glyphs)
  general: lucide('SlidersHorizontal'),
  appearance: lucide('SunMoon'),
  agents: lucide('Cpu'),
  accounts: custom('accounts'),
  'chat-voice': custom('chat-voice'),
  orchestration: custom('orchestration'),
  cleanup: custom('cleanup'),
  terminal: custom('terminal'),
  'git-review': lucide('GitPullRequest'),
  'project-settings': custom('project-settings'),
  integrations: custom('integrations'),
  browser: custom('browser'),
  notifications: lucide('Bell'),
  privacy: custom('privacy'),
  experimental: custom('experimental'),
  about: custom('about'),
  engine: custom('engine'),
  proot: custom('engine'),
  orcad: custom('engine'),
  hosts: lucide('MonitorSmartphone'),
  account: lucide('User'),

  // Workspace & four-view workbench
  worktree: custom('worktree'),
  branch: custom('worktree'),
  'bot-group': custom('bot-group'),
  'view-chat': custom('view-chat'),
  chat: custom('view-chat'),
  'view-diff': custom('view-diff'),
  diff: custom('view-diff'),
  'view-terminal': custom('terminal'),
  'view-files': custom('view-files'),
  files: custom('view-files'),
  file: custom('view-files'),
  panel: lucide('PanelRight'),

  // Four-state signals
  'status-error': custom('status-error', ORCAM_ASSET_SPEC.signals.error),
  'status-needs-you': custom('status-needs-you', ORCAM_ASSET_SPEC.signals.needsYou),
  'status-delivered': custom('status-delivered', ORCAM_ASSET_SPEC.signals.delivered),
  'status-running': custom('status-running', ORCAM_ASSET_SPEC.signals.running),
  'status-idle': custom('status-idle', ORCAM_ASSET_SPEC.signals.idle),

  // Common actions
  search: lucide('Search'),
  plus: lucide('Plus'),
  close: lucide('X'),
  check: lucide('Check'),
  minus: lucide('Minus'),
  'chevron-right': lucide('ChevronRight'),
  'chevron-down': lucide('ChevronDown'),
  'chevron-left': lucide('ChevronLeft'),
  'chevron-up': lucide('ChevronUp'),
  'arrow-left': lucide('ArrowLeft'),
  'arrow-right': lucide('ArrowRight'),
  'arrow-up': lucide('ArrowUp'),
  'arrow-down': lucide('ArrowDown'),
  'external-link': lucide('ArrowUpRight'),
  reset: lucide('RotateCcw'),
  refresh: lucide('RefreshCw'),
  lock: lucide('Lock'),
  grip: custom('grip'),
  info: lucide('Info'),
  alert: lucide('TriangleAlert'),
  copy: lucide('Copy'),
  edit: lucide('Pencil'),
  delete: lucide('Trash2'),
  share: lucide('Share2'),
  download: lucide('Download'),
  upload: lucide('Upload'),
  filter: lucide('Filter'),
  sort: lucide('ArrowUpDown'),
  calendar: lucide('Calendar'),
  clock: lucide('Clock'),
  play: lucide('Play'),
  pause: lucide('Pause'),
  stop: lucide('Square'),
  mic: lucide('Mic'),
  paperclip: lucide('Paperclip'),
  send: lucide('Send'),
  handoff: lucide('Forward'),
  user: lucide('User'),
  users: lucide('Users'),
  folder: lucide('Folder'),
  sliders: lucide('SlidersHorizontal'),
  link: lucide('Link'),
  pin: lucide('Pin'),
  star: lucide('Star'),
  eye: lucide('Eye'),
  'eye-off': lucide('EyeOff'),
  wifi: lucide('Wifi'),
  'wifi-off': lucide('WifiOff'),
  sun: lucide('Sun'),
  moon: lucide('Moon'),
  monitor: lucide('Monitor'),
  globe: lucide('Globe'),
  wrench: lucide('Wrench'),
  shield: lucide('Shield'),
  'life-buoy': lucide('LifeBuoy'),
  mute: lucide('BellOff'),
  clone: lucide('GitFork'),
  import: lucide('FolderInput'),
  history: lucide('History')
} as const satisfies Record<string, OrcaMIconSource>

export type OrcaMIconName = keyof typeof ORCAM_ICON_SOURCES

export const ORCAM_ICON_NAMES: readonly OrcaMIconName[] = Object.freeze(
  Object.keys(ORCAM_ICON_SOURCES) as OrcaMIconName[]
)

export const ORCAM_SETTINGS_ENTRIES = [
  { key: 'general', icon: 'general', labelZh: '通用' },
  { key: 'appearance', icon: 'appearance', labelZh: '外观' },
  { key: 'agents', icon: 'agents', labelZh: '智能体' },
  { key: 'accounts', icon: 'accounts', labelZh: 'AI 提供商账户' },
  { key: 'bots', icon: 'bots', labelZh: 'Bots' },
  { key: 'chat-voice', icon: 'chat-voice', labelZh: '聊天与语音' },
  { key: 'orchestration', icon: 'orchestration', labelZh: '编排' },
  { key: 'automations', icon: 'automations', labelZh: '自动化' },
  { key: 'skills-mcp', icon: 'skills', labelZh: '技能与 MCP' },
  { key: 'usage-stats', icon: 'usage', labelZh: '统计与用量' },
  { key: 'workspace-cleanup', icon: 'cleanup', labelZh: '工作区与清理' },
  { key: 'terminal', icon: 'terminal', labelZh: '终端' },
  { key: 'git-review', icon: 'git-review', labelZh: 'Git 与代码审查' },
  { key: 'project-settings', icon: 'project-settings', labelZh: '项目设置' },
  { key: 'integrations', icon: 'integrations', labelZh: '集成（代码与任务）' },
  { key: 'browser', icon: 'browser', labelZh: '浏览器' },
  { key: 'notifications', icon: 'notifications', labelZh: '通知' },
  { key: 'privacy-diagnostics', icon: 'privacy', labelZh: '隐私、搜索与诊断' },
  { key: 'experimental', icon: 'experimental', labelZh: '实验性' },
  { key: 'about-updates', icon: 'about', labelZh: '关于与更新' }
] as const satisfies readonly { key: string; icon: OrcaMIconName; labelZh: string }[]

export const ORCAM_ICON_GROUPS = {
  navigation: [
    'feed',
    'bots',
    'bot',
    'projects',
    'more',
    'sessions',
    'activity',
    'usage',
    'automations',
    'tasks',
    'artifacts',
    'skills'
  ],
  settings: [
    'general',
    'appearance',
    'agents',
    'accounts',
    'bots',
    'chat-voice',
    'orchestration',
    'automations',
    'skills',
    'usage',
    'cleanup',
    'terminal',
    'git-review',
    'project-settings',
    'integrations',
    'browser',
    'notifications',
    'privacy',
    'experimental',
    'about',
    'engine',
    'hosts',
    'account'
  ],
  workspace: [
    'worktree',
    'branch',
    'bot-group',
    'view-chat',
    'chat',
    'view-diff',
    'diff',
    'view-terminal',
    'view-files',
    'files',
    'file',
    'panel'
  ],
  status: ['status-error', 'status-needs-you', 'status-delivered', 'status-running', 'status-idle'],
  actions: [
    'search',
    'plus',
    'close',
    'check',
    'minus',
    'chevron-right',
    'chevron-down',
    'chevron-left',
    'chevron-up',
    'arrow-left',
    'arrow-right',
    'arrow-up',
    'arrow-down',
    'external-link',
    'reset',
    'refresh',
    'lock',
    'grip',
    'info',
    'alert',
    'copy',
    'edit',
    'delete',
    'share',
    'download',
    'upload',
    'filter',
    'sort',
    'calendar',
    'clock',
    'play',
    'pause',
    'stop',
    'mic',
    'paperclip',
    'send',
    'handoff',
    'user',
    'users',
    'folder',
    'sliders',
    'link',
    'pin',
    'star',
    'eye',
    'eye-off',
    'wifi',
    'wifi-off',
    'sun',
    'moon',
    'monitor',
    'globe',
    'wrench',
    'shield',
    'life-buoy',
    'mute',
    'clone',
    'import',
    'history',
    'engine',
    'proot',
    'orcad'
  ]
} as const satisfies Record<string, readonly OrcaMIconName[]>
