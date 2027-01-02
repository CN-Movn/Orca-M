import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import { LocalArtifacts } from '../../artifacts/LocalArtifacts'
import { useArtifactLibraryFrame } from '../../artifacts/artifact-library-frame'
import { useArtifactHosts, type ArtifactOffer } from '../../artifacts/use-artifact-hosts'
import { PickerModal } from '../../components/sheets/PickerModal'
import type { HostProfile } from '../../host-catalog/host-profile'
import { useConnectedHostPicker } from '../../host-catalog/selection/use-connected-host-picker'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SideRail, useSideRailStrip } from '../../layout/side-rail'
import { useRouteHandoff } from '../../navigation/route-handoff'
import { isLocalOnlyMode } from '../../orcam/local-mode-config'
import {
  resolveTabNotificationDot,
  type NotificationDotSignal
} from '../../orcam/notification-dots'
import { useOpenMobileTasks } from '../../tasks/use-open-mobile-tasks'
import { noteHomeTouched } from '../../whats-new/use-launch-announcement'
import { WhatsNewSheet } from '../../whats-new/WhatsNewSheet'
import { lastVisitedHostId } from '../../worktree/navigation/last-visited-worktree-by-host'
import { HOME_BAR_SLOTS, useHomeTabOrder, type HomeDestinationId } from './home-tab-order'
import type { HomeBarItemId, HomeTabId } from './home-tabs'
import { HomeMoreSheet } from './HomeMoreSheet'
import {
  HOME_RAIL_MIN_HEIGHT,
  MobileHomeTabBar,
  type HomeTabBadges,
  type HomeTabSignals
} from './MobileHomeTabBar'

type DeferredMoreItem =
  | 'tasks'
  | 'settings'
  | 'artifacts'
  | 'skills'
  | 'projects'
  | 'engine'
  | 'whatsNew'

