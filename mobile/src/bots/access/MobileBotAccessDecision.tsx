// The desktop's "Give access" confirm on the phone: who would get access and where, the warning in its
// tone, and what they would reach. As a bottom ConfirmModal over the page that asked; Back leaves the
// request waiting.
import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Laptop, Mail, ShieldAlert, ShieldOff, type LucideIcon } from 'lucide-react-native'
import type { ConnectorAccessRequest } from '../../../../src/shared/connector-bot-access-contract'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import {
  LIST_LEADING_INSET,
  ListGroup,
  ListRow,
  SectionHeader
} from '../../components/list/ListGroup'
import { ConfirmModal } from '../../components/sheets/ConfirmModal'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import type { BotPanelOpen } from '../panel/MobileBotPanel'
import {
  accessDecisionCopy,
  accessRequestExpiredLine,
  accessRequestGrant,
  phoneAccessHost,
  type AccessDecisionRow,
  type PhoneAccessBot,
  type PhoneAccessGrant
} from './bot-access-request-copy'
import { readConnectionStatusProbe } from '../../transport/connection/runtime-status-probe'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { BotAccessRequests } from './use-bot-access-requests'
import { MobileConnectorSourceIcon } from '../connectors/MobileConnectorSourceIcon'
import { mobileBotAccessCopy } from './mobile-bot-access-copy'
import { SettingsNote } from '../../settings/settings-screen-frame'

const ROW_ICONS: Partial<Record<AccessDecisionRow['kind'], LucideIcon>> = {
  computer: Laptop,
  'no-approvals': ShieldOff,
  'may-skip-approvals': ShieldAlert,
  approves: ShieldAlert,
  google: Mail
}

function RowIcon({ row }: { row: AccessDecisionRow }) {
  const colors = useMobileColors()
  if (row.connector) {
    return <MobileConnectorSourceIcon source={row.connector} size={16} />
  }
  const Icon = ROW_ICONS[row.kind] ?? ShieldAlert
  return (
    <Icon size={17} strokeWidth={2} color={row.warn ? colors.statusRed : colors.textSecondary} />
  )
}

