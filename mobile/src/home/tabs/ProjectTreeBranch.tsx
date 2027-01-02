import { ChevronDown, Ellipsis, GitBranch, House } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { AgentSpinner } from '../../agents/presentation/AgentSpinner'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { NotificationDot } from '../../orcam/ui/notification-dot'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../../theme/themed-styles'
import { formatTimeAgo } from '../../worktree/agent-lineage/agent-row-display'
import type { ProjectWorktreeActionTarget } from '../projects/project-menus'
import {
  projectSpinnerGlyph,
  type ProjectActivityAgent,
  type ProjectWorktreeActivity
} from '../projects/project-activity'
import type { ProjectTreeRepo, ProjectTreeWorktree } from '../projects/project-tree'
import type { ProjectBranchNode, ProjectWorktreeRow } from '../projects/project-tree-view'
import { projectsStylesSheet } from './mobile-home-projects-styles'

type BranchCallbacks = {
  activities: ReadonlyMap<string, ProjectWorktreeActivity>
  now: number
  onToggle: (key: string) => void
  onOpenWorktree: (target: ProjectWorktreeRow) => void
  onOpenWorktreeMenu: (target: ProjectWorktreeActionTarget) => void
}

function branchLabel(worktree: ProjectTreeWorktree): string {
  const branch = worktree.branch?.trim().replace(/^refs\/heads\//, '')
  return branch || worktree.displayName || worktree.worktreeId
}

function BranchCountPill(props: { count: number; collapsed: boolean; onPress: () => void }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(projectsStylesSheet)
  const t = useMobileTranslation()
  const toggleLabel = props.collapsed
    ? t('orcam.projects.expandBranch', 'Expand child workspaces')
    : t('orcam.projects.collapseBranch', 'Collapse child workspaces')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !props.collapsed }}
      accessibilityLabel={`${props.count}, ${toggleLabel}`}
      hitSlop={6}
      onPress={(event) => {
        event.stopPropagation()
        props.onPress()
      }}
      style={({ pressed }) => [styles.countPill, pressed && styles.pressed]}
    >
      <GitBranch size={11.5} color={colors.textSecondary} strokeWidth={2.1} />
      <Text style={styles.countPillText}>{props.count}</Text>
      <ChevronDown
        size={11}
        color={colors.textMuted}
        strokeWidth={2.4}
        style={props.collapsed ? styles.pillChevronCollapsed : undefined}
      />
    </Pressable>
  )
}

function MoreButton(props: { label: string; onPress: () => void }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(projectsStylesSheet)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      hitSlop={8}
      onPress={(event) => {
        event.stopPropagation()
        props.onPress()
      }}
      style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
    >
      <Ellipsis size={16} color={colors.textMuted} />
    </Pressable>
  )
}