/** Home's tab bar, its More sheet, and what each destination opens. */
export function MobileHomeNavigation(props: {
  focused: boolean
  active: HomeTabId
  bottomInset: number
  agentsBadge: number
  botsBadge: number
  activityBadge: number
  /** Errors, broken connections or failed local runtime. */
  problemCount?: number
  connectedHosts: HostProfile[]
  onSelect: (tab: HomeTabId) => void
}) {
  const { agentsBadge, botsBadge, activityBadge, connectedHosts, onSelect } = props
  const problemCount = props.problemCount ?? 0
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  const order = useHomeTabOrder()
  const [moreOpen, setMoreOpen] = useState(false)
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const [localLibrary, setLocalLibrary] = useState(false)
  const afterMore = useRef<{
    id: DeferredMoreItem
    hostIds: string
    offer: ArtifactOffer
  } | null>(null)
  const openTasks = useOpenMobileTasks()
  const tasksPicker = useConnectedHostPicker(connectedHosts)
  const artifactsInBar = order.indexOf('artifacts') < HOME_BAR_SLOTS
  const navigationRequest = useRef(0)
  const local = isLocalOnlyMode()
  // Asked before More opens, so the sheet opens at its full height; in the bar, the row needs no answer.
  const artifacts = useArtifactHosts(
    local ? [] : connectedHosts,
    props.focused && (moreOpen || !artifactsInBar)
  )
  const currentOffer = useRef(artifacts.offer)
  useLayoutEffect(() => {
    currentOffer.current = artifacts.offer
  }, [artifacts.offer])
  const artifactPicker = useConnectedHostPicker(connectedHosts)
  const library = useArtifactLibraryFrame()
  const badges = useMemo<HomeTabBadges>(
    () => ({ agents: agentsBadge, bots: botsBadge, activity: activityBadge }),
    [agentsBadge, botsBadge, activityBadge]
  )
  const signals = useMemo<HomeTabSignals>(() => {
    const signal = (
      tab: HomeBarItemId,
      input: Parameters<typeof resolveTabNotificationDot>[1]
    ): NotificationDotSignal => resolveTabNotificationDot(tab, input)
    return {
      feed: signal('feed', { problems: problemCount }),
      bots: signal('bots', {
        problems: problemCount,
        needsYou: botsBadge,
        seen: props.active === 'bots'
      }),
      agents: signal('agents', {
        problems: problemCount,
        needsYou: agentsBadge,
        seen: props.active === 'agents'
      }),
      activity: signal('activity', {
        problems: problemCount,
        needsYou: activityBadge,
        seen: props.active === 'activity'
      }),
      // Projects and More never draw a dot.
      projects: 'none'
    }
  }, [agentsBadge, activityBadge, botsBadge, problemCount, props.active])

  const showArtifacts = (offer: ArtifactOffer) => {
    const unavailable = () => {
      Alert.alert(
        t('home.more.artifactsNeedsComputer', 'Connect a computer with Artifacts to see them')
      )
    }
    if (!offer.allCurrent()) {
      Alert.alert(t('home.more.hostsChanged', 'Connected computers changed. Try again.'))
    } else if (offer.hosts.length === 0) {
      unavailable()
    } else {
      artifactPicker.pickHost((id) => {
        const host = offer.hosts.find((offered) => offered.id === id)
        if (host && offer.isCurrent(id)) {
          library.open(host)
        } else {
          unavailable()
        }
      }, offer.hosts)
    }
  }

  // Ignore a late reply after navigation or a connection change.
  const hostIds = useMemo(
    () => JSON.stringify(connectedHosts.map((host) => host.id)),
    [connectedHosts]
  )
  useLayoutEffect(
    () => () => {
      navigationRequest.current++
    },
    [props.focused, props.active, hostIds]
  )

  const open = (id: HomeBarItemId | 'settings' | 'engine' | 'whatsNew') => {
    // In a side strip the bar sits outside Home's own touches.
    noteHomeTouched()
    const request = ++navigationRequest.current
    if (id === 'settings') {
      router.push('/settings')
    } else if (id === 'engine') {
      router.push('/host-settings')
    } else if (id === 'skills') {
      router.push('/orcam-skills')
    } else if (id === 'whatsNew') {
      setWhatsNewOpen(true)
    } else if (id === 'tasks') {
      if (connectedHosts.length === 0) {
        Alert.alert(t('home.more.tasksNeedsComputer', 'Connect a computer to see its tasks'))
      } else {
        // The computer last used, else ask; the others' tasks are in their own page's menu.
        void lastVisitedHostId().then((lastId) => {
          if (request !== navigationRequest.current) {
            return
          }
          const last = connectedHosts.find((host) => host.id === lastId)
          tasksPicker.pickHost(openTasks, last ? [last] : connectedHosts)
        })
      }
    } else if (id === 'artifacts') {
      if (local) {
        setLocalLibrary(true)
      } else if (artifactsInBar) {
        void artifacts.refresh().then((offer) => {
          if (request === navigationRequest.current) {
            showArtifacts(offer)
          }
        })
      } else if (currentOffer.current.hosts.length > 0) {
        showArtifacts(currentOffer.current)
      } else {
        void artifacts.refresh().then((offer) => {
          if (request === navigationRequest.current) {
            showArtifacts(offer)
          }
        })
      }
    } else {
      onSelect(id)
    }
  }

  const openFromMore = useCallback(
    (id: HomeBarItemId | 'settings' | 'engine' | 'whatsNew') => {
      if (
        id === 'settings' ||
        id === 'whatsNew' ||
        id === 'tasks' ||
        id === 'artifacts' ||
        id === 'skills' ||
        id === 'engine'
      ) {
        // A picker, alert or screen follows, and iOS can't present it over the sheet.
        afterMore.current = { id, hostIds, offer: currentOffer.current }
      } else {
        onSelect(id)
      }
      setMoreOpen(false)
    },
    [onSelect, hostIds]
  )
  const closeMore = useCallback(() => setMoreOpen(false), [])
  const closeWhatsNew = useCallback(() => setWhatsNewOpen(false), [])
  // The bar's selection handler stays one identity: per-render `open` logic is read through a ref.
  const openRef = useRef(open)
  useLayoutEffect(() => {
    openRef.current = open
  })
  const selectFromBar = useCallback((id: HomeBarItemId) => openRef.current(id), [])
  const refreshArtifacts = artifacts.refresh
  const openMore = useCallback(() => {
    noteHomeTouched()
    navigationRequest.current++
    if (!local) {
      void refreshArtifacts()
    }
    setMoreOpen(true)
  }, [local, refreshArtifacts])
  const onRail = (useSideRailStrip()?.height ?? 0) >= HOME_RAIL_MIN_HEIGHT
  const [previewed, setPreviewed] = useState<readonly HomeDestinationId[] | null>(null)
  const bar = (
    <MobileHomeTabBar
      order={(onRail ? previewed : null) ?? order}
      active={props.active}
      bottomInset={props.bottomInset}
      badges={badges}
      signals={signals}
      moreOpen={moreOpen}
      onSelect={selectFromBar}
      onMore={openMore}
      rail={onRail}
    />
  )
  // The app's one strip outlives its screens, so a covered Home gives it up; a page's leaves with the page.
  const shownOnRail = onRail && (props.focused || Platform.OS === 'web')

  return (
    <>
      {shownOnRail ? <SideRail>{bar}</SideRail> : null}
      {onRail ? <View style={{ height: props.bottomInset }} /> : bar}
      <HomeMoreSheet
        visible={moreOpen}
        order={order}
        active={props.active}
        bottomInset={props.bottomInset}
        badges={badges}
        signals={signals}
        showArtifacts={local || artifactsInBar || artifacts.listed}
        onRailPreview={onRail ? setPreviewed : null}
        onOpen={openFromMore}
        onClose={closeMore}
        onAfterClose={() => {
          const next = afterMore.current
          afterMore.current = null
          setPreviewed(null)
          const usesComputers = next?.id === 'tasks' || (next?.id === 'artifacts' && !local)
          if (usesComputers && next.hostIds !== hostIds) {
            Alert.alert(t('home.more.hostsChanged', 'Connected computers changed. Try again.'))
          } else if (next?.id === 'artifacts' && next.offer.hosts.length > 0 && !local) {
            showArtifacts(next.offer)
          } else if (next) {
            open(next.id)
          }
        }}
      />
      {!local ? (
        <WhatsNewSheet visible={whatsNewOpen} onClose={closeWhatsNew} onOpenTab={onSelect} />
      ) : null}
      {localLibrary ? <LocalArtifacts onClose={() => setLocalLibrary(false)} /> : null}
      {library.frame}
      <PickerModal
        title={t('home.more.artifactsOn', 'Open Artifacts on')}
        {...artifactPicker.pickerProps}
      />
      <PickerModal
        title={t('home.listFooter.openTasksOn', 'Open Tasks on')}
        {...tasksPicker.pickerProps}
      />
    </>
  )
}
