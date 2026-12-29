import { spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'

export const localAuthPanelStylesSheet = themedStyleSheet((colors) => ({
  section: { gap: spacing.xs },
  sectionFocused: {
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.accentBlue,
    paddingVertical: 2
  },
  caption: {
    ...type.meta,
    color: colors.textMuted,
    paddingHorizontal: spacing.md
  },
  drawerGroup: { marginTop: spacing.md, marginHorizontal: spacing.lg },
  drawerActions: { gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: spacing.lg },
  inlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  primaryChip: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: 999,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  primaryChipText: { ...type.buttonCompact, color: colors.bgBase },
  textButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.sm },
  textButtonText: { ...type.buttonCompact, color: colors.accentBlue },
  textButtonDanger: { ...type.buttonCompact, color: colors.statusRed },
  loginCard: { marginHorizontal: spacing.lg, padding: spacing.lg, marginTop: spacing.xs },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 }
}))
