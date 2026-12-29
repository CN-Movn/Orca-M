import { LIST_LEADING_INSET } from '../components/list/ListGroup'
import { StyleSheet } from 'react-native'
import { feedback, radii, spacing } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'
export const stylesSheet = themedStyleSheet((colors) => ({
  page: { flex: 1, backgroundColor: colors.sheetSurface },
  quickRow: { paddingTop: spacing.sm },
  quickContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center'
  },
  chip: {
    paddingHorizontal: spacing.md,
    minHeight: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.bgRaised,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center'
  },
  chipSelected: { backgroundColor: colors.textPrimary, borderColor: colors.textPrimary },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  chipTextSelected: { color: colors.bgBase },
  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.surface,
    backgroundColor: colors.statusAmberTint
  },
  permissionText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  permissionButton: {
    paddingHorizontal: spacing.md,
    minHeight: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  permissionButtonText: { fontSize: 13, fontWeight: '600', color: colors.bgBase },
  list: { flex: 1, marginTop: spacing.md },
  group: {
    flexGrow: 0,
    flexShrink: 1,
    backgroundColor: colors.sheetGroup,
    borderRadius: radii.surface,
    overflow: 'hidden',
    marginHorizontal: spacing.lg
  },
  newFolderGroup: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
  createBox: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    gap: spacing.sm
  },
  createError: { fontSize: 13, color: colors.statusRed },
  createActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  textButton: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center'
  },
  textButtonLabel: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  primaryMini: {
    minHeight: 34,
    minWidth: 72,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  primaryMiniLabel: { fontSize: 14, fontWeight: '600', color: colors.bgBase },
  disabled: { opacity: 0.45 },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
    marginLeft: LIST_LEADING_INSET
  },
  pressed: { opacity: feedback.pressedOpacity },
  error: {
    fontSize: 13,
    color: colors.statusRed,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md
  },
  foot: { paddingTop: spacing.md, paddingHorizontal: spacing.lg }
}))
