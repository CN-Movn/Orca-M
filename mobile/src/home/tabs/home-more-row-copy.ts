import type { HomeBarItemId } from './home-tabs'

// More is a compact destination switcher: icons, one-line titles and reorder controls only.
export const HOME_MORE_DESTINATION_DESCRIPTIONS: Readonly<Partial<Record<HomeBarItemId, string>>> =
  {}

export function homeMoreDestinationDescription(id: HomeBarItemId): string | undefined {
  return HOME_MORE_DESTINATION_DESCRIPTIONS[id]
}
