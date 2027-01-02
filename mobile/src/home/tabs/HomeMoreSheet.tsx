import { Megaphone } from 'lucide-react-native'
import { memo, useCallback, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import Animated, {
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue
} from 'react-native-reanimated'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { LIST_LEADING_INSET, ListGroup, ListRow } from '../../components/list/ListGroup'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { DragReorderList } from '../../components/reorder/DragReorderList'
import { setDragReorderScrollEnabled } from '../../components/reorder/drag-reorder-scroll-lock'
import { translate } from '../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { isLocalOnlyMode } from '../../orcam/local-mode-config'
import {
  resolveTabNotificationDot,
  type NotificationDotSignal
} from '../../orcam/notification-dots'
import { useLocalRuntimeSnapshot } from '../../orcam/local-runtime'
import { NotificationDot } from '../../orcam/ui/notification-dot'
import { OrcaMAppLogo, OrcaMIcon } from '../../orcam/ui/orcam-icon-adapter'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { ANNOUNCEMENTS } from '../../whats-new/announcements'
import { HOME_TAB_ICONS } from './home-tab-icons'
import {
  HOME_BAR_SLOTS,
  HOME_DESTINATIONS,
  isDefaultHomeTabOrder,
  moveHomeDestination,
  setHomeTabOrder,
  withListedOrder,
  type HomeDestinationId
} from './home-tab-order'
import type { HomeBarItemId, HomeTabId } from './home-tabs'
import {
  MobileHomeTabBar,
  useHomeTabLabels,
  type HomeTabBadges,
  type HomeTabSignals
} from './MobileHomeTabBar'

// The row that splits the list: what sits above it has a slot in the bar.
const IN_MORE = 'in-more'
type Entry = HomeDestinationId | typeof IN_MORE

const entryKey = (entry: Entry) => entry
const isDestinationEntry = (entry: Entry): entry is HomeDestinationId => entry !== IN_MORE

function saveOrder(order: readonly HomeDestinationId[]) {
  setHomeTabOrder(order, () => {
    Alert.alert(
      translate('home.more.saveFailed', 'Could not save tab order. Previous order restored.')
    )
  })
}

type OpenItem = (id: HomeBarItemId | 'settings' | 'engine' | 'whatsNew') => void
type SheetProps = {
  order: readonly HomeDestinationId[]
  active: HomeTabId
  bottomInset: number
  badges: HomeTabBadges
  signals?: HomeTabSignals
  /** Artifacts is listed only while a computer offers it or it holds a slot in the bar. */
  showArtifacts: boolean
  onOpen: OpenItem
  onClose: () => void
}

/** Every destination in the owner's order: tap one to open it, drag or move it to reorder. */
export function HomeMoreSheet({
  visible,
  order,
  active,
  bottomInset,
  badges,
  signals,
  showArtifacts,
  onOpen,
  onClose,
  onAfterClose,
  onRailPreview
}: SheetProps & {
  visible: boolean
  onAfterClose: () => void
  /** Set while Home's tabs stand in the side strip, in view beside the sheet: they follow the drag there. */
  onRailPreview: ((order: readonly HomeDestinationId[] | null) => void) | null
}) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const [editing, setEditing] = useState(false)
  // Keep badge updates and late availability replies from rebuilding gestures mid-drag.
  const [frozen, setFrozen] = useState<Pick<
    SheetProps,
    'badges' | 'signals' | 'showArtifacts'
  > | null>(null)
  // Settled as the sheet starts to rise: a later answer would move the rows, so it waits for the next time.
  const [listsArtifacts, setListsArtifacts] = useState<boolean | null>(null)
  if (visible && listsArtifacts === null) {
    setListsArtifacts(showArtifacts)
  }
  const previewRef = useRef<PreviewHandle>(null)
  const previewBelow = useCallback((next: readonly HomeDestinationId[] | null) => {
    previewRef.current?.show(next)
  }, [])
  return (
    <BottomDrawer
      visible={visible}
      onClose={onClose}
      onAfterClose={() => {
        setFrozen(null)
        setEditing(false)
        setListsArtifacts(null)
        onAfterClose()
      }}
      contentScrollable={false}
      dragContentToDismiss={false}
      footer={
        onRailPreview ? undefined : (
          <PreviewTabBar
            ref={previewRef}
            order={order}
            active={active}
            bottomInset={bottomInset}
            badges={frozen?.badges ?? badges}
            signals={frozen?.signals ?? signals}
            moreOpen={visible}
            onOpen={onOpen}
            onClose={onClose}
          />
        )
      }
    >
      <View style={styles.shrink}>
        <SheetHeader
          title={t('home.tabs.more', 'More')}
          leading={
            editing && !isDefaultHomeTabOrder(order)
              ? {
                  label: t('home.more.resetOrder', 'Reset'),
                  onPress: () => saveOrder(HOME_DESTINATIONS)
                }
              : undefined
          }
          trailing={
            editing
              ? { label: t('common.done', 'Done'), onPress: () => setEditing(false) }
              : { label: t('home.more.edit', 'Edit'), onPress: () => setEditing(true) }
          }
        />
        <DestinationList
          order={order}
          active={active}
          editing={editing}
          badges={frozen?.badges ?? badges}
          signals={frozen?.signals ?? signals}
          showArtifacts={listsArtifacts ?? showArtifacts}
          onFreeze={setFrozen}
          onOpen={onOpen}
          onPreview={onRailPreview ?? previewBelow}
        />
      </View>
    </BottomDrawer>
  )
}

