import { StyleSheet } from 'react-native'
import { MOBILE_STATE_ACTION_METRICS } from '../../components/feedback/mobile-state-action-metrics'
import { feedback, radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet } from '../../theme/themed-styles'

export const projectsStylesSheet = themedStyleSheet((colors) => ({
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xl },
  treeGroup: {
    backgroundColor: colors.sheetGroup,
    borderRadius: radii.surface,
    overflow: 'hidden'
  },
  repoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 56,
    paddingHorizontal: spacing.md
  },
  rowText: { flex: 1, minWidth: 0 },
  repoTitle: { ...type.rowTitle, color: colors.textPrimary, fontWeight: '600' },
  repoPath: { ...type.meta, color: colors.textMuted },
  count: { ...type.meta, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  countPill: {
    minWidth: 26,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgRaised
  },
  countPillText: { ...type.badge, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  activity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
    maxWidth: 118
  },
  activityLabel: { ...type.meta, color: colors.textSecondary, flexShrink: 1 },
  railVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle
  },
  railElbow: {
    position: 'absolute',
    top: '50%',
    width: 9,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle
  },
  worktreeRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingRight: spacing.xs
  },
  branchGroup: { marginTop: spacing.md, marginHorizontal: spacing.lg },
  branchParent: {
    ...type.footnote,
    color: colors.textSecondary,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm
  },
  branchActions: { paddingHorizontal: spacing.lg, marginTop: spacing.lg },
  worktreeMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm
  },
  worktreeTitle: { ...type.rowTitle, color: colors.textPrimary },
  worktreeBranch: { ...type.meta, color: colors.textMuted },
  moreButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill
  },
  emptyProjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingLeft: 52,
    paddingRight: spacing.md,
    paddingVertical: spacing.sm
  },
  emptyProjectText: { ...type.footnote, color: colors.textMuted },
  emptyProjectAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: spacing.xs
  },
  emptyProjectActionText: { ...type.footnote, color: colors.accentBlue, fontWeight: '600' },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.separator,
    marginLeft: spacing.md
  },
  stateWrap: { flex: 1, paddingHorizontal: spacing.lg },
  emptyCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.xxl
  },
  emptyTitle: {
    ...type.rowTitle,
    color: colors.textPrimary,
    fontWeight: '600',
    marginTop: spacing.sm
  },
  emptyBody: { ...type.footnote, color: colors.textSecondary, textAlign: 'center' },
  emptyActions: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg },
  primaryButton: {
    minWidth: MOBILE_STATE_ACTION_METRICS.minWidth,
    minHeight: MOBILE_STATE_ACTION_METRICS.minHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  primaryButtonText: { ...type.button, color: colors.bgBase },
  secondaryButton: {
    minWidth: MOBILE_STATE_ACTION_METRICS.minWidth,
    minHeight: MOBILE_STATE_ACTION_METRICS.secondaryMinHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center'
  },
  secondaryButtonText: { ...type.button, color: colors.accentBlue },
  pressed: { opacity: feedback.pressedOpacity },
  chooserGroup: { marginTop: spacing.md }
}))
