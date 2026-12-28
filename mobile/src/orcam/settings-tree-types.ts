export type OrcamSettingsItemId =
  | 'general'
  | 'appearance'
  | 'agents'
  | 'accounts'
  | 'bots'
  | 'chat-voice'
  | 'orchestration'
  | 'automations'
  | 'skills-mcp'
  | 'stats'
  | 'workspace'
  | 'terminal'
  | 'git'
  | 'projects'
  | 'integrations'
  | 'browser'
  | 'notifications'
  | 'privacy'
  | 'experimental'
  | 'engine'

export type OrcamSettingsGroupId = 'basics' | 'agents' | 'workflow' | 'workspace' | 'apps' | 'local'

export type OrcamSettingsItem = {
  id: OrcamSettingsItemId
  group: OrcamSettingsGroupId
  icon: string
  titleZh: string
  titleEn: string
  descriptionZh: string
  descriptionEn: string
  keywords: readonly string[]
  route: string
}

export type OrcamSettingsGroup = {
  id: OrcamSettingsGroupId
  titleZh: string
  titleEn: string
}
