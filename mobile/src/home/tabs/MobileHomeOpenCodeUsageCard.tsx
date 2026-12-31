import { useEffect, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { spacing, type } from '../../theme/mobile-theme'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import {
  ProviderRateLimitsSchema,
  type AccountsSnapshot,
  type ProviderRateLimits
} from '../../accounts/accounts-snapshot'
import { resolveUsageWindowRows } from '../../accounts/usage/usage-window-rows'
import { usageAfterReset } from '../../../../src/shared/agent-usage/display/usage-after-reset'
import { MobileHomeSectionHeading } from '../MobileHomeSectionHeading'
import { MobileHomeUsageMeter } from './MobileHomeUsageMeter'
import { useNow } from '../../hooks/use-now'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { homeListStylesSheet } from '../home-list-styles'

type OpenCodeSummary = {
  sessions: number
  totalTokens: number
  estimatedCostUsd: number | null
  hasAnyOpenCodeData: boolean
}

function readSummary(result: unknown): OpenCodeSummary | null {
  if (typeof result !== 'object' || result === null) {
    return null
  }
  const summary = (result as { summary?: unknown }).summary
  if (typeof summary !== 'object' || summary === null) {
    return null
  }
  const record = summary as Record<string, unknown>
  return {
    sessions: typeof record.sessions === 'number' ? record.sessions : 0,
    totalTokens: typeof record.totalTokens === 'number' ? record.totalTokens : 0,
    estimatedCostUsd:
      typeof record.estimatedCostUsd === 'number' && Number.isFinite(record.estimatedCostUsd)
        ? record.estimatedCostUsd
        : null,
    hasAnyOpenCodeData: record.hasAnyOpenCodeData === true
  }
}

export function openCodeGoLimitsOf(snapshot: AccountsSnapshot | null): ProviderRateLimits | null {
  if (!snapshot) {
    return null
  }
  const slot = (snapshot.rateLimits as Record<string, unknown>).opencodeGo
  const parsed = ProviderRateLimitsSchema.safeParse(slot)
  return parsed.success && parsed.data.provider === 'opencode-go' ? parsed.data : null
}

function formatTokens(value: number): string {
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1)}B`
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`
  }
  return String(value)
}

