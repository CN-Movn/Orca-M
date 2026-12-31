import { StyleSheet } from 'react-native'
import { radii, spacing } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'

export const localWebViewBrowserPaneStylesSheet = themedStyleSheet((colors) => ({
  container: {
    flex: 1,
    backgroundColor: colors.bgBase
  },
  overlayContainer: {
    backgroundColor: colors.bgBase
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.bgPanel,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.statusGreen
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary
  },
  statusHint: {
    fontSize: 12,
    color: colors.textSecondary,
    flexShrink: 1
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 4,
    backgroundColor: colors.bgBase,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.control
  },
  addressBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.inputBorder
  },
  addressInput: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
    paddingVertical: 0
  },
  goButton: {
    height: 36,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.control,
    backgroundColor: colors.createActionFill
  },
  goText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.onCreateActionFill
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgPanel,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    minHeight: 42
  },
  tabsContent: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 6,
    alignItems: 'center'
  },
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 190,
    height: 30,
    paddingLeft: 10,
    paddingRight: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.bgRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle
  },
  tabChipActive: {
    backgroundColor: colors.chatUserSurface,
    borderColor: colors.accentBlue
  },
  tabLabelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1
  },
  tabLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    maxWidth: 145
  },
  tabLabelActive: {
    color: colors.textPrimary,
    fontWeight: '600'
  },
  tabClose: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center'
  },
  newTabButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center'
  },
  webArea: {
    flex: 1,
    backgroundColor: '#ffffff'
  },
  webView: {
    flex: 1
  },
  emptyState: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 10,
    backgroundColor: colors.bgBase
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    color: colors.textSecondary
  },
  emptyButton: {
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.createActionFill
  },
  emptyButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.onCreateActionFill
  },
  dialogCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    padding: 16,
    gap: 8,
    borderRadius: radii.surface,
    backgroundColor: colors.sheetGroup,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle
  },
  dialogTitle: {
    fontSize: 12,
    color: colors.textSecondary
  },
  dialogMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary
  },
  dialogInput: {
    height: 38,
    paddingHorizontal: 10,
    borderRadius: radii.control,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.inputBorder,
    color: colors.textPrimary,
    backgroundColor: colors.bgPanel
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4
  },
  dialogButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.control
  },
  dialogCancel: {
    backgroundColor: colors.bgRaised
  },
  dialogAccept: {
    backgroundColor: colors.createActionFill
  },
  dialogCancelText: {
    fontSize: 13,
    color: colors.textPrimary
  },
  dialogAcceptText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.onCreateActionFill
  }
}))
