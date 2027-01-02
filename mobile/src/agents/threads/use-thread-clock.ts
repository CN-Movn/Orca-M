import { useEffect, useState } from 'react'
import { readSharedNow } from '../../hooks/use-now'
import { watchThreadWakes } from './thread-snooze-deadlines'

const TICK_MS = 30_000

/**
 * The lists' 30 s clock, which also ticks as a snooze ends, so a thread wakes on time without its computer.
 * Reads the shared clock bucket instead of subscribing at Home's root, so a tick doesn't redraw every tab.
 */
export function useThreadClock(active: boolean): number {
  const now = readSharedNow(TICK_MS)
  const [woke, setWoke] = useState(0)
  useEffect(() => (active ? watchThreadWakes(setWoke) : undefined), [active])
  // Only ever a little ahead: the phone's clock can be set back.
  return woke > now && woke - now <= TICK_MS ? woke : now
}