export function MobileBotAccessDecisionModal({
  visible,
  grant,
  bot,
  busy = false,
  onGrant,
  onDecline,
  onClose,
  footerDetails
}: {
  visible: boolean
  grant: PhoneAccessGrant
  bot: PhoneAccessBot
  busy?: boolean
  onGrant: () => void
  /** Decline in place of Cancel, where nothing else beside the confirm declines. */
  onDecline?: () => void
  onClose: () => void
  footerDetails?: ReactNode
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const copy = accessDecisionCopy(grant, bot, t, intlLocaleFor(useMobileUiLocale()))
  const tone = copy.tone === 'high' ? colors.statusRed : colors.statusAmber
  return (
    <ConfirmModal
      visible={visible}
      dismissible={!busy}
      media={
        <View style={styles.tile}>
          <View style={[styles.tileWash, { backgroundColor: tone }]} />
          <ShieldAlert size={24} strokeWidth={2} color={tone} />
        </View>
      }
      title={copy.title}
      message={copy.who}
      details={
        <>
          <Text style={styles.warning}>{copy.warning}</Text>
          <SectionHeader title={copy.whatTheyCanDo} first />
          <ListGroup separatorInset={LIST_LEADING_INSET}>
            {copy.rows.map((row) => (
              <ListRow key={row.kind} title={row.text} wrapTitle leading={<RowIcon row={row} />} />
            ))}
          </ListGroup>
          {copy.scope ? <SettingsNote>{copy.scope}</SettingsNote> : null}
          <SettingsNote>{mobileBotAccessCopy(t, 'removeAnyTime')}</SettingsNote>
          {footerDetails}
        </>
      }
      {...(onDecline
        ? { cancelLabel: mobileBotAccessCopy(t, 'decline'), onCancelPress: onDecline }
        : {})}
      confirmLabel={mobileBotAccessCopy(t, 'confirm')}
      destructive
      confirmInSheet={{ ready: !busy, busy }}
      onConfirm={onGrant}
      onCancel={onClose}
    />
  )
}

/** The decision as a bottom sheet over the page that asked; `review` opens it on a request. */
export function useBotAccessDecisionPage(
  {
    accessRequests: access,
    client,
    open,
    pager
  }: {
    accessRequests: BotAccessRequests | null
    client: RpcClient | null
    /** What the Items page opened on: an access request, from its push, opens here once read. */
    open: BotPanelOpen
    pager: { page: string | null; open: (page: 'access') => void; close: () => void }
  },
  bot: Omit<PhoneAccessBot, 'accessHost'>,
  _showToast: (message: string) => void
): { review: (request: ConnectorAccessRequest) => void; page: ReactNode; overlay: ReactNode } {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const [review, setReview] = useState<{ request: ConnectorAccessRequest; opens: number } | null>(
    null
  )
  const reviewing = review?.request ?? null
  const start = (request: ConnectorAccessRequest) =>
    setReview((current) => ({ request, opens: (current?.opens ?? 0) + 1 }))
  // An access open waits for a read that landed after it, so a request newer than the last read is found.
  const [asked, setAsked] = useState<{ open: BotPanelOpen; after: number } | null>(null)
  // The open whose request was gone by the time its read landed.
  const [missing, setMissing] = useState<BotPanelOpen | null>(null)
  if ('access' in open && asked?.open !== open) {
    setAsked({ open, after: access?.reads ?? 0 })
  } else if (asked && asked.open !== open) {
    // Closed or moved on before its read landed: a later open isn't this push's.
    setAsked(null)
  } else if (asked && 'access' in asked.open && access && access.reads > asked.after) {
    const id = asked.open.access
    setAsked({ open: asked.open, after: Number.POSITIVE_INFINITY })
    const request = access.requests.find((entry) => entry.requestId === id)
    if (request) {
      start(request)
    } else {
      setMissing(asked.open)
    }
  }
  useEffect(() => {
    if (missing && !('only' in missing && missing.only)) {
      _showToast(accessRequestExpiredLine(t))
    }
  }, [missing, _showToast, t])
  const direct = 'access' in open && open.only
  const { page: pagerPage, close: closePage } = pager
  const dismiss = () => {
    if (direct) {
      closePage()
    } else {
      setReview(null)
    }
  }
  // Answered elsewhere, or no longer read: nothing is left to decide.
  const gone =
    reviewing !== null &&
    !access?.requests.some((request) => request.requestId === reviewing.requestId)
  useEffect(() => {
    if (!gone) {
      return
    }
    if (direct && pagerPage === 'access') {
      closePage()
    } else if (!direct) {
      setReview(null)
    }
  }, [gone, direct, pagerPage, closePage])
  const answer = (decision: 'granted' | 'declined') => {
    if (!reviewing || !access || access.deciding) {
      return
    }
    const request = reviewing
    void access.decide(request, decision).finally(() => {
      if (direct) {
        closePage()
      } else {
        setReview((current) => (current?.request === request ? null : current))
      }
    })
  }
  const page = direct ? (
    <View style={styles.page}>
      <SheetHeader title="" onBack={{ label: t('common.back', 'Back'), onPress: dismiss }} />
      {!reviewing ? (
        <MobileStateView
          loading={!missing && !access?.readFailed}
          title={
            missing
              ? accessRequestExpiredLine(t)
              : access?.readFailed
                ? t('bots.settings.readFailed', 'Couldn’t load')
                : t('session.routeScreen.openingItem', 'Opening item')
          }
        />
      ) : null}
    </View>
  ) : null
  const overlay =
    reviewing && access ? (
      <MobileBotAccessDecisionModal
        visible
        grant={accessRequestGrant(reviewing)}
        bot={{
          ...bot,
          accessHost: phoneAccessHost(client ? readConnectionStatusProbe(client) : undefined)
        }}
        busy={access.deciding}
        onGrant={() => answer('granted')}
        onDecline={() => answer('declined')}
        onClose={dismiss}
      />
    ) : null
  return { review: start, page, overlay }
}

const stylesSheet = themedStyleSheet((colors) => ({
  page: { flex: 1, backgroundColor: colors.sheetSurface },
  tile: {
    width: 48,
    height: 48,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  tileWash: { ...StyleSheet.absoluteFill, opacity: 0.16 },
  warning: {
    ...type.emptyBody,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.md
  }
}))
