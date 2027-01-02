import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BOTS_CREATE_RUNTIME_CAPABILITY } from '../../../src/shared/bot-runtime-capabilities'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../src/shared/execution-host/execution-host'
import type { MobileRelayHost } from '../../../src/shared/remote-runtime/relay/mobile-relay-hosts-contract'
import { rpcClientForExecutionHost } from '../worktree/execution-hosts/execution-host-scoped-rpc-client'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import type { ConnectionState } from '../transport/connection/connection-state'
import { mergeHostBotListing, shownHostBotListings, type HostBotListing } from './host-bot-listing'
import { hostBotsKey } from './core/host-bots-read'
import type { ListingTarget } from './host-bot-listing-read'
import { useQueries, useQueryClient, type QueryObserverResult } from '@tanstack/react-query'
import * as botQueries from './host-bot-listing-query'
import { useKeptServerBotListings } from './hosts/use-kept-server-bot-listings'
import { keepServerBotListing } from './hosts/kept-server-bot-listings'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { hostConnectionEpoch } from '../query/host-status-query'

const NO_LISTINGS: readonly HostBotListing[] = []
const NO_SERVER_HOSTS: readonly MobileRelayHost[] = []
const NO_DEADLINES: ReturnType<typeof botQueries.deadlineFor>[] = []

type CombinedBots = {
  live: HostBotListing[]
  failed: ExecutionHostId[]
  waiting: boolean
  deadlines: ReturnType<typeof botQueries.deadlineFor>[]
}