export function MobileHomeOpenCodeUsageCard(props: {
  active: boolean
  connected: boolean
  client: RpcClient | null
  snapshot: AccountsSnapshot | null
  first: boolean
  refreshNonce: number
  onOpenAgents: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const homeListStyles = useThemedStyles(homeListStylesSheet)
  const reducedMotion = useReduceMotion()
  const now = useNow(60_000, props.connected && props.active)
  const [summary, setSummary] = useState<OpenCodeSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const client = props.client
    if (!props.active || !props.connected || !client) {
      return
    }
    let live = true
    setLoading(true)
    setFailed(false)
    void (async () => {
      const enabled = await client.sendRequest('usage.call', {
        method: 'openCodeUsage:setEnabled',
        params: { enabled: true }
      })
      if (!enabled.ok) {
        throw new Error(enabled.error.message)
      }
      const refreshed = await client.sendRequest('usage.call', {
        method: 'openCodeUsage:refresh',
        params: { force: true }
      })
      if (!refreshed.ok) {
        throw new Error(refreshed.error.message)
      }
      const reply = await client.sendRequest('usage.call', {
        method: 'openCodeUsage:getSnapshot',
        params: { scope: 'all', range: '30d', limit: 1 }
      })
      if (!reply.ok) {
        throw new Error(reply.error.message)
      }
      if (live) {
        setSummary(readSummary(reply.result))
      }
    })()
      .catch(() => {
        if (live) {
          setSummary(null)
          setFailed(true)
        }
      })
      .finally(() => {
        if (live) {
          setLoading(false)
        }
      })
    return () => {
      live = false
    }
  }, [props.active, props.client, props.connected, props.refreshNonce])

  const goLimits = useMemo(() => openCodeGoLimitsOf(props.snapshot), [props.snapshot])
  const goWindows = useMemo(
    () =>
      goLimits
        ? resolveUsageWindowRows(usageAfterReset(goLimits, now), t, { showEmptyWindows: false })
        : [],
    [goLimits, now, t]
  )
  const hasLocalData = summary?.hasAnyOpenCodeData === true
  const hasQuota = goWindows.length > 0
  const showEmpty = !loading && !hasLocalData && !hasQuota

  return (
    <>
      <MobileHomeSectionHeading
        title={t('home.usage.openCodeTitle', 'OpenCode')}
        first={props.first}
      />
      <View style={homeListStyles.group}>
        <View style={styles.card}>
          <View style={styles.head}>
            <View style={styles.tile}>
              <MobileAgentIcon agentId="opencode" size={16} />
            </View>
            <View style={styles.headText}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {t('home.usage.openCodeTitle', 'OpenCode')}
              </Text>
              <Text style={styles.cardSubtitle} numberOfLines={1}>
                {t('home.usage.openCodeSource', 'Local OpenCode usage · last 30 days')}
              </Text>
            </View>
          </View>
          {hasQuota ? (
            <View style={styles.quota}>
              <Text style={styles.quotaLabel}>
                {t('home.usage.openCodeGoQuota', 'OpenCode Go quota')}
              </Text>
              {goWindows.map((windowRow) => (
                <MobileHomeUsageMeter
                  key={windowRow.key}
                  label={windowRow.label}
                  limits={goLimits}
                  usageWindow={windowRow.window}
                  fetching={goLimits?.status === 'fetching'}
                  wide={windowRow.wide}
                  now={now}
                  reducedMotion={reducedMotion}
                />
              ))}
            </View>
          ) : null}
          {hasLocalData && summary ? (
            <View style={styles.stats}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{formatTokens(summary.totalTokens)}</Text>
                <Text style={styles.statLabel}>{t('home.usage.openCodeTokens', 'Tokens')}</Text>
              </View>
              <View style={[styles.stat, styles.statDivided]}>
                <Text style={styles.statValue}>
                  {summary.estimatedCostUsd === null
                    ? '—'
                    : `$${summary.estimatedCostUsd.toFixed(2)}`}
                </Text>
                <Text style={styles.statLabel}>
                  {t('home.usage.openCodeCost', 'Estimated cost')}
                </Text>
              </View>
              <View style={[styles.stat, styles.statDivided]}>
                <Text style={styles.statValue}>{summary.sessions}</Text>
                <Text style={styles.statLabel}>{t('home.usage.openCodeSessions', 'Sessions')}</Text>
              </View>
            </View>
          ) : null}
          {showEmpty || failed ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {failed
                  ? t('home.usage.openCodeFailed', 'Could not read local OpenCode usage.')
                  : t('home.usage.openCodeEmpty', 'No local OpenCode usage yet.')}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={props.onOpenAgents}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              >
                <Text style={[styles.actionText, { color: colors.accentBlue }]}>
                  {t('home.usage.openCodeOpenAgents', 'Open agent settings')}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  card: { paddingVertical: 14, paddingHorizontal: spacing.lg, gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.translucentFill,
    alignItems: 'center',
    justifyContent: 'center'
  },
  headText: { flex: 1, minWidth: 0 },
  cardTitle: { fontSize: 16, lineHeight: 22, color: colors.textPrimary },
  cardSubtitle: { fontSize: 13, lineHeight: 17, color: colors.textSecondary, marginTop: 1 },
  quota: { marginTop: spacing.xs, gap: spacing.xxs },
  quotaLabel: { ...type.meta, color: colors.textMuted, fontWeight: '600' },
  stats: { flexDirection: 'row', marginTop: spacing.xs },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', gap: 1, paddingVertical: spacing.xs },
  statDivided: { borderLeftWidth: 1, borderLeftColor: colors.separator },
  statValue: {
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums']
  },
  statLabel: { ...type.meta, color: colors.textSecondary, textAlign: 'center' },
  empty: { marginTop: spacing.xs, gap: spacing.xs, alignItems: 'flex-start' },
  emptyText: { ...type.footnote, color: colors.textSecondary },
  action: { minHeight: 36, justifyContent: 'center' },
  actionText: { ...type.button },
  pressed: { opacity: 0.7 }
}))
