import * as Query from '@tanstack/react-query'
import {
  BOT_CHANGE_KINDS,
  type BotNeedsYouCounts
} from '../../../src/shared/bots/core/bot-change-scope'
import * as Host from '../../../src/shared/execution-host/execution-host'
import { refetchHostQueryAfterInFlight } from '../query/host-event-router'
import { defineHostQuery, hostObserverOptions } from '../query/host-query'
import type { HostQueryKey, HostQueryParams } from '../query/host-query-key'
import { ReadCrossedReconnectError } from '../query/host-query-errors'
import { hostConnectionEpoch } from '../query/host-status-query'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import * as refresh from '../worktree/execution-hosts/host-worktree-refresh'
import { relayHostsFeed } from '../worktree/execution-hosts/relay-hosts-feed'
import { botRelayFeeds, relayInstall } from './core/host-bots-read'
import { mergeHostBotListing, type HostBotListing } from './host-bot-listing'
import * as reads from './host-bot-listing-read'

type Answer = { listing: HostBotListing; groupMisses: number; errors: number }
export type ListingAnswer = Answer
const pending = new WeakMap<Query.QueryKey, reads.ListingFacts>()
const clients = new WeakMap<RpcClient, number>()
let nextClient = 0
export const MAX_RETRIES = 5
// Finite so a remounted or refocused page revalidates its cached listing instead of pinning it for the launch.
export const LISTING_STALE_MS = 12_000
// A regular active listing re-reads at least this often, so a missed change notice heals on its own.
export const LISTING_BACKSTOP_MS = 15_000
// Same burst floor as Home's bots read: status/chat notices must not trigger a listing RPC storm.
export const LISTING_REFRESH_FLOOR_MS = 3000
// Kinds that actually change what the host list shows; high-churn line-only kinds read through worktree.ps.
const LISTING_CHANGE_KINDS: ReadonlySet<string> = new Set([
  'bot',
  'items',
  'workers',
  'access',
  'settings',
  'groups',
  'automations',
  'threads',
  'lookAround'
])
const KNOWN_KINDS: ReadonlySet<string> = new Set(BOT_CHANGE_KINDS)

function listingConcerns(event: unknown): boolean {
  const kinds =
    event && typeof event === 'object' && 'kinds' in event && Array.isArray(event.kinds)
      ? (event.kinds as readonly unknown[])
      : undefined
  if (!kinds || kinds.length === 0) {
    return true
  }
  return kinds.some(
    (kind) => typeof kind !== 'string' || !KNOWN_KINDS.has(kind) || LISTING_CHANGE_KINDS.has(kind)
  )
}

function normalizedCounts(counts: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [botId, count] of Object.entries(counts)) {
    if (Number.isFinite(count) && count > 0) {
      out[botId] = count
    }
  }
  return out
}

function sameCounts(
  left: Readonly<Record<string, number>> | undefined,
  right: Readonly<Record<string, number>>
): boolean {
  if (!left) {
    return Object.keys(right).length === 0
  }
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key])
}

/** Shows a notice's Needs you snapshot at once while its list read is on the floor. */
function applyNeedsYouSnapshot(
  cache: Query.QueryClient,
  key: HostQueryKey,
  snapshot: BotNeedsYouCounts
): void {
  const previous = cache.getQueryData<Answer>(key)
  const listing = previous?.listing
  if (!previous || !listing || listing.kind !== 'listed') {
    return
  }
  const needsYou = normalizedCounts(snapshot.counts)
  const changeIn = snapshot.staleInMs
  if (
    sameCounts(listing.needsYou, needsYou) &&
    (changeIn === undefined || listing.needsYouChangeInMs === changeIn)
  ) {
    return
  }
  cache.setQueryData<Answer>(key, {
    ...previous,
    listing: {
      ...listing,
      needsYou,
      ...(changeIn !== undefined ? { needsYouChangeInMs: changeIn } : {})
    }
  })
}

const listingQuery = defineHostQuery<HostQueryParams, Answer>({
  family: 'bots.listing',
  staleTime: LISTING_STALE_MS,
  retry: false,
  // The connection epoch starts a new query. Never refetch the outgoing key on connect.
  streamBacked: true,
  signal: {
    events: ['botsChanged'],
    floorMs: LISTING_REFRESH_FLOOR_MS,
    matches(event, target, key, _source, cache) {
      if (!key || target.exec !== Host.LOCAL_EXECUTION_HOST_ID) {
        return false
      }
      if (event.type !== 'botsChanged') {
        return false
      }
      // An items notice carries the host's live counts: zero the badge now, then re-read on the floor.
      if (event.needsYou && cache) {
        applyNeedsYouSnapshot(cache, key, event.needsYou)
      }
      if (!listingConcerns(event)) {
        return false
      }
      const scope = refresh.botsChangeScopeOf(event)
      const owed = pending.get(key) ?? reads.NO_FACTS
      pending.set(key, {
        threads: owed.threads || scope === 'host-threads',
        ownWork: owed.ownWork || scope !== 'host'
      })
      return true
    },
    catchUp(key, duplicate) {
      if (!duplicate) {
        pending.set(key, reads.ALL_FACTS)
      }
      return !duplicate
    }
  }
})

export function refreshBotListing(qc: Query.QueryClient, id: string, exec: Host.ExecutionHostId) {
  const queryKey = ['orca', id, listingQuery.family, { exec }]
  for (const query of qc.getQueryCache().findAll({ queryKey })) {
    readAgain(qc, query)
  }
}

function readAgain(cache: Query.QueryClient, query: Query.Query) {
  pending.set(query.queryKey, reads.ALL_FACTS)
  query.invalidate()
  refetchHostQueryAfterInFlight(cache, query)
}

