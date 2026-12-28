import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bell,
  Bot,
  Box,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Clock,
  Code2,
  Cpu,
  Download,
  FileText,
  Files,
  FlaskConical,
  Folder,
  FolderKanban,
  FolderOpen,
  Gauge,
  GitBranch,
  Globe,
  Info,
  KeyRound,
  Layers,
  LayoutGrid,
  ListTodo,
  Lock,
  MessageSquare,
  Mic,
  Palette,
  Pencil,
  Play,
  Plug,
  Plus,
  Power,
  RefreshCw,
  Rocket,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SquareTerminal,
  SunMoon,
  Trash2,
  Upload,
  UserRound,
  Users,
  Wand2,
  Workflow,
  X,
  Zap,
  type LucideIcon
} from 'lucide-react-native'

export type OrcaMIconName =
  | 'feed'
  | 'bots'
  | 'projects'
  | 'sessions'
  | 'activity'
  | 'usage'
  | 'automations'
  | 'tasks'
  | 'artifacts'
  | 'skills'
  | 'settings'
  | 'search'
  | 'back'
  | 'close'
  | 'plus'
  | 'refresh'
  | 'lock'
  | 'drag'
  | 'sliders'
  | 'appearance'
  | 'agents'
  | 'accounts'
  | 'chat'
  | 'voice'
  | 'orchestration'
  | 'stats'
  | 'workspace'
  | 'terminal'
  | 'git'
  | 'integrations'
  | 'browser'
  | 'notifications'
  | 'privacy'
  | 'experimental'
  | 'engine'
  | 'folder'
  | 'folderOpen'
  | 'edit'
  | 'delete'
  | 'check'
  | 'checkAll'
  | 'alert'
  | 'info'
  | 'external'
  | 'chevronRight'
  | 'chevronDown'
  | 'chevronUp'
  | 'chevronLeft'
  | 'power'
  | 'play'
  | 'upload'
  | 'download'
  | 'file'
  | 'code'
  | 'mcp'
  | 'key'
  | 'shield'
  | 'shieldCheck'
  | 'user'
  | 'users'
  | 'clock'
  | 'box'
  | 'layers'
  | 'plug'
  | 'server'
  | 'wand'
  | 'rocket'
  | 'palette'
  | 'cpu'
  | 'bot'
  | 'sparkles'
  | 'globe'
  | 'workflow'

export type OrcaMBrandId =
  | 'orca'
  | 'opencode'
  | 'codex'
  | 'antigravity'
  | 'claude'
  | 'gemini'
  | 'github'
  | 'gitlab'
  | 'linear'
  | 'google'
  | 'mcp'

export type OrcaMAvatarPreset =
  | 'orca'
  | 'builder'
  | 'reviewer'
  | 'docs'
  | 'group'
  | 'scout'
  | 'designer'
  | 'tester'

export type OrcaMEmptyKind =
  | 'feed'
  | 'bots'
  | 'projects'
  | 'diff'
  | 'tasks'
  | 'artifacts'
  | 'search'

export const ORCAM_ICON_NAMES: readonly OrcaMIconName[] = [
  'feed',
  'bots',
  'projects',
  'sessions',
  'activity',
  'usage',
  'automations',
  'tasks',
  'artifacts',
  'skills',
  'settings',
  'search',
  'back',
  'close',
  'plus',
  'refresh',
  'lock',
  'drag',
  'sliders',
  'appearance',
  'agents',
  'accounts',
  'chat',
  'voice',
  'orchestration',
  'stats',
  'workspace',
  'terminal',
  'git',
  'integrations',
  'browser',
  'notifications',
  'privacy',
  'experimental',
  'engine',
  'folder',
  'folderOpen',
  'edit',
  'delete',
  'check',
  'checkAll',
  'alert',
  'info',
  'external',
  'chevronRight',
  'chevronDown',
  'chevronUp',
  'chevronLeft',
  'power',
  'play',
  'upload',
  'download',
  'file',
  'code',
  'mcp',
  'key',
  'shield',
  'shieldCheck',
  'user',
  'users',
  'clock',
  'box',
  'layers',
  'plug',
  'server',
  'wand',
  'rocket',
  'palette',
  'cpu',
  'bot',
  'sparkles',
  'globe',
  'workflow'
]

export const ORCAM_BRAND_IDS: readonly OrcaMBrandId[] = [
  'orca',
  'opencode',
  'codex',
  'antigravity',
  'claude',
  'gemini',
  'github',
  'gitlab',
  'linear',
  'google',
  'mcp'
]

