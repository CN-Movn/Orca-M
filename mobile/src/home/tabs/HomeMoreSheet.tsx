import { ChevronDown, ChevronUp, Lock } from 'lucide-react-native'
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
import {
  resolveTabNotificationDot,
  type NotificationDotSignal
} from '../../orcam/notification-dots'
import { isLocalOnlyMode } from '../../orcam/local-mode-config'
import { useLocalRuntimeSnapshot } from '../../orcam/local-runtime'
import { NotificationDot } from '../../orcam/ui/notification-dot'
import { OrcaMAppLogo, OrcaMIcon } from '../../orcam/ui/orcam-icon-adapter'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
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

type OpenItem = (id: HomeBarItemId | 'settings' | 'engine') => void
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

const DESTINATION_DESCRIPTIONS: Partial<Record<HomeBarItemId, string>> = {
  feed: '聚合当前需要你处理的事项与状态',
  bots: 'Bot 列表与协作群组',
  projects: '项目、仓库与工作树',
  agents: '会话、工作区与智能体',
  activity: '活动、异常情况与需要处理的事项',
  usage: '用量与账单、配额概览',
  automations: '定时任务、触发条件与运行历史',
  tasks: 'GitHub、GitLab、Linear 与 Jira',
  artifacts: 'HTML / Markdown 产物与本地导出',
  skills: '本机技能目录与 MCP 服务器'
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
  onAfterClose
}: SheetProps & { visible: boolean; onAfterClose: () => void }) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  // Keep badge updates and late availability replies from rebuilding gestures mid-drag.
  const [frozen, setFrozen] = useState<Pick<
    SheetProps,
    'badges' | 'signals' | 'showArtifacts'
  > | null>(null)
  const previewRef = useRef<PreviewHandle>(null)
  const preview = useCallback((next: readonly HomeDestinationId[] | null) => {
    previewRef.current?.show(next)
  }, [])
  return (
    <BottomDrawer
      visible={visible}
      onClose={onClose}
      onAfterClose={() => {
        setFrozen(null)
        onAfterClose()
      }}
      contentScrollable={false}
      dragContentToDismiss={false}
      footer={
        <PreviewTabBar
          ref={previewRef}
          order={order}
          active={active}
          bottomInset={bottomInset}
          badges={badges}
          signals={signals}
          onOpen={onOpen}
          onClose={onClose}
        />
      }
    >
      <View style={styles.shrink}>
        <SheetHeader
          title={t('home.tabs.more', '更多')}
          leading={
            isDefaultHomeTabOrder(order)
              ? undefined
              : {
                  label: t('home.more.resetOrder', '重置'),
                  onPress: () => saveOrder(HOME_DESTINATIONS)
                }
          }
          trailing={{ label: t('common.done', '完成'), onPress: onClose }}
        />
        <DestinationList
          order={order}
          active={active}
          badges={frozen?.badges ?? badges}
          signals={frozen?.signals ?? signals}
          showArtifacts={frozen?.showArtifacts ?? showArtifacts}
          onFreeze={setFrozen}
          onOpen={onOpen}
          onPreview={preview}
        />
      </View>
    </BottomDrawer>
  )
}

