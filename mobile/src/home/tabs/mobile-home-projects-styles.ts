import { MOBILE_STATE_ACTION_METRICS } from '../../components/feedback/mobile-state-action-metrics'
import { feedback, radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet } from '../../theme/themed-styles'

const TREE_LINE = 1.25

export const projectsStylesSheet = themedStyleSheet((colors) => ({
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl },
  projectSection: { paddingBottom: 11 },
  projectSectionLater: {
    borderTopWidth: 1,
    borderTopColor: colors.separator,
    paddingTop: 13
  },
  projectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingBottom: spacing.xsm
  },
  projectHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingRight: 6,
    borderRadius: 7
  },
  projectBadge: {
    width: 20,
    height: 20,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  projectName: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1
  },
  chevronCollapsed: { transform: [{ rotate: '-90deg' }] },
  moreButton: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center'
  },
  branchBlock: { paddingLeft: spacing.xs },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 3,
    paddingHorizontal: 2,
    borderRadius: 7
  },
  mainLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  mainName: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    color: colors.textPrimary,
    flexShrink: 1
  },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  relTime: {
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.textMuted,
    fontVariant: ['tabular-nums']
  },
  mainMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
    paddingBottom: 5,
    paddingHorizontal: 2
  },
  childMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 3,
    paddingBottom: 1,
    paddingLeft: 1
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 6,
    backgroundColor: colors.translucentFill,
    borderWidth: 1,
    borderColor: colors.separator
  },
  countPillText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums']
  },
  pillChevronCollapsed: { transform: [{ rotate: '-90deg' }] },
  agentStrip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaAgents: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  agentChip: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  agentDot: { position: 'absolute', right: -3, bottom: -2 },
  treeList: { marginLeft: 9, flexDirection: 'column' },
  treeItem: { position: 'relative', paddingLeft: 19, paddingTop: 4, paddingBottom: 6 },
  treeLineVertical: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: TREE_LINE,
    backgroundColor: colors.lineageRail
  },
  treeLineHorizontal: {
    position: 'absolute',
    left: 0,
    top: 15,
    width: 12,
    height: TREE_LINE,
    backgroundColor: colors.lineageRail
  },
  treeElbow: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 12,
    height: 16,
    borderLeftWidth: TREE_LINE,
    borderBottomWidth: TREE_LINE,
    borderColor: colors.lineageRail,
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderBottomLeftRadius: 8
  },
  childTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 22,
    paddingRight: 2
  },
  childMain: { flex: 1, minWidth: 0 },
  childName: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '500',
    color: colors.textPrimary,
    flexShrink: 1
  },
  childAgents: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
    paddingLeft: 1
  },
  hiddenMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginLeft: 4,
    marginRight: 2,
    marginBottom: 6,
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: colors.sheetGroup,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.separator
  },
  hiddenMainText: {
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.textSecondary,
    flexShrink: 1
  },
  addMainInline: {
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: colors.textPrimary
  },
  addMainInlineText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: colors.bgBase
  },
  emptyProjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: 2,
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
  branchGroup: { marginTop: spacing.md, marginHorizontal: spacing.lg },
  branchParent: {
    ...type.footnote,
    color: colors.textSecondary,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm
  },
  branchActions: { paddingHorizontal: spacing.lg, marginTop: spacing.lg },
  pressed: { opacity: feedback.pressedOpacity },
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
  chooserGroup: { marginTop: spacing.md }
}))