// Memoized: Home redraws as agents report, and a rerender during a drag can cancel it.
const DestinationList = memo(function DestinationList({
  order,
  active,
  editing,
  badges,
  signals,
  showArtifacts,
  onOpen,
  onPreview,
  onFreeze
}: Pick<SheetProps, 'order' | 'active' | 'badges' | 'signals' | 'showArtifacts' | 'onOpen'> & {
  editing: boolean
  onFreeze: (snapshot: Pick<SheetProps, 'badges' | 'signals' | 'showArtifacts'> | null) => void
  onPreview: (order: readonly HomeDestinationId[] | null) => void
}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const labels = useHomeTabLabels()
  const localMode = isLocalOnlyMode()
  const runtime = useLocalRuntimeSnapshot()
  const scrollRef = useAnimatedRef<Animated.ScrollView>()
  const scrollOffsetY = useSharedValue(0)
  const scrollContentHeight = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollOffsetY.value = event.contentOffset.y
  })
  const listedDestination = useMemo(
    () => order.filter((id) => id !== 'artifacts' || showArtifacts),
    [order, showArtifacts]
  )
  const entries = useMemo<Entry[]>(
    () => [
      ...listedDestination.slice(0, HOME_BAR_SLOTS),
      IN_MORE,
      ...listedDestination.slice(HOME_BAR_SLOTS)
    ],
    [listedDestination]
  )
  const orderOf = (keys: readonly string[]) => {
    const byKey = new Map<string, Entry>(entries.map((entry) => [entry, entry]))
    const listed = keys.flatMap((key) => byKey.get(key) ?? []).filter(isDestinationEntry)
    return withListedOrder(order, listed)
  }
  const onDragActiveChange = useCallback(
    (dragging: boolean) => {
      onFreeze(dragging ? { badges, signals, showArtifacts } : null)
      setDragReorderScrollEnabled(scrollRef, !dragging)
      if (!dragging) {
        onPreview(null)
      }
    },
    [scrollRef, onPreview, onFreeze, badges, signals, showArtifacts]
  )
  const moveListed = (id: HomeDestinationId, delta: number) => {
    const moved = moveHomeDestination(listedDestination, id, delta)
    saveOrder(withListedOrder(order, moved))
  }
  const row = (id: HomeBarItemId, locked = false) => {
    const Icon = HOME_TAB_ICONS[id]
    const badge = badges[id] ?? 0
    const signal: NotificationDotSignal =
      signals?.[id] ?? resolveTabNotificationDot(id, { needsYou: badge })
    const listedIndex = id === 'feed' ? -1 : listedDestination.indexOf(id)
    const canMoveUp = !locked && listedIndex > 0
    const canMoveDown = !locked && listedIndex !== -1 && listedIndex < listedDestination.length - 1
    return (
      <ListRow
        key={id}
        title={labels[id]}
        navigates={!editing}
        leading={
          <View style={styles.leadingWrap}>
            <Icon size={22} color={colors.textPrimary} active={id === active} />
            {signal !== 'none' ? (
              <View style={styles.dotAnchor}>
                <NotificationDot signal={signal} size={8} ringColor={colors.sheetGroup} />
              </View>
            ) : null}
          </View>
        }
        value={editing && locked ? t('home.more.alwaysFirst', 'Always first') : undefined}
        accessory={
          editing ? (
            locked ? (
              <View style={styles.lock}>
                <OrcaMIcon name="lock" size={15} color={colors.textMuted} />
              </View>
            ) : (
              <View style={styles.moveButtons}>
                <MoveButton
                  label={t('home.more.moveUp', 'Move up')}
                  disabled={!canMoveUp}
                  onPress={() => moveListed(id as HomeDestinationId, -1)}
                  up
                />
                <MoveButton
                  label={t('home.more.moveDown', 'Move down')}
                  disabled={!canMoveDown}
                  onPress={() => moveListed(id as HomeDestinationId, 1)}
                />
              </View>
            )
          ) : undefined
        }
        onPress={() => onOpen(id)}
      />
    )
  }
  const listedRows = entries.map((entry) =>
    entry === IN_MORE ? (
      <View key={IN_MORE} style={styles.split}>
        <Text style={styles.splitLabel} accessibilityRole="header">
          {t('home.more.inMore', 'In More')}
        </Text>
      </View>
    ) : (
      row(entry)
    )
  )
  const engineStatus =
    runtime.hostState.phase === 'error' || runtime.status === 'error'
      ? t('orcam.more.engineError', 'Startup failed')
      : runtime.hostConnectionState === 'connected'
        ? t('orcam.more.engineRunning', 'Running')
        : runtime.hostState.phase === 'ready'
          ? t('orcam.more.engineConnecting', 'Connecting')
          : runtime.hostState.phase === 'installing_runtime'
            ? t('orcam.more.engineInstalling', 'Installing runtime')
            : t('orcam.more.engineIdle', 'Stopped')
  return (
    <Animated.ScrollView
      ref={scrollRef}
      style={styles.shrink}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onContentSizeChange={(_width, height) => {
        scrollContentHeight.value = height
      }}
    >
      <ListGroup separatorInset={LIST_LEADING_INSET} style={styles.groups}>
        <View style={styles.fixedRow}>{row('feed', true)}</View>
        {editing ? (
          <DragReorderList
            items={entries}
            itemKey={entryKey}
            canMove={isDestinationEntry}
            fixedRowsHoldSlots
            separatorInset={LIST_LEADING_INSET}
            scrollRef={scrollRef}
            scrollOffsetY={scrollOffsetY}
            scrollContentHeight={scrollContentHeight}
            onDragActiveChange={onDragActiveChange}
            onDragOrderChange={(keys) => onPreview(orderOf(keys))}
            onReorder={(keys) => saveOrder(orderOf(keys))}
            renderRow={(entry) =>
              entry === IN_MORE ? (
                <View style={styles.split}>
                  <Text style={styles.splitLabel} accessibilityRole="header">
                    {t('home.more.inMore', 'In More')}
                  </Text>
                </View>
              ) : (
                row(entry)
              )
            }
          />
        ) : (
          listedRows
        )}
      </ListGroup>
      {localMode ? (
        <ListGroup>
          <ListRow
            title={t('orcam.more.engineTitle', 'Local Orca engine')}
            value={engineStatus}
            leading={<OrcaMAppLogo size={30} />}
            navigates
            onPress={() => onOpen('engine')}
          />
        </ListGroup>
      ) : null}
      <ListGroup>
        {!localMode && ANNOUNCEMENTS.length > 0 ? (
          <ListRow
            title={t('whatsNew.title', 'What’s new')}
            leading={<Megaphone size={22} color={colors.textPrimary} strokeWidth={1.5} />}
            navigates
            onPress={() => onOpen('whatsNew')}
          />
        ) : null}
        <ListRow
          title={t('home.more.settings', 'Settings')}
          leading={<OrcaMIcon name="general" size={22} color={colors.textPrimary} />}
          navigates
          onPress={() => onOpen('settings')}
        />
      </ListGroup>
    </Animated.ScrollView>
  )
})

