export type OrcamSettingsItemId =
  | 'general'
  | 'appearance'
  | 'agents'
  | 'about'
  | 'bots'
  | 'chat-voice'
  | 'orchestration'
  | 'automations'
  | 'skills-mcp'
  | 'stats'
  | 'workspace'
  | 'git'
  | 'projects'
  | 'account'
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
