import { memo, useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ChevronDown, Ellipsis } from 'lucide-react-native'
import { MobileRepoIcon } from '../../components/icons/MobileRepoIcon'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useMobileColorScheme, useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../../theme/themed-styles'
import { softMarkColors } from '../../../../src/shared/repository/appearance/repo-badge-color'
import type { ProjectWorktreeActionTarget } from '../projects/project-menus'
import type { ProjectWorktreeActivity } from '../projects/project-activity'
import type { ProjectRepoMark } from '../projects/project-repo-marks'
import { projectRepoMarks } from '../projects/project-repo-marks'
import type { ProjectTreeRepo, ProjectTreeRow } from '../projects/project-tree'
import {
  buildProjectView,
  type ProjectViewSection,
  type ProjectWorktreeRow
} from '../projects/project-tree-view'
import { ProjectBranchTree, ProjectHiddenMainRow, ProjectMainBranch } from './ProjectTreeBranch'
import { projectsStylesSheet } from './mobile-home-projects-styles'

type Callbacks = {
  activities: ReadonlyMap<string, ProjectWorktreeActivity>
  now: number
  onToggle: (key: string) => void
  onOpenWorktree: (target: ProjectWorktreeRow) => void
  onOpenWorktreeMenu: (target: ProjectWorktreeActionTarget) => void
}

function ProjectBadge({ mark }: { mark: ProjectRepoMark | undefined }) {
  const colors = useMobileColors()
  const scheme = useMobileColorScheme()
  const styles = useThemedStyles(projectsStylesSheet)
  if (!mark) {
    return (
      <View style={[styles.projectBadge, { backgroundColor: colors.translucentFill }]}>
        <MobileRepoIcon repoIcon={null} size={20} color={colors.textSecondary} />
      </View>
    )
  }
  const soft = softMarkColors(mark.color, scheme)
  return (
    <View
      style={[
        styles.projectBadge,
        mark.icon.type !== 'letters' ? { backgroundColor: soft.background } : null
      ]}
    >
      <MobileRepoIcon repoIcon={mark.icon} size={20} color={mark.color} />
    </View>
  )
}

const ProjectSection = memo(function ProjectSection(
  props: Callbacks & {
    section: ProjectViewSection
    first: boolean
    mark: ProjectRepoMark | undefined
    onOpenRepoMenu: (repo: ProjectTreeRepo) => void
    onRestorePrimary: (repo: ProjectTreeRepo) => void
  }
) {
  const colors = useMobileColors()
  const styles = useThemedStyles(projectsStylesSheet)
  const t = useMobileTranslation()
  const { section } = props
  const collapsed = section.repoRow.collapsed
  const primaryHidden = section.repoRow.primaryHidden || section.empty?.canRestorePrimary === true
  const showEmpty = section.empty !== null && !primaryHidden
  const callbacks = {
    activities: props.activities,
    now: props.now,
    onToggle: props.onToggle,
    onOpenWorktree: props.onOpenWorktree,
    onOpenWorktreeMenu: props.onOpenWorktreeMenu
  }
  return (
    <View style={[styles.projectSection, !props.first && styles.projectSectionLater]}>
      <View style={styles.projectHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: !collapsed }}
          accessibilityLabel={section.repo.displayName}
          hitSlop={6}
          onPress={() => props.onToggle(section.repoRow.key)}
          style={({ pressed }) => [styles.projectHeaderLeft, pressed && styles.pressed]}
        >
          <ProjectBadge mark={props.mark} />
          <Text style={styles.projectName} numberOfLines={1}>
            {section.repo.displayName}
          </Text>
          <ChevronDown
            size={13}
            color={colors.textMuted}
            strokeWidth={2.2}
            style={collapsed ? styles.chevronCollapsed : undefined}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('orcam.projects.repoActions', 'Project actions')}
          hitSlop={8}
          onPress={(event) => {
            event.stopPropagation()
            props.onOpenRepoMenu(section.repo)
          }}
          style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
        >
          <Ellipsis size={15} color={colors.textMuted} />
        </Pressable>
      </View>
      {collapsed ? null : (
        <>
          {section.main ? <ProjectMainBranch node={section.main} {...callbacks} /> : null}
          {primaryHidden ? (
            <ProjectHiddenMainRow repo={section.repo} onRestorePrimary={props.onRestorePrimary} />
          ) : null}
          {showEmpty ? (
            <View style={styles.emptyProjectRow}>
              <Text style={styles.emptyProjectText}>
                {t('orcam.projects.noWorktrees', 'No workspaces')}
              </Text>
            </View>
          ) : null}
          {section.roots.length > 0 ? (
            <ProjectBranchTree nodes={section.roots} {...callbacks} />
          ) : null}
        </>
      )}
    </View>
  )
})

export const ProjectTreeRows = memo(function ProjectTreeRows(props: {
  shownTree: readonly ProjectTreeRow[]
  activities: ReadonlyMap<string, ProjectWorktreeActivity>
  now: number
  onToggle: (key: string) => void
  onOpenWorktree: (target: ProjectWorktreeRow) => void
  onOpenWorktreeMenu: (target: ProjectWorktreeActionTarget) => void
  onOpenRepoMenu: (repo: ProjectTreeRepo) => void
  onRestorePrimary: (repo: ProjectTreeRepo) => void
}) {
  const sections = useMemo(() => buildProjectView(props.shownTree), [props.shownTree])
  const marks = useMemo(() => projectRepoMarks(sections.map((section) => section.repo)), [sections])
  return (
    <View>
      {sections.map((section, index) => (
        <ProjectSection
          key={section.repoRow.key}
          section={section}
          first={index === 0}
          mark={marks.get(section.repo.id)}
          activities={props.activities}
          now={props.now}
          onToggle={props.onToggle}
          onOpenWorktree={props.onOpenWorktree}
          onOpenWorktreeMenu={props.onOpenWorktreeMenu}
          onOpenRepoMenu={props.onOpenRepoMenu}
          onRestorePrimary={props.onRestorePrimary}
        />
      ))}
    </View>
  )
})
