import type { OrcamSettingsGroup } from './settings-tree-types'

export const ORCAM_SETTINGS_GROUPS: readonly OrcamSettingsGroup[] = [
  { id: 'basics', titleZh: '基础与外观', titleEn: 'General & Appearance' },
  { id: 'agents', titleZh: '智能体与模型', titleEn: 'Agents & Models' },
  { id: 'workflow', titleZh: '编排与工作流', titleEn: 'Orchestration & Workflow' },
  { id: 'workspace', titleZh: '工作区与工具', titleEn: 'Workspace & Tools' },
  { id: 'apps', titleZh: '连接与应用', titleEn: 'Connections & Apps' },
  { id: 'local', titleZh: '本机与实验功能', titleEn: 'This Phone & Experimental' }
]
