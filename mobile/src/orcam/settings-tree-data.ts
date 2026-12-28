import type { OrcamSettingsItem } from './settings-tree-types'
import { ORCAM_SETTINGS_ITEMS_A } from './settings-tree-items-a'
import { ORCAM_SETTINGS_ITEMS_B } from './settings-tree-items-b'

export type * from './settings-tree-types'
export { ORCAM_SETTINGS_GROUPS } from './settings-tree-groups'
export const ORCAM_SETTINGS_ITEMS: readonly OrcamSettingsItem[] = [
  ...ORCAM_SETTINGS_ITEMS_A,
  ...ORCAM_SETTINGS_ITEMS_B
]
export type { OrcamSettingsGroup } from './settings-tree-types'
