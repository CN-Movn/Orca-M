import { isLocalOnlyMode } from '../../orcam/local-mode-config'
import { LocalArtifacts } from '../../artifacts/LocalArtifacts'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useRouteHandoff } from '../../navigation/route-handoff'
import { MobileArtifacts } from '../../artifacts/MobileArtifacts'
import { useArtifactHosts, type ArtifactOffer } from '../../artifacts/use-artifact-hosts'
import { PickerModal } from '../../components/sheets/PickerModal'
import type { HostProfile } from '../../host-catalog/host-profile'
import { useConnectedHostPicker } from '../../host-catalog/selection/use-connected-host-picker'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useOpenMobileTasks } from '../../tasks/use-open-mobile-tasks'
import { lastVisitedHostId } from '../../worktree/navigation/last-visited-worktree-by-host'
import {
  resolveTabNotificationDot,
  type NotificationDotSignal
} from '../../orcam/notification-dots'
import { HOME_BAR_SLOTS, useHomeTabOrder } from './home-tab-order'
import type { HomeBarItemId, HomeTabId } from './home-tabs'
import { HomeMoreSheet } from './HomeMoreSheet'
import { MobileHomeTabBar, type HomeTabBadges, type HomeTabSignals } from './MobileHomeTabBar'

type DeferredMoreItem = 'tasks' | 'settings' | 'artifacts' | 'skills' | 'projects' | 'engine'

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
  const [localLibrary, setLocalLibrary] = useState(false)
  const artifacts = useArtifactHosts(local ? [] : connectedHosts, moreOpen)
  const currentOffer = useRef(artifacts.offer)
  useLayoutEffect(() => {
    currentOffer.current = artifacts.offer
  }, [artifacts.offer])
  const artifactPicker = useConnectedHostPicker(connectedHosts)
  const [library, setLibrary] = useState<{
    id: string
    isCurrent: ArtifactOffer['isCurrent']
  } | null>(null)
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
        if (offer.isCurrent(id)) {
          setLibrary({ id, isCurrent: offer.isCurrent })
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

  const open = (id: HomeBarItemId | 'settings' | 'engine') => {
    const request = ++navigationRequest.current
    if (id === 'settings') {
      router.push('/settings')
    } else if (id === 'engine') {
      router.push('/host-settings')
    } else if (id === 'skills') {
      router.push('/orcam-skills')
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
      } else {
        showArtifacts(artifacts.offer)
      }
    } else {
      onSelect(id)
    }
  }

  const openFromMore = useCallback(
    (id: HomeBarItemId | 'settings' | 'engine') => {
      if (
        id === 'settings' ||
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
  // The bar's selection handler stays one identity: per-render `open` logic is read through a ref.
  const openRef = useRef(open)
  useLayoutEffect(() => {
    openRef.current = open
  })
  const selectFromBar = useCallback((id: HomeBarItemId) => openRef.current(id), [])
  const openMore = useCallback(() => {
    navigationRequest.current++
    setMoreOpen(true)
  }, [])

  return (
    <>
      <MobileHomeTabBar
        order={order}
        active={props.active}
        bottomInset={props.bottomInset}
        badges={badges}
        signals={signals}
        moreOpen={moreOpen}
        onSelect={selectFromBar}
        onMore={openMore}
      />
      <HomeMoreSheet
        visible={moreOpen}
        order={order}
        active={props.active}
        bottomInset={props.bottomInset}
        badges={badges}
        signals={signals}
        showArtifacts={local || artifactsInBar || artifacts.offer.hosts.length > 0}
        onOpen={openFromMore}
        onClose={closeMore}
        onAfterClose={() => {
          const next = afterMore.current
          afterMore.current = null
          if (
            next &&
            next.id !== 'settings' &&
            next.id !== 'skills' &&
            next.id !== 'engine' &&
            next.hostIds !== hostIds
          ) {
            Alert.alert(t('home.more.hostsChanged', 'Connected computers changed. Try again.'))
          } else if (next?.id === 'artifacts' && next.offer.hosts.length > 0) {
            showArtifacts(next.offer)
          } else if (next) {
            open(next.id)
          }
        }}
      />
      {localLibrary ? <LocalArtifacts onClose={() => setLocalLibrary(false)} /> : null}
      {library ? (
        <MobileArtifacts
          host={connectedHosts.find((host) => host.id === library.id)}
          isCurrent={library.isCurrent}
          onClose={() => setLibrary(null)}
        />
      ) : null}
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
