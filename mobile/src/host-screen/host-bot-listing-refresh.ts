import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { rereadListings } from '../bots/host-bot-listing-query'

type ListingRefresh = {
  hostId: string | undefined
  enabled: boolean
  refreshWorktrees?: () => void | Promise<void>
}

/**
 * Returning to a host page, or bringing the app back to the foreground, re-reads its bot listings
 * and workspace catalog even if a `botsChanged` notice was missed while the page was covered or frozen.
 */
export function useHostListingRefresh(args: ListingRefresh): void {
  const queryClient = useQueryClient()
  const latest = useRef(args)
  latest.current = args

  const refresh = useCallback(() => {
    const { hostId, enabled, refreshWorktrees } = latest.current
    if (!hostId || !enabled) {
      return
    }
    rereadListings(queryClient, hostId)
    void refreshWorktrees?.()
  }, [queryClient])

  useFocusEffect(
    useCallback(() => {
      refresh()
      return undefined
    }, [refresh])
  )

  useEffect(() => {
    let previous: string | null | undefined = AppState.currentState
    const subscription = AppState.addEventListener('change', (state) => {
      const becameActive = state === 'active' && previous !== 'active'
      previous = state
      if (becameActive) {
        refresh()
      }
    })
    return () => subscription.remove()
  }, [refresh])
}