export const ORCAM_AVATAR_PRESETS: readonly OrcaMAvatarPreset[] = [
  'orca',
  'builder',
  'reviewer',
  'docs',
  'group',
  'scout',
  'designer',
  'tester'
]

export const ORCAM_EMPTY_KINDS: readonly OrcaMEmptyKind[] = [
  'feed',
  'bots',
  'projects',
  'diff',
  'tasks',
  'artifacts',
  'search'
]

export const ORCAM_ICON_SPEC = {
  strokeWidth: 1.75,
  viewBox: 24,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

export const STROKE_WIDTH = ORCAM_ICON_SPEC.strokeWidth

export const ICON_MAP: Record<OrcaMIconName, LucideIcon> = {
  feed: LayoutGrid,
  bots: Bot,
  projects: FolderKanban,
  sessions: MessageSquare,
  activity: Activity,
  usage: Gauge,
  automations: Zap,
  tasks: ListTodo,
  artifacts: Files,
  skills: Sparkles,
  settings: Settings,
  search: Search,
  back: ChevronLeft,
  close: X,
  plus: Plus,
  refresh: RefreshCw,
  lock: Lock,
  drag: SlidersHorizontal,
  sliders: SlidersHorizontal,
  appearance: SunMoon,
  agents: Bot,
  accounts: KeyRound,
  chat: MessageSquare,
  voice: Mic,
  orchestration: Workflow,
  stats: Gauge,
  workspace: FolderKanban,
  terminal: SquareTerminal,
  git: GitBranch,
  integrations: Plug,
  browser: Globe,
  notifications: Bell,
  privacy: Shield,
  experimental: FlaskConical,
  engine: Cpu,
  folder: Folder,
  folderOpen: FolderOpen,
  edit: Pencil,
  delete: Trash2,
  check: Check,
  checkAll: CheckCheck,
  alert: AlertCircle,
  info: Info,
  external: ArrowUpRight,
  chevronRight: ChevronRight,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  chevronLeft: ChevronLeft,
  power: Power,
  play: Play,
  upload: Upload,
  download: Download,
  file: FileText,
  code: Code2,
  mcp: Server,
  key: KeyRound,
  shield: Shield,
  shieldCheck: ShieldCheck,
  user: UserRound,
  users: Users,
  clock: Clock,
  box: Box,
  layers: Layers,
  plug: Plug,
  server: Server,
  wand: Wand2,
  rocket: Rocket,
  palette: Palette,
  cpu: Cpu,
  bot: Bot,
  sparkles: Sparkles,
  globe: Globe,
  workflow: Workflow
}

export const FALLBACK_ICON = Circle

export const BRAND_GLYPH: Record<OrcaMBrandId, OrcaMIconName> = {
  orca: 'sparkles',
  opencode: 'code',
  codex: 'terminal',
  antigravity: 'layers',
  claude: 'bot',
  gemini: 'sparkles',
  github: 'git',
  gitlab: 'git',
  linear: 'layers',
  google: 'globe',
  mcp: 'mcp'
}

export const BRAND_LABEL: Record<OrcaMBrandId, string> = {
  orca: 'OM',
  opencode: 'OC',
  codex: 'CX',
  antigravity: 'AG',
  claude: 'CL',
  gemini: 'GM',
  github: 'GH',
  gitlab: 'GL',
  linear: 'LN',
  google: 'GG',
  mcp: 'MC'
}

export const AVATAR_LABEL: Record<OrcaMAvatarPreset, string> = {
  orca: 'OM',
  builder: 'BP',
  reviewer: 'QA',
  docs: 'DC',
  group: 'GR',
  scout: 'SC',
  designer: 'DS',
  tester: 'TS'
}

export const AVATAR_TINT: Record<OrcaMAvatarPreset, string> = {
  orca: '#E8EEF9',
  builder: '#FDF2DF',
  reviewer: '#FCEAEA',
  docs: '#EFEFF2',
  group: '#E7F6EE',
  scout: '#EAF3EE',
  designer: '#F3ECFC',
  tester: '#EAF4F8'
}

export const EMPTY_GLYPH: Record<OrcaMEmptyKind, OrcaMIconName> = {
  feed: 'feed',
  bots: 'bots',
  projects: 'projects',
  diff: 'git',
  tasks: 'tasks',
  artifacts: 'artifacts',
  search: 'search'
}
