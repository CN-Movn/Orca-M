import { useEffect, useRef, useState } from 'react'
import type { ExecutionHostId } from '../../../../src/shared/execution-host/execution-host'
import type { MobileRelayHost } from '../../../../src/shared/remote-runtime/relay/mobile-relay-hosts-contract'
import { mergeHostBotListing, type HostBotListing } from '../host-bot-listing'
import { readKeptServerBotListings } from './kept-server-bot-listings'
import { useKeptByKey } from '../../hooks/use-kept-by-key'

const EMPTY: ReadonlySet<ExecutionHostId> = new Set()

/** Seeds each listed server from its kept listing and reports newer reads, and which servers hydrated. */
export function useKeptServerBotListings(args: {
  pairedHostId: string | undefined
  serverHosts: readonly MobileRelayHost[]
}): {
  hydrated: ReadonlySet<ExecutionHostId>
  kept: readonly HostBotListing[]
} {
  const { pairedHostId, serverHosts } = args
  // The ids alone: the hosts array changes on every health update.
  const ids = serverHosts.map((host) => host.hostId)
  const serverIds = useKeptByKey(ids.join('\n'), ids)
  // A server is seeded once its read has landed; one read out at a time per server.
  const reading = useRef(new Set<string>())
  const [hydratedState, setHydratedState] = useState<{
    pairedHostId: string | undefined
    ids: ReadonlySet<ExecutionHostId>
  }>({ pairedHostId, ids: EMPTY })
  const [keptState, setKeptState] = useState<{
    pairedHostId: string | undefined
    entries: readonly HostBotListing[]
  }>({ pairedHostId, entries: [] })
  const hydrated = hydratedState.pairedHostId === pairedHostId ? hydratedState.ids : EMPTY
  const kept = keptState.pairedHostId === pairedHostId ? keptState.entries : []
  // A read that lands after the screen moved to another paired host, or went away, is dropped.
  const shownFor = useRef<string | undefined>(undefined)
  const hasServers = serverIds.length > 0
  useEffect(() => {
    shownFor.current = hasServers ? pairedHostId : undefined
    return () => {
      shownFor.current = undefined
    }
  }, [pairedHostId, hasServers])
  useEffect(() => {
    if (!pairedHostId) {
      return
    }
    const slot = (hostId: ExecutionHostId): string => `${pairedHostId}\n${hostId}`
    // A change to the server list mid-read never cancels it: each server's read lands once.
    const unread = serverIds.filter(
      (hostId) => !hydrated.has(hostId) && !reading.current.has(slot(hostId))
    )
    if (unread.length === 0) {
      return
    }
    unread.forEach((hostId) => reading.current.add(slot(hostId)))
    void readKeptServerBotListings(pairedHostId, unread).then((kept) => {
      unread.forEach((hostId) => {
        reading.current.delete(slot(hostId))
      })
      if (shownFor.current !== pairedHostId) {
        return
      }
      // A read that landed first is newer than anything kept.
      if (kept.length > 0) {
        setKeptState((previous) => {
          const base = previous.pairedHostId === pairedHostId ? previous.entries : []
          const next = new Map<ExecutionHostId, HostBotListing>(
            base.map((entry) => [entry.hostId, entry])
          )
          let changed = false
          for (const entry of kept) {
            if (!next.has(entry.hostId)) {
              next.set(entry.hostId, mergeHostBotListing(undefined, entry, true))
              changed = true
            }
          }
          return changed ? { pairedHostId, entries: [...next.values()] } : previous
        })
      }
      setHydratedState((previous) => {
        const base =
          previous.pairedHostId === pairedHostId ? previous.ids : (EMPTY as Set<ExecutionHostId>)
        return {
          pairedHostId,
          ids: new Set<ExecutionHostId>([...base, ...unread])
        }
      })
    })
  }, [pairedHostId, serverIds, hydrated])

  return { hydrated, kept }
}
