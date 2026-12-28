import type { ReactNode } from 'react'
import { Platform } from 'react-native'
import { LocalHostSetupScreen } from './LocalHostSetupScreen'
import { isLocalOnlyMode } from './local-mode-config'
import { useLocalRuntimeSnapshot } from './local-runtime'

/** Upstream Home passes straight through; local mode holds Home until the local host is paired. */
export function LocalModeHomeGate({ children }: { children: ReactNode }) {
  if (!isLocalOnlyMode() || Platform.OS === 'web') {
    return <>{children}</>
  }
  return <NativeLocalModeHomeGate>{children}</NativeLocalModeHomeGate>
}

function NativeLocalModeHomeGate({ children }: { children: ReactNode }) {
  const snapshot = useLocalRuntimeSnapshot()
  const homeReady =
    snapshot.hostSynced && snapshot.hostState.phase === 'ready' && snapshot.status !== 'error'
  if (!homeReady) {
    return <LocalHostSetupScreen />
  }
  return <>{children}</>
}