// Memoized: Home redraws as agents report, and a rerender during a drag can cancel it.
const DestinationList = memo(function DestinationList({
  order,
  active,
  badges,
  signals,
  showArtifacts,
  onOpen,
  onPreview,
  onFreeze
}: Pick<SheetProps, 'order' | 'active' | 'badges' | 'signals' | 'showArtifacts' | 'onOpen'> & {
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
  const entries = useMemo<Entry[]>(() => {
    return [
      ...listedDestination.slice(0, HOME_BAR_SLOTS),
      IN_MORE,
      ...listedDestination.slice(HOME_BAR_SLOTS)
    ]
  }, [listedDestination])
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
    const currentListed = listedDestination
    const moved = moveHomeDestination(currentListed, id, delta)
    saveOrder(withListedOrder(order, moved))
  }
  const row = (id: HomeBarItemId, locked = false) => {
    const Icon = HOME_TAB_ICONS[id]
    const badge = badges[id] ?? 0
    const signal: NotificationDotSignal =
      signals?.[id] ?? resolveTabNotificationDot(id, { needsYou: badge })
    const description = DESTINATION_DESCRIPTIONS[id]
    const listedIndex = id === 'feed' ? -1 : listedDestination.indexOf(id)
    const canMoveUp = !locked && listedIndex > 0
    const canMoveDown = !locked && listedIndex !== -1 && listedIndex < listedDestination.length - 1
    return (
      <ListRow
        key={id}
        title={labels[id]}
        subtitle={description}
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
        value={locked ? t('home.more.alwaysFirst', '始终在最前') : undefined}
        accessory={
          locked ? (
            <View style={styles.lock}>
              <Lock size={15} color={colors.textMuted} />
            </View>
          ) : (
            <View style={styles.moveButtons}>
              <MoveButton
                label={t('home.more.moveUp', '上移')}
                disabled={!canMoveUp}
                onPress={() => moveListed(id as HomeDestinationId, -1)}
                up
              />
              <MoveButton
                label={t('home.more.moveDown', '下移')}
                disabled={!canMoveDown}
                onPress={() => moveListed(id as HomeDestinationId, 1)}
              />
            </View>
          )
        }
        onPress={() => onOpen(id)}
      />
    )
  }
  const engineStatus =
    runtime.hostState.phase === 'error' || runtime.status === 'error'
      ? t('orcam.more.engineError', '启动失败')
      : runtime.hostConnectionState === 'connected'
        ? t('orcam.more.engineRunning', '运行中')
        : runtime.hostState.phase === 'ready'
          ? t('orcam.more.engineConnecting', '连接中')
          : runtime.hostState.phase === 'installing_runtime'
            ? t('orcam.more.engineInstalling', '安装运行时')
            : t('orcam.more.engineIdle', '未启动')
  const engineVersion = runtime.hostState.runtimeVersion
    ? `orcad ${runtime.hostState.runtimeVersion}`
    : 'orcad'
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
      <Text style={styles.explainer}>
        {t('home.more.reorderExplainer', '拖动或使用上下按钮调整顺序，前 3 项会显示在底栏。')}
      </Text>
      <ListGroup separatorInset={LIST_LEADING_INSET}>
        {row('feed', true)}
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
                  {t('home.more.inMore', '在“更多”中')}
                </Text>
              </View>
            ) : (
              row(entry)
            )
          }
        />
      </ListGroup>
      {localMode ? (
        <ListGroup>
          <ListRow
            title={t('orcam.more.engineTitle', '本机 Orca 引擎')}
            subtitle={`${engineVersion} · ${engineStatus}`}
            leading={<OrcaMAppLogo size={30} />}
            navigates
            onPress={() => onOpen('engine')}
          />
        </ListGroup>
      ) : null}
      <ListGroup>
        <ListRow
          title={t('home.more.settings', '设置')}
          subtitle={
            localMode
              ? t('orcam.more.settingsSubtitle', '全量对齐 Orca 桌面端 20 项设置 · 实时搜索')
              : undefined
          }
          leading={<OrcaMIcon name="settings" size={22} color={colors.textPrimary} />}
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
  const Icon = up ? ChevronUp : ChevronDown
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
      <Icon size={16} color={colors.textSecondary} strokeWidth={2.2} />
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
  onOpen,
  onClose
}: Pick<
  SheetProps,
  'order' | 'active' | 'bottomInset' | 'badges' | 'signals' | 'onOpen' | 'onClose'
> & {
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
      moreOpen
      onSelect={onOpen}
      onMore={onClose}
    />
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  shrink: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  explainer: { ...type.sectionHeader, color: colors.textSecondary, textAlign: 'center' },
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
    backgroundColor: colors.sheetSurface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xsm
  },
  splitLabel: { ...type.sectionHeader, color: colors.textSecondary }
}))