/** Pull to refresh: relayed servers announce no bot changes, so an answered listing is read again too. */
export function rereadListings(cache: Query.QueryClient, paired: string) {
  const queryKey = ['orca', paired, listingQuery.family]
  for (const query of cache.getQueryCache().findAll({ queryKey, type: 'active' })) {
    const { status, fetchStatus, data } = query.state
    if (data) {
      readAgain(cache, query)
    } else if (status === 'error' && fetchStatus === 'idle') {
      query.reset()
      void query.fetch().catch(() => {})
    }
  }
}

export function listingOptions(
  client: RpcClient,
  paired: string,
  target: reads.ListingTarget,
  enabled: boolean
): Query.UseQueryOptions<Answer, Error, Answer, HostQueryKey> {
  const exec = target.hostId
  const token = clients.get(client) ?? ++nextClient
  clients.set(client, token)
  const feed = relayHostsFeed(client)
  if (target.client !== client) {
    botRelayFeeds.set(target.client, feed)
  }
  const params = {
    token,
    epoch: hostConnectionEpoch(client),
    install: target.installationId ?? '',
    returns: feed.getServerReturns(exec)?.count ?? 0
  }
  return {
    ...hostObserverOptions(listingQuery, client, paired, { exec }, params),
    enabled,
    retryOnMount: false,
    refetchOnWindowFocus(query) {
      pending.set(query.queryKey, reads.ALL_FACTS)
      return 'always'
    },
    async queryFn({ client: cache, queryKey }) {
      const state = cache.getQueryState<Answer>(queryKey)
      const previous = state?.data
      const requested = pending.get(queryKey)
      const facts = (previous && requested) ?? reads.ALL_FACTS
      const misses = requested && requested !== reads.NO_FACTS ? 0 : (previous?.groupMisses ?? 0)
      pending.delete(queryKey)
      const assertCurrent = () => {
        const install = relayInstall(feed, exec)
        if (
          hostConnectionEpoch(client) !== params.epoch ||
          (feed.getServerReturns(exec)?.count ?? 0) !== params.returns ||
          (install !== undefined && (install ?? '') !== params.install)
        ) {
          throw new ReadCrossedReconnectError()
        }
      }
      const server = exec !== Host.LOCAL_EXECUTION_HOST_ID
      const reply = await reads.readHostBotListing(target, server, facts, assertCurrent)
      assertCurrent()
      if (!reply || reply.kind === 'read-failed') {
        throw new Error('bot_listing_unavailable')
      }
      return {
        listing: mergeHostBotListing(previous?.listing, reply, facts.threads),
        errors: state?.errorUpdateCount ?? 0,
        groupMisses: reply.kind === 'listed' && !reply.groups ? misses + 1 : 0
      }
    }
  }
}

export function deadlineFor(key: Query.QueryKey, result: Query.UseQueryResult<Answer>) {
  const { data, error, dataUpdatedAt, errorUpdatedAt, fetchStatus } = result
  const count = data?.listing.kind === 'listed' ? data.listing.needsYouChangeInMs : undefined
  const countsAt = count === undefined ? Infinity : Math.max(count, 0) + 1000
  const retryGroups = data?.groupMisses && data.groupMisses <= MAX_RETRIES
  const groupsAt = retryGroups ? refresh.HOST_REFRESH_FALLBACK_MS : Infinity
  // An answered listing without its own change deadline still re-reads on the backstop, so a lost event heals.
  const backstopAt = data ? LISTING_BACKSTOP_MS : Infinity
  const failures = result.errorUpdateCount - (data?.errors ?? 0)
  const scheduled = Math.min(countsAt, groupsAt, backstopAt)
  const noDeadline = !error && (!data || scheduled === Infinity)
  if (fetchStatus !== 'idle' || noDeadline || failures > MAX_RETRIES) {
    return null
  }
  const delay = error ? refresh.HOST_REFRESH_FALLBACK_MS * 2 ** (failures - 1) : scheduled
  const stamp = error ? errorUpdatedAt : dataUpdatedAt
  const due = stamp + Math.min(delay, 2 ** 31 - 1)
  return {
    hash: Query.hashKey(key),
    due,
    stamp,
    countsOnly: !error && countsAt < Math.min(groupsAt, backstopAt)
  }
}

type Timer = NonNullable<ReturnType<typeof deadlineFor>> & { id: ReturnType<typeof setTimeout> }
export function botTimers(cache: Query.QueryClient) {
  const timers = new Map<string, Timer>()
  return (deadlines: ReturnType<typeof deadlineFor>[]) => {
    const keep = new Set<string>()
    for (const entry of deadlines) {
      if (!entry) {
        continue
      }
      const { hash, due, countsOnly } = entry
      keep.add(hash)
      const old = timers.get(hash)
      if (old?.due === due && old.stamp === entry.stamp && old.countsOnly === countsOnly) {
        continue
      }
      clearTimeout(old?.id)
      const fire = () => {
        timers.delete(hash)
        const query = cache.getQueryCache().get(hash)
        if (
          query?.isActive() &&
          query.state.fetchStatus === 'idle' &&
          Math.max(query.state.dataUpdatedAt, query.state.errorUpdatedAt) === entry.stamp
        ) {
          if (countsOnly && !pending.has(query.queryKey)) {
            pending.set(query.queryKey, reads.NO_FACTS)
          }
          void query.fetch().catch(() => {})
        }
      }
      timers.set(hash, { ...entry, id: setTimeout(fire, Math.max(0, due - Date.now())) })
    }
    for (const [hash, timer] of timers) {
      if (!keep.has(hash)) {
        clearTimeout(timer.id)
        timers.delete(hash)
      }
    }
  }
}
