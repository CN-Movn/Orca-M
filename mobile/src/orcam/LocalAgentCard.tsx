import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { OrcamAgentRow } from './orcam-agent-merge'
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { OrcaMIcon } from './ui/orcam-icon-adapter'

export function InstalledAgentCard({
  row,
  pendingDefault,
  pendingUpdate,
  children,
  onUninstall,
  onSelect,
  onUpdate
}: {
  row: OrcamAgentRow
  pendingDefault: boolean
  pendingUpdate: boolean
  children?: ReactNode
  onUninstall: () => void
  onSelect: () => void
  onUpdate: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const versionLabel = row.updateAvailable
    ? `${row.installedVersion ?? ''} → ${row.latestVersion ?? ''}`
    : row.installedVersion
      ? `v${row.installedVersion}`
      : t('orcam.agents.installed', 'Installed')
  return (
    <View style={[styles.agentCard, row.isDefault && styles.agentCardSelected]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.name}, ${versionLabel}${row.isDefault ? `, ${t('orcam.agents.currentDefault', 'Default')}` : ''}`}
        disabled={row.isDefault || pendingDefault}
        onPress={onSelect}
        style={({ pressed }) => [styles.agentHeaderPress, pressed && styles.agentCardPressed]}
      >
        <View style={styles.agentHeader}>
          <View style={styles.agentTitleRow}>
            <MobileAgentIcon agentId={row.id} size={24} />
            <Text numberOfLines={2} style={styles.agentName}>
              {row.name}
            </Text>
            <Text numberOfLines={2} style={styles.agentVersion}>
              {versionLabel}
            </Text>
          </View>
          {row.isDefault ? (
            <View style={styles.defaultChip}>
              <Text numberOfLines={2} style={styles.defaultChipText}>
                {t('orcam.agents.currentDefault', 'Default')}
              </Text>
            </View>
          ) : pendingDefault ? (
            <ActivityIndicator size="small" color={colors.textSecondary} />
          ) : null}
        </View>
      </Pressable>
      {children}
      <View style={styles.agentActions}>
        {row.updateAvailable && row.updateRunnable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('orcam.agents.update', 'Update')}
            disabled={pendingUpdate}
            onPress={onUpdate}
            style={({ pressed }) => [
              styles.chipButton,
              styles.chipButtonPrimary,
              pressed && styles.agentCardPressed
            ]}
          >
            {pendingUpdate ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <OrcaMIcon name="refresh" size={14} color={colors.onAccent} />
            )}
            <Text numberOfLines={2} style={[styles.chipButtonText, { color: colors.onAccent }]}>
              {pendingUpdate
                ? t('orcam.agents.updatingShort', 'Updating')
                : t('orcam.agents.updateToLatest', 'Update CLI')}
            </Text>
          </Pressable>
        ) : null}
        <Pressable onPress={onUninstall} style={styles.chipButton}>
          <Text numberOfLines={2} style={styles.chipButtonText}>
            {t('orcam.agents.remove', 'Uninstall')}
          </Text>
        </Pressable>
      </View>
      {row.updateAvailable && !row.updateRunnable ? (
        <View style={styles.manualNote}>
          <OrcaMIcon name="alert" size={13} color={colors.statusAmber} />
          <Text numberOfLines={2} style={styles.manualNoteText}>
            {t('orcam.agents.manualUpdate', 'Update manually in agent settings')}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  agentCard: {
    marginBottom: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.surface,
    borderWidth: 0.5,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.sheetGroup,
    gap: spacing.xs
  },
  agentCardSelected: { borderColor: colors.textPrimary },
  agentCardPressed: { opacity: 0.72 },
  agentHeaderPress: { borderRadius: radii.surface },
  agentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
  },
  agentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
    flexShrink: 1
  },
  agentName: {
    minWidth: 0,
    flexShrink: 1,
    ...type.rowTitle,
    color: colors.textPrimary,
    fontWeight: '600'
  },
  agentVersion: { minWidth: 0, flexShrink: 1, ...type.meta, color: colors.textMuted },
  agentMeta: { ...type.footnote, color: colors.textSecondary },
  defaultChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.textPrimary
  },
  defaultChipText: { ...type.badge, color: colors.bgBase },
  agentActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs
  },
  chipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    minHeight: 34,
    borderRadius: radii.pill,
    paddingVertical: spacing.xs
  },
  chipButtonPrimary: { backgroundColor: colors.textPrimary, borderColor: colors.textPrimary },
  chipButtonText: { ...type.footnote, color: colors.textPrimary, fontWeight: '600' },
  manualNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs
  },
  manualNoteText: { ...type.footnote, color: colors.statusAmber }
}))
