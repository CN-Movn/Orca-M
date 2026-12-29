import { MessageCircle, Workflow } from 'lucide-react-native'
import { memo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { AgentSpinner } from '../../agents/presentation/AgentSpinner'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing, type } from '../../theme/mobile-theme'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { agentStateLabel } from '../../worktree/agent-lineage/agent-row-display'
import { LineageRail } from '../list-style/LineageRail'
import type { BotChildSession } from './bot-child-sessions'
import { BOT_RAIL_CENTER } from './MobileHomeBotListRow'

function spinnerFor(session: BotChildSession): {
  status: 'working' | 'monitoring' | 'permission' | 'failed' | 'done' | 'inactive' | 'unconfirmed'
  workingMode?: 'monitoring'
} {
  if (session.group === 'needs-you') {
    return { status: 'permission' }
  }
  if (session.dotState === 'monitoring' || session.dotState === 'working') {
    return {
      status: session.dotState === 'monitoring' ? 'monitoring' : 'working',
      ...(session.dotState === 'monitoring' ? { workingMode: 'monitoring' as const } : {})
    }
  }
  if (session.group === 'working') {
    return { status: 'working' }
  }
  if (session.group === 'failed') {
    return { status: 'failed' }
  }
  if (session.group === 'done') {
    return { status: 'done' }
  }
  if (session.dotState === 'unconfirmed' || session.dotState === 'unverifiable') {
    return { status: 'unconfirmed' }
  }
  return { status: 'inactive' }
}

/** One conversation under a bot: its Home Chat, a sub-chat, or a dispatched worker workspace. */
export const BotChildSessionRow = memo(function BotChildSessionRow(props: {
  session: BotChildSession
  last: boolean
  onPress: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { session } = props
  const glyph = spinnerFor(session)
  const stateWord = session.dotState ? agentStateLabel(session.dotState, t) : null
  const title = session.kind === 'main' ? t('bots.botsTab.mainChat', 'Main chat') : session.title
  const subtitleParts = [
    session.kind === 'main' ? session.title : null,
    session.kind !== 'main' && session.branch ? session.branch : null,
    stateWord
  ].filter(Boolean)
  const subtitle = subtitleParts.join(' · ')
  return (
    <View style={styles.cell}>
      <LineageRail depth={1} fades={props.last} center={BOT_RAIL_CENTER} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          title,
          subtitle,
          session.unread ? t('bots.chats.unread', 'Unread') : null
        ]
          .filter(Boolean)
          .join(', ')}
        onPress={props.onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.leading}>
          <AgentSpinner
            status={glyph.status}
            {...(glyph.workingMode ? { workingMode: glyph.workingMode } : {})}
          />
        </View>
        <View style={styles.text}>
          <View style={styles.titleLine}>
            {session.agentType ? (
              <MobileAgentIcon agentId={session.agentType} size={14} />
            ) : session.kind === 'main' ? (
              <MessageCircle size={14} color={colors.textMuted} />
            ) : (
              <Workflow size={14} color={colors.textMuted} />
            )}
            <Text style={[styles.title, session.unread && styles.strong]} numberOfLines={1}>
              {title}
            </Text>
            {session.unread ? (
              <View
                style={styles.unreadDot}
                accessibilityLabel={t('bots.chats.unread', 'Unread')}
              />
            ) : null}
          </View>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </View>
  )
})

const stylesSheet = themedStyleSheet((colors) => ({
  cell: { position: 'relative', backgroundColor: colors.groupedPage },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg + spacing.md + 18,
    paddingRight: spacing.lg,
    paddingVertical: spacing.xs,
    minHeight: 44
  },
  pressed: { backgroundColor: colors.translucentFill },
  leading: { width: 18, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { ...type.rowSubtitle, color: colors.textPrimary, flexShrink: 1 },
  strong: { fontWeight: '600' },
  subtitle: { ...type.meta, color: colors.textMuted, marginTop: 1 },
  unreadDot: { width: 7, height: 7, borderRadius: 999, backgroundColor: colors.accentBlue }
}))