function RunState(props: {
  activity: ProjectWorktreeActivity | undefined
  updatedAt: number | undefined
  now: number
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(projectsStylesSheet)
  if (props.activity?.group === 'working') {
    const glyph = projectSpinnerGlyph(props.activity)
    return (
      <AgentSpinner
        status={glyph.status}
        {...(glyph.workingMode ? { workingMode: glyph.workingMode } : {})}
      />
    )
  }
  const at = Math.max(props.activity?.updatedAt ?? 0, props.updatedAt ?? 0)
  if (at <= 0) {
    return null
  }
  return <Text style={styles.relTime}>{formatTimeAgo(at, props.now, t)}</Text>
}

function AgentIcons({ agents }: { agents: readonly ProjectActivityAgent[] }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(projectsStylesSheet)
  if (agents.length === 0) {
    return null
  }
  return (
    <View style={styles.agentStrip}>
      {agents.map((agent) => (
        <View key={agent.key} style={styles.agentChip}>
          <MobileAgentIcon agentId={agent.agentType} size={13} />
          {agent.signal !== 'none' ? (
            <View style={styles.agentDot}>
              <NotificationDot signal={agent.signal} size={6} ringColor={colors.groupedPage} />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  )
}

function BranchMeta(props: {
  row: ProjectWorktreeRow
  agents: readonly ProjectActivityAgent[]
  onToggle: (key: string) => void
}) {
  const styles = useThemedStyles(projectsStylesSheet)
  const hasChildren = props.row.childCount > 0
  if (!hasChildren && props.agents.length === 0) {
    return null
  }
  return (
    <View style={styles.childMeta}>
      {hasChildren ? (
        <BranchCountPill
          count={props.row.childCount}
          collapsed={props.row.collapsed}
          onPress={() => props.onToggle(props.row.key)}
        />
      ) : null}
      <AgentIcons agents={props.agents} />
    </View>
  )
}

function BranchNodeItem(
  props: BranchCallbacks & {
    node: ProjectBranchNode
    index: number
    total: number
  }
) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(projectsStylesSheet)
  const { node, index, total } = props
  const { row } = node
  const last = index === total - 1
  const activity = props.activities.get(row.worktree.worktreeId)
  const target: ProjectWorktreeActionTarget = {
    repo: row.repo,
    worktree: row.worktree,
    primary: row.primary
  }
  const hasChildren = row.childCount > 0
  const hasAgents = (activity?.agents.length ?? 0) > 0
  return (
    <View style={styles.treeItem}>
      {last ? (
        <View style={styles.treeElbow} />
      ) : (
        <>
          <View style={styles.treeLineVertical} />
          <View style={styles.treeLineHorizontal} />
        </>
      )}
      <View style={styles.childTop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={branchLabel(row.worktree)}
          onPress={() => props.onOpenWorktree(row)}
          onLongPress={() => props.onOpenWorktreeMenu(target)}
          delayLongPress={350}
          style={({ pressed }) => [styles.childMain, pressed && styles.pressed]}
        >
          <Text style={styles.childName} numberOfLines={1}>
            {branchLabel(row.worktree)}
          </Text>
        </Pressable>
        <View style={styles.rowRight}>
          <RunState activity={activity} updatedAt={row.worktree.updatedAt} now={props.now} />
          <MoreButton
            label={t('orcam.projects.worktreeActions', 'Workspace actions')}
            onPress={() => props.onOpenWorktreeMenu(target)}
          />
        </View>
      </View>
      {hasChildren || hasAgents ? (
        <BranchMeta row={row} agents={activity?.agents ?? []} onToggle={props.onToggle} />
      ) : null}
      {!row.collapsed && node.children.length > 0 ? (
        <ProjectBranchTree
          nodes={node.children}
          activities={props.activities}
          now={props.now}
          onToggle={props.onToggle}
          onOpenWorktree={props.onOpenWorktree}
          onOpenWorktreeMenu={props.onOpenWorktreeMenu}
        />
      ) : null}
    </View>
  )
}

export function ProjectBranchTree(
  props: BranchCallbacks & { nodes: readonly ProjectBranchNode[] }
) {
  const styles = useThemedStyles(projectsStylesSheet)
  if (props.nodes.length === 0) {
    return null
  }
  return (
    <View style={styles.treeList}>
      {props.nodes.map((node, index) => (
        <BranchNodeItem
          key={node.row.key}
          node={node}
          index={index}
          total={props.nodes.length}
          activities={props.activities}
          now={props.now}
          onToggle={props.onToggle}
          onOpenWorktree={props.onOpenWorktree}
          onOpenWorktreeMenu={props.onOpenWorktreeMenu}
        />
      ))}
    </View>
  )
}

export function ProjectMainBranch(props: BranchCallbacks & { node: ProjectBranchNode }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(projectsStylesSheet)
  const t = useMobileTranslation()
  const { node } = props
  const { row } = node
  const activity = props.activities.get(row.worktree.worktreeId)
  const target: ProjectWorktreeActionTarget = {
    repo: row.repo,
    worktree: row.worktree,
    primary: true
  }
  const name = branchLabel(row.worktree)
  const agents = activity?.agents ?? []
  const hasChildren = row.childCount > 0
  return (
    <>
      <View style={styles.branchBlock}>
        <View style={styles.mainRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={name}
            onPress={() => props.onOpenWorktree(row)}
            onLongPress={() => props.onOpenWorktreeMenu(target)}
            delayLongPress={350}
            style={({ pressed }) => [styles.mainLeft, pressed && styles.pressed]}
          >
            <Text style={styles.mainName} numberOfLines={1}>
              {name}
            </Text>
            <House size={13} color={colors.textMuted} strokeWidth={2} />
          </Pressable>
          <View style={styles.rowRight}>
            <RunState activity={activity} updatedAt={row.worktree.updatedAt} now={props.now} />
            <MoreButton
              label={t('orcam.projects.worktreeActions', 'Workspace actions')}
              onPress={() => props.onOpenWorktreeMenu(target)}
            />
          </View>
        </View>
        {hasChildren || agents.length > 0 ? (
          <View style={styles.mainMeta}>
            {hasChildren ? (
              <BranchCountPill
                count={row.childCount}
                collapsed={row.collapsed}
                onPress={() => props.onToggle(row.key)}
              />
            ) : null}
            <AgentIcons agents={agents} />
          </View>
        ) : null}
      </View>
      {!row.collapsed && node.children.length > 0 ? (
        <ProjectBranchTree
          nodes={node.children}
          activities={props.activities}
          now={props.now}
          onToggle={props.onToggle}
          onOpenWorktree={props.onOpenWorktree}
          onOpenWorktreeMenu={props.onOpenWorktreeMenu}
        />
      ) : null}
    </>
  )
}

export function ProjectHiddenMainRow(props: {
  repo: ProjectTreeRepo
  onRestorePrimary: (repo: ProjectTreeRepo) => void
}) {
  const styles = useThemedStyles(projectsStylesSheet)
  const t = useMobileTranslation()
  return (
    <View style={styles.hiddenMainRow}>
      <Text style={styles.hiddenMainText} numberOfLines={1}>
        {t('orcam.projects.mainRemoved', 'Main branch removed')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('orcam.projects.addMainBranch', 'Add main branch')}
        hitSlop={6}
        onPress={() => props.onRestorePrimary(props.repo)}
        style={({ pressed }) => [styles.addMainInline, pressed && styles.pressed]}
      >
        <Text style={styles.addMainInlineText}>
          {`+ ${t('orcam.projects.addMainBranch', 'Add main branch')}`}
        </Text>
      </Pressable>
    </View>
  )
}
