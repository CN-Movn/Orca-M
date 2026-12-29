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
  account,
  onUninstall,
  onSelect,
  onUpdate,
  onAccounts
}: {
  row: OrcamAgentRow
  pendingDefault: boolean
  pendingUpdate: boolean
  account: string
  onUninstall: () => void
  onSelect: () => void
  onUpdate: () => void
  onAccounts: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const versionLabel = row.updateAvailable
    ? `${row.installedVersion ?? ''} → ${row.latestVersion ?? ''}`
    : row.installedVersion
      ? `v${row.installedVersion}`
      : t('orcam.agents.installed', '已安装')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, ${versionLabel}${row.isDefault ? `, ${t('orcam.agents.currentDefault', '当前默认')}` : ''}`}
      disabled={row.isDefault || pendingDefault}
      onPress={onSelect}
      style={({ pressed }) => [
        styles.agentCard,
        row.isDefault && styles.agentCardSelected,
        pressed && styles.agentCardPressed
      ]}
    >
      <View style={styles.agentHeader}>
        <View style={styles.agentTitleRow}>
          <MobileAgentIcon agentId={row.id} size={24} />
          <Text style={styles.agentName}>{row.name}</Text>
          <Text style={styles.agentVersion}>{versionLabel}</Text>
        </View>
        {row.isDefault ? (
          <View style={styles.defaultChip}>
            <Text style={styles.defaultChipText}>
              {t('orcam.agents.currentDefault', '当前默认')}
            </Text>
          </View>
        ) : pendingDefault ? (
          <ActivityIndicator size="small" color={colors.textSecondary} />
        ) : null}
      </View>
      <Text style={styles.agentMeta}>{account}</Text>
      <View style={styles.agentActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('orcam.agents.openAccounts', '前往 AI 提供商账户')}
          onPress={onAccounts}
          style={({ pressed }) => [styles.chipButton, pressed && styles.agentCardPressed]}
        >
          <OrcaMIcon name="accounts" size={14} color={colors.textPrimary} />
          <Text style={styles.chipButtonText}>
            {t('orcam.agents.accountsAction', '提供商账户')}
          </Text>
        </Pressable>
        {row.updateAvailable && row.updateRunnable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('orcam.agents.update', '更新')}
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
            <Text style={[styles.chipButtonText, { color: colors.onAccent }]}>
              {pendingUpdate
                ? t('orcam.agents.updatingShort', '更新中')
                : t('orcam.agents.updateToLatest', '更新 CLI')}
            </Text>
          </Pressable>
        ) : null}
        <Pressable onPress={onUninstall} style={styles.chipButton}>
          <Text style={styles.chipButtonText}>卸载</Text>
        </Pressable>
      </View>
      {row.updateAvailable && !row.updateRunnable ? (
        <View style={styles.manualNote}>
          <OrcaMIcon name="alert" size={13} color={colors.statusAmber} />
          <Text style={styles.manualNoteText}>
            {t('orcam.agents.manualUpdate', '请在智能体设置中手动更新')}
          </Text>
        </View>
      ) : null}
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  agentCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.surface,
    borderWidth: 0.5,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.sheetGroup,
    gap: spacing.xs
  },
  agentCardSelected: { borderWidth: 2, borderColor: colors.textPrimary },
  agentCardPressed: { opacity: 0.72 },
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
    flexShrink: 1
  },
  agentName: { ...type.rowTitle, color: colors.textPrimary, fontWeight: '600' },
  agentVersion: { ...type.meta, color: colors.textMuted },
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
