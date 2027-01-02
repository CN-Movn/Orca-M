import { createContext, useContext, type ReactNode } from 'react'
import { useMobileSessionKeyboardLift } from '../terminal/session/input-controls/use-mobile-session-keyboard-lift'

const SessionKeyboardLiftContext = createContext(0)

/**
 * Owns the one keyboard-height subscription for a session screen. Its value reaches only leaves
 * that subscribe, so a keyboard show/hide never re-renders the transcript, title bar or messages.
 */
export function SessionKeyboardLiftProvider(props: {
  dockBottomInset: number
  overlap: number
  children: ReactNode
}) {
  const lift = useMobileSessionKeyboardLift(props.dockBottomInset) + props.overlap
  return <SessionKeyboardLiftContext value={lift}>{props.children}</SessionKeyboardLiftContext>
}

export function useSessionKeyboardLift(): number {
  return useContext(SessionKeyboardLiftContext)
}
