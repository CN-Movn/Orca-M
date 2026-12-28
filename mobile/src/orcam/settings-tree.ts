import {
  ORCAM_SETTINGS_GROUPS,
  ORCAM_SETTINGS_ITEMS,
  type OrcamSettingsGroup,
  type OrcamSettingsItem,
  type OrcamSettingsItemId
} from './settings-tree-data'

export type {
  OrcamSettingsGroup,
  OrcamSettingsGroupId,
  OrcamSettingsItem,
  OrcamSettingsItemId
} from './settings-tree-data'
export { ORCAM_SETTINGS_GROUPS, ORCAM_SETTINGS_ITEMS } from './settings-tree-data'

export const ORCAM_SETTINGS_ROUTES: Readonly<Record<OrcamSettingsItemId, string>> =
  Object.fromEntries(ORCAM_SETTINGS_ITEMS.map((item) => [item.id, item.route])) as Readonly<
    Record<OrcamSettingsItemId, string>
  >

export const ORCAM_SETTINGS_ITEM_COUNT = ORCAM_SETTINGS_ITEMS.length

export type OrcamSettingsFilteredGroup = OrcamSettingsGroup & {
  items: readonly OrcamSettingsItem[]
}

function itemHaystack(item: OrcamSettingsItem): string {
  return [
    item.id,
    item.titleZh,
    item.titleEn,
    item.descriptionZh,
    item.descriptionEn,
    ...item.keywords
  ]
    .join(' ')
    .toLowerCase()
}

/** Real-time search across Chinese, English, aliases and synonyms; every token must match. */
export function filterOrcamSettings(query: string): OrcamSettingsFilteredGroup[] {
  const normalized = query.trim().toLowerCase()
  const tokens = normalized.split(/\s+/).filter(Boolean)
  return ORCAM_SETTINGS_GROUPS.map((group) => ({
    ...group,
    items: ORCAM_SETTINGS_ITEMS.filter((item) => {
      if (item.group !== group.id) {
        return false
      }
      if (tokens.length === 0) {
        return true
      }
      const haystack = itemHaystack(item)
      return tokens.every((token) => haystack.includes(token))
    })
  })).filter((group) => group.items.length > 0)
}

export function getOrcamSettingsItem(id: OrcamSettingsItemId): OrcamSettingsItem {
  const item = ORCAM_SETTINGS_ITEMS.find((candidate) => candidate.id === id)
  if (!item) {
    throw new Error(`Unknown Orca-M settings item: ${id}`)
  }
  return item
}