function MoveButton({
  label,
  disabled,
  onPress,
  up = false
}: {
  label: string
  disabled: boolean
  onPress: () => void
  up?: boolean
}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.moveButton,
        disabled && styles.moveButtonDisabled,
        pressed && styles.moveButtonPressed
      ]}
    >
      <OrcaMIcon name={up ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
    </Pressable>
  )
}

type PreviewHandle = { show: (order: readonly HomeDestinationId[] | null) => void }

/** The bar drawn where Home's own sits under the sheet, following a row as it is dragged. */
function PreviewTabBar({
  ref,
  order,
  active,
  bottomInset,
  badges,
  signals,
  moreOpen,
  onOpen,
  onClose
}: Pick<
  SheetProps,
  'order' | 'active' | 'bottomInset' | 'badges' | 'signals' | 'onOpen' | 'onClose'
> & {
  moreOpen: boolean
  ref: Ref<PreviewHandle>
}) {
  const [dragged, setDragged] = useState<readonly HomeDestinationId[] | null>(null)
  useImperativeHandle(ref, () => ({ show: setDragged }), [])
  return (
    <MobileHomeTabBar
      order={dragged ?? order}
      active={active}
      bottomInset={bottomInset}
      badges={badges}
      signals={signals}
      moreOpen={moreOpen}
      onSelect={onOpen}
      onMore={onClose}
    />
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  shrink: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  content: { gap: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.lg },
  // The sheet shows through between the two groups; each row brings its own surface.
  groups: { backgroundColor: 'transparent' },
  // Reaches a point under the hairline and the row below, so no sheet shows between them.
  fixedRow: { backgroundColor: colors.sheetGroup, paddingBottom: 1, marginBottom: -1 },
  // Lines up with the grips below it.
  lock: { width: 18, alignItems: 'center' },
  leadingWrap: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  dotAnchor: { position: 'absolute', top: -4, right: -5 },
  moveButtons: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  moveButton: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center'
  },
  moveButtonDisabled: { opacity: 0.28 },
  moveButtonPressed: { backgroundColor: colors.translucentFill },
  split: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xsm
  },
  splitLabel: { ...type.sectionHeader, color: colors.textSecondary }
}))
