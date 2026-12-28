// Bottom tab bar glyphs only: the dedicated Orca-M vector asset set owns every tab icon.
import { OrcaMIcon, type OrcaMIconName } from '../../orcam/ui/orcam-icon-adapter'
import type { HomeBarItemId } from './home-tabs'

export type HomeTabIconProps = { size: number; color: string; active: boolean }

const TAB_ICON_NAMES: Record<HomeBarItemId, OrcaMIconName> = {
  feed: 'feed',
  bots: 'bots',
  projects: 'projects',
  activity: 'activity',
  agents: 'sessions',
  usage: 'usage',
  automations: 'automations',
  tasks: 'tasks',
  artifacts: 'artifacts',
  skills: 'skills'
}

function tabIcon(name: OrcaMIconName) {
  return function TabIcon({ size, color, active }: HomeTabIconProps) {
    return <OrcaMIcon name={name} size={size} color={color} active={active} />
  }
}

export function MoreIcon({ size, color, active }: HomeTabIconProps) {
  return <OrcaMIcon name="more" size={size} color={color} active={active} />
}

export const HOME_TAB_ICONS: Record<HomeBarItemId, (props: HomeTabIconProps) => React.JSX.Element> =
  {
    feed: tabIcon(TAB_ICON_NAMES.feed),
    bots: tabIcon(TAB_ICON_NAMES.bots),
    agents: tabIcon(TAB_ICON_NAMES.agents),
    usage: tabIcon(TAB_ICON_NAMES.usage),
    activity: tabIcon(TAB_ICON_NAMES.activity),
    automations: tabIcon(TAB_ICON_NAMES.automations),
    tasks: tabIcon(TAB_ICON_NAMES.tasks),
    artifacts: tabIcon(TAB_ICON_NAMES.artifacts),
    projects: tabIcon(TAB_ICON_NAMES.projects),
    skills: tabIcon(TAB_ICON_NAMES.skills)
  }
