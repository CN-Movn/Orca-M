import { Pressable, Text, View } from 'react-native'
import {
  ChevronDown,
  ChevronRight,
  Ellipsis,
  FolderGit2,
  GitBranch,
  GitBranchPlus
} from 'lucide-react-native'
import { AgentSpinner } from '../../agents/presentation/AgentSpinner'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../../theme/themed-styles'
import { agentStateLabel } from '../../worktree/agent-lineage/agent-row-display'
import type { ProjectWorktreeActionTarget } from '../projects/project-menus'
import type { ProjectWorktreeActivity } from '../projects/project-activity'
import { projectSpinnerGlyph } from '../projects/project-activity'
import type { ProjectTreeRepo, ProjectTreeRow, ProjectTreeWorktree } from '../projects/project-tree'
import { projectsStylesSheet } from './mobile-home-projects-styles'

type WorktreeTarget = Extract<ProjectTreeRow, { type: 'worktree' }>

export function ProjectTreeRows(props: {
  shownTree: readonly ProjectTreeRow[]
  worktrees: readonly ProjectTreeWorktree[]
  activities: ReadonlyMap<string, ProjectWorktreeActivity>
  onToggle: (key: string) => void
  onOpenWorktree: (target: WorktreeTarget) => void
  onOpenWorktreeMenu: (target: ProjectWorktreeActionTarget) => void
  onOpenRepoMenu: (repo: ProjectTreeRepo) => void
  onRestorePrimary: (repo: ProjectTreeRepo) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(projectsStylesSheet)
  const renderActivity = (activity: ProjectWorktreeActivity | undefined) => {
    if (!activity) {
      return null
    }
    const glyph = projectSpinnerGlyph(activity)
    return (
      <View style={styles.activity}>
        <AgentSpinner
          status={glyph.status}
          {...(glyph.workingMode ? { workingMode: glyph.workingMode } : {})}
        />
        {activity.agentTypes.slice(0, 2).map((agentType) => (
          <MobileAgentIcon key={agentType} agentId={agentType} size={14} />
        ))}
        <Text style={styles.activityLabel} numberOfLines={1}>
          {agentStateLabel(activity.dotState, t)}
        </Text>
      </View>
    )
  }

  return (
    <View style={styles.treeGroup}>
      {props.shownTree.map((row, index) => {
        if (row.type === 'repo') {
          const repoActivity = props.worktrees
            .filter((worktree) => worktree.repoId === row.repo.id)
            .map((worktree) => props.activities.get(worktree.worktreeId))
            .find(
              (activity) =>
                activity && (activity.group === 'working' || activity.group === 'needs-you')
            )
          return (
            <View key={row.key}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: !row.collapsed }}
                onPress={() => props.onToggle(row.key)}
                style={({ pressed }) => [styles.repoRow, pressed && styles.pressed]}
              >
                {row.collapsed ? (
                  <ChevronRight size={16} color={colors.textMuted} />
                ) : (
                  <ChevronDown size={16} color={colors.textMuted} />
                )}
                <FolderGit2 size={18} color={colors.textSecondary} />
                <View style={styles.rowText}>
                  <Text style={styles.repoTitle} numberOfLines={1}>
                    {row.repo.displayName}
                  </Text>
                  {row.repo.path ? (
                    <Text style={styles.repoPath} numberOfLines={1}>
                      {row.repo.path}
                    </Text>
                  ) : null}
                </View>
                {renderActivity(repoActivity)}
                {row.collapsed && row.childCount > 0 ? (
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>+{row.childCount}</Text>
                  </View>
                ) : row.childCount > 0 ? (
                  <Text style={styles.count}>{row.childCount}</Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('orcam.projects.repoActions', 'Project actions')}
                  hitSlop={10}
                  onPress={(event) => {
                    event.stopPropagation()
                    props.onOpenRepoMenu(row.repo)
                  }}
                  style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
                >
                  <Ellipsis size={18} color={colors.textMuted} />
                </Pressable>
              </Pressable>
              {index < props.shownTree.length - 1 ? <View style={styles.separator} /> : null}
            </View>
          )
        }
        if (row.type === 'empty') {
          return (
            <View key={row.key} style={styles.emptyProjectRow}>
              <Text style={styles.emptyProjectText}>
                {t('orcam.projects.noWorktrees', 'No workspaces')}
              </Text>
              {row.canRestorePrimary ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('orcam.projects.addMainBranch', 'Add main branch')}
                  hitSlop={8}
                  onPress={() => props.onRestorePrimary(row.repo)}
                  style={({ pressed }) => [styles.emptyProjectAction, pressed && styles.pressed]}
                >
                  <GitBranchPlus size={15} color={colors.accentBlue} />
                  <Text style={styles.emptyProjectActionText}>
                    {t('orcam.projects.addMainBranch', 'Add main branch')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        const hasChildren = row.childCount > 0
        const branch = row.worktree.branch?.trim().replace(/^refs\/heads\//, '')
        const activity = props.activities.get(row.worktree.worktreeId)
        return (
          <View key={row.key}>
            <View style={styles.worktreeRow}>
              {Array.from({ length: Math.max(0, row.depth - 1) }, (_, level) => (
                <View key={level} style={[styles.railVertical, { left: 12 + level * 18 + 6 }]} />
              ))}
              {row.depth > 1 ? (
                <View style={[styles.railElbow, { left: 12 + (row.depth - 2) * 18 + 12 }]} />
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={row.worktree.displayName}
                onPress={() => props.onOpenWorktree(row)}
                onLongPress={() =>
                  props.onOpenWorktreeMenu({
                    repo: row.repo,
                    worktree: row.worktree,
                    primary: row.primary
                  })
                }
                delayLongPress={350}
                style={({ pressed }) => [
                  styles.worktreeMain,
                  { paddingLeft: 12 + (row.depth - 1) * 18 },
                  pressed && styles.pressed
                ]}
              >
                {hasChildren ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      row.collapsed
                        ? t('orcam.projects.expandBranch', 'Expand child workspaces')
                        : t('orcam.projects.collapseBranch', 'Collapse child workspaces')
                    }
                    hitSlop={8}
                    onPress={(event) => {
                      event.stopPropagation()
                      props.onToggle(row.key)
                    }}
                  >
                    {row.collapsed ? (
                      <ChevronRight size={14} color={colors.textMuted} />
                    ) : (
                      <ChevronDown size={14} color={colors.textMuted} />
                    )}
                  </Pressable>
                ) : (
                  <GitBranch size={14} color={colors.textMuted} />
                )}
                <View style={styles.rowText}>
                  <Text style={styles.worktreeTitle} numberOfLines={1}>
                    {row.worktree.displayName}
                  </Text>
                  {branch && branch !== row.worktree.displayName ? (
                    <Text style={styles.worktreeBranch} numberOfLines={1}>
                      {branch}
                    </Text>
                  ) : null}
                </View>
                {renderActivity(activity)}
                {row.collapsed && hasChildren ? (
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>+{row.childCount}</Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('orcam.projects.worktreeActions', 'Workspace actions')}
                hitSlop={10}
                onPress={(event) => {
                  event.stopPropagation()
                  props.onOpenWorktreeMenu({
                    repo: row.repo,
                    worktree: row.worktree,
                    primary: row.primary
                  })
                }}
                style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
              >
                <Ellipsis size={18} color={colors.textMuted} />
              </Pressable>
            </View>
            {index < props.shownTree.length - 1 ? <View style={styles.separator} /> : null}
          </View>
        )
      })}
    </View>
  )
}