/** Each host's bots for its list: the paired host's, and every relayed server's, as `shownHostBotListings` keeps them. */
export function useHostBots(args: {
  client: RpcClient | null
  /** The paired host's route id; each host's bots are kept under it for every screen. */
  pairedHostId: string | undefined
  connState: ConnectionState
  hostCapabilities: readonly string[]
  hostLabel: string
  serverHosts: readonly MobileRelayHost[]
  /** Current connection's confirmed relay hosts snapshot; null until discovery confirms. */
  confirmedServerHosts?: readonly MobileRelayHost[] | null
  /** Incremented by pull-to-refresh, which reads every host's listing again. */
  refreshGeneration?: number
  /** True while a kept-mounted sidebar is hidden: stops timers and reads while preserving listings. */
  paused?: boolean
}) {
  const t = useMobileTranslation()
  const {
    client,
    pairedHostId,
    connState,
    hostCapabilities,
    hostLabel,
    serverHosts,
    confirmedServerHosts: confirmed,
    refreshGeneration = 0,
    paused = false
  } = args
  const cache = useQueryClient()
  const relaysCreate = hostCapabilities.includes(BOTS_CREATE_RUNTIME_CAPABILITY)
  const enabled = connState === 'connected' && !paused
  const epoch = client ? hostConnectionEpoch(client) : ''
  const targets = useMemo((): ListingTarget[] => {
    const next: ListingTarget[] = []
    if (client && pairedHostId) {
      next.push({
        hostId: LOCAL_EXECUTION_HOST_ID,
        hostLabel,
        client,
        key: hostBotsKey(pairedHostId)
      })
      for (const { hostId, label, relay, installationId } of confirmed ?? []) {
        const scoped =
          relay === 'ready' && rpcClientForExecutionHost(client, hostCapabilities, hostId)
        if (scoped) {
          next.push({
            hostId,
            hostLabel: label,
            client: scoped,
            key: hostBotsKey(pairedHostId, hostId),
            installationId
          })
        }
      }
    }
    return next
  }, [client, pairedHostId, hostLabel, confirmed, hostCapabilities])
  const queries = useMemo(
    () =>
      client && pairedHostId
        ? targets.map((target) => botQueries.listingOptions(client, pairedHostId, target, enabled))
        : [],
    [client, pairedHostId, targets, enabled, epoch, connState]
  )
  const combinedRef = useRef<{
    queries: typeof queries
    paused: boolean
    value: CombinedBots
  } | null>(null)
  const combine = useCallback(
    (results: QueryObserverResult<botQueries.ListingAnswer, Error>[]): CombinedBots => {
      const live: HostBotListing[] = []
      const failed: ExecutionHostId[] = []
      let waiting = false
      for (const [index, result] of results.entries()) {
        if (result.data) {
          live.push(result.data.listing)
        } else if (result.isError && result.errorUpdateCount > botQueries.MAX_RETRIES) {
          failed.push(targets[index]!.hostId)
        } else {
          waiting = true
        }
      }
      const deadlines = paused
        ? NO_DEADLINES
        : results.map((result, index) => botQueries.deadlineFor(queries[index]!.queryKey, result))
      const previous = combinedRef.current
      if (
        previous &&
        previous.queries === queries &&
        previous.paused === paused &&
        sameRefs(previous.value.live, live) &&
        sameRefs(previous.value.failed, failed) &&
        previous.value.waiting === waiting &&
        sameDeadlines(previous.value.deadlines, deadlines)
      ) {
        return previous.value
      }
      const value = { live, failed, waiting, deadlines }
      combinedRef.current = { queries, paused, value }
      return value
    },
    [paused, queries, targets]
  )
  const { live, failed, waiting, deadlines } = useQueries({
    queries,
    subscribed: !paused,
    combine
  })
  // A value cached from the last commit keeps the list painted while a reconnect swaps query keys.
  const retainedRef = useRef<{
    pairedHostId: string | undefined
    byHost: Map<ExecutionHostId, HostBotListing>
  }>({
    pairedHostId: undefined,
    byHost: new Map()
  })
  const serverHostList = paused ? NO_SERVER_HOSTS : (confirmed ?? serverHosts)
  const { hydrated: hydratedServerIds, kept } = useKeptServerBotListings({
    pairedHostId,
    serverHosts: serverHostList
  })
  const listings = useMemo(() => {
    const base =
      retainedRef.current.pairedHostId === pairedHostId
        ? retainedRef.current.byHost
        : new Map<ExecutionHostId, HostBotListing>()
    const next = new Map(base)
    for (const entry of kept) {
      if (!next.has(entry.hostId)) {
        next.set(entry.hostId, mergeHostBotListing(undefined, entry, true))
      }
    }
    for (const entry of live) {
      const previous = next.get(entry.hostId)
      const merged = mergeHostBotListing(previous, entry, true)
      if (merged !== previous) {
        next.set(entry.hostId, merged)
      }
    }
    if (next.size === 0) {
      return NO_LISTINGS
    }
    const previous = base
    const unchanged =
      retainedRef.current.pairedHostId === pairedHostId &&
      previous.size === next.size &&
      [...next].every(([hostId, entry]) => previous.get(hostId) === entry)
    return unchanged ? [...previous.values()] : [...next.values()]
  }, [pairedHostId, kept, live])
  useLayoutEffect(() => {
    if (retainedRef.current.pairedHostId !== pairedHostId) {
      retainedRef.current = {
        pairedHostId,
        byHost: new Map(listings.map((listing) => [listing.hostId, listing]))
      }
      return
    }
    const byHost = retainedRef.current.byHost
    for (const entry of listings) {
      if (byHost.get(entry.hostId) !== entry) {
        byHost.set(entry.hostId, entry)
      }
    }
  }, [pairedHostId, listings])
  // Keeps each relayed server's newest listing on the device store and forgets unpaired ones.
  const serverIdsKey = serverHostList.map((host) => host.hostId).join('\n')
  const handed = useRef(new Map<string, HostBotListing>())
  const lastServerIds = useRef<ReadonlySet<ExecutionHostId> | null>(null)
  useEffect(() => {
    lastServerIds.current = null
  }, [pairedHostId])
  useEffect(() => {
    if (!pairedHostId) {
      return
    }
    const listed = new Set<ExecutionHostId>(serverHostList.map((host) => host.hostId))
    for (const listing of listings) {
      const key = `${pairedHostId}\n${listing.hostId}`
      if (
        listing.kind === 'listed' &&
        listed.has(listing.hostId) &&
        (confirmed != null || lastServerIds.current?.has(listing.hostId) !== false) &&
        hydratedServerIds.has(listing.hostId) &&
        handed.current.get(key) !== listing
      ) {
        handed.current.set(key, listing)
        keepServerBotListing(pairedHostId, listing.hostId, listing)
      }
    }
  }, [pairedHostId, serverIdsKey, listings, hydratedServerIds, confirmed])
  useEffect(() => {
    if (!pairedHostId || confirmed == null) {
      return
    }
    const current = new Set<ExecutionHostId>(serverHostList.map((host) => host.hostId))
    for (const hostId of lastServerIds.current ?? []) {
      if (!current.has(hostId)) {
        handed.current.delete(`${pairedHostId}\n${hostId}`)
        keepServerBotListing(pairedHostId, hostId, null)
      }
    }
    lastServerIds.current = current
  }, [pairedHostId, serverIdsKey, confirmed])

  const timers = useMemo(() => botQueries.botTimers(cache), [cache])
  useEffect(() => () => timers([]), [timers])
  const lastRefreshGeneration = useRef(refreshGeneration)
  useEffect(() => {
    timers(enabled ? deadlines : [])
    if (enabled && lastRefreshGeneration.current !== refreshGeneration) {
      lastRefreshGeneration.current = refreshGeneration
      if (pairedHostId) {
        botQueries.rereadListings(cache, pairedHostId)
      }
    }
  }, [cache, enabled, deadlines, refreshGeneration, pairedHostId, timers])

  const listingByHost = useMemo(
    () => new Map(listings.map((listing) => [listing.hostId, listing])),
    [listings]
  )
  const hydrating = confirmed?.some(({ hostId, relay, installationId }) => {
    const last = listingByHost.get(hostId)
    return (
      relay !== 'ready' &&
      relay !== 'update-needed' &&
      !hydratedServerIds.has(hostId) &&
      !(last?.kind === 'listed' && last.installationId === installationId)
    )
  })
  const pending = enabled && (waiting || !!hydrating)
  const shownListings = useMemo(
    () =>
      shownHostBotListings(listings, serverHosts, t, {
        confirmedServerHosts: confirmed,
        hydratedServerIds,
        failedHostIds: new Set(failed),
        relaysCreate,
        localHostLabel: hostLabel
      }),
    [listings, serverHosts, t, confirmed, hydratedServerIds, failed, hostLabel, relaysCreate]
  )

  const localListing = live.find((listing) => listing.hostId === LOCAL_EXECUTION_HOST_ID)
  const botsOff = localListing?.kind === 'listed' && localListing.createRefusal === 'bots-off'
  const localConfirmedEmpty =
    localListing?.kind === 'listed' &&
    localListing.bots.length === 0 &&
    Array.isArray(localListing.groups) &&
    localListing.groups.length === 0

  return {
    listings: shownListings,
    pending,
    localConfirmedEmpty,
    botsOff,
    openedKept: shownListings.length > 0,
    listingsLive: live.length > 0
  }
}

function sameRefs<T>(left: readonly T[], right: readonly T[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}

function sameDeadlines(
  left: ReturnType<typeof botQueries.deadlineFor>[],
  right: ReturnType<typeof botQueries.deadlineFor>[]
): boolean {
  if (left === right) {
    return true
  }
  if (left.length !== right.length) {
    return false
  }
  return left.every((entry, index) => {
    const other = right[index]
    if (entry === other) {
      return true
    }
    if (!entry || !other) {
      return false
    }
    return (
      entry.hash === other.hash &&
      entry.due === other.due &&
      entry.stamp === other.stamp &&
      entry.countsOnly === other.countsOnly
    )
  })
}
