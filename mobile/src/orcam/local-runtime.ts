import { useSyncExternalStore } from 'react'
import { LocalAutoConnector } from './local-auto-connect'
import {
  initialLocalAutoConnectSnapshot,
  type LocalAutoConnectDeps,
  type LocalAutoConnectSnapshot
} from './local-auto-connect-types'
import { getLocalHostBridge } from './local-host-bridge'

export type LocalRuntimeDeps = Omit<LocalAutoConnectDeps, 'bridge'> & {
  bridge?: LocalAutoConnectDeps['bridge']
}

let controller: LocalAutoConnector | null = null
let currentSnapshot: LocalAutoConnectSnapshot = initialLocalAutoConnectSnapshot()
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeLocalRuntime(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getLocalRuntimeSnapshot(): LocalAutoConnectSnapshot {
  return currentSnapshot
}

export function getLocalRuntimeController(): LocalAutoConnector | null {
  return controller
}

export function startLocalRuntime(deps: LocalRuntimeDeps): LocalAutoConnector {
  stopLocalRuntime()
  const bridge = deps.bridge ?? getLocalHostBridge()
  const connector = new LocalAutoConnector({
    ...deps,
    bridge,
    onSnapshot: (snapshot) => {
      currentSnapshot = snapshot
      deps.onSnapshot?.(snapshot)
      notify()
    }
  })
  controller = connector
  currentSnapshot = connector.getSnapshot()
  notify()
  void connector.start()
  return connector
}

export function stopLocalRuntime(): void {
  controller?.stop()
  controller = null
  currentSnapshot = { ...initialLocalAutoConnectSnapshot(), status: 'stopped' }
  notify()
}

export function retryLocalRuntime(): Promise<void> {
  if (!controller) {
    return Promise.resolve()
  }
  return controller.retryNow()
}

export function reconnectLocalRuntime(): Promise<void> {
  if (!controller) {
    return Promise.resolve()
  }
  return controller.reconcileAndReconnect()
}

export function useLocalRuntimeSnapshot(): LocalAutoConnectSnapshot {
  return useSyncExternalStore(
    subscribeLocalRuntime,
    getLocalRuntimeSnapshot,
    getLocalRuntimeSnapshot
  )
}

/** Bridge methods for local screens; state still arrives through the runtime snapshot. */
export function getLocalRuntimeBridge() {
  return getLocalHostBridge()
}
