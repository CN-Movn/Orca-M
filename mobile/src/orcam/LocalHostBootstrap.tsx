import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'
import { useOrcamPreference } from './orcam-preferences'
import { useInstallSync } from './agent-install-queue'
import { useEffect, useRef } from 'react'
import { loadHostCatalog, savePairedHost } from '../host-catalog/host-store'
import type { HostClientAcquisition } from '../transport/connection/host-client-acquisition-registry'
import { useRpcClientContext } from '../transport/connection/client-context'
import { subscribeConnectionRevival } from '../diagnostics/connection/connection-revival-signal'
import { getLocalHostBridge } from './local-host-bridge'
import { isLocalOnlyMode, ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { getLocalRuntimeController, startLocalRuntime, stopLocalRuntime } from './local-runtime'

/** Runs the local runtime bootstrap once inside RpcClientProvider; draws nothing. */
export function LocalHostBootstrap() {
  useInstallSync()
  const keepScreenOn = useOrcamPreference('keepScreenOn')
  useEffect(() => {
    if (!keepScreenOn || !isLocalOnlyMode()) {
      return
    }
    const active = activateKeepAwakeAsync('orcam-screen')
    void active.catch(() => undefined)
    return () => {
      void active.then(() => deactivateKeepAwake('orcam-screen')).catch(() => undefined)
    }
  }, [keepScreenOn])
  const clients = useRpcClientContext()
  const acquisitionRef = useRef<HostClientAcquisition | null>(null)

  useEffect(() => {
    if (!isLocalOnlyMode()) {
      return undefined
    }
    const acquisition = acquisitionRef.current ?? {}
    acquisitionRef.current = acquisition
    startLocalRuntime({
      bridge: getLocalHostBridge(),
      loadHostCatalog,
      savePairedHost,
      ensureHostConnected: (host, info) => {
        // Orca's own host client owns the E2EE v2 owner connection; acquire starts it at boot.
        clients.acquire(host.id, acquisition, host, false)
        if (info.reason === 'pairing-updated' || info.reason === 'reconnect') {
          clients.refreshHostClient(host.id)
        }
      },
      subscribeHostConnection: (hostId, listener) => clients.subscribeHostState(hostId, listener),
      getHostConnectionState: (hostId) => clients.getKnownState(hostId)
    })
    const unsubscribeRevival = subscribeConnectionRevival((reason) => {
      if (reason === 'app-resume') {
        getLocalRuntimeController()?.handleAppForeground()
      }
    })
    return () => {
      unsubscribeRevival()
      stopLocalRuntime()
      if (acquisitionRef.current) {
        clients.release(ORCAM_LOCAL_HOST_ID, acquisitionRef.current)
        acquisitionRef.current = null
      }
    }
  }, [clients])

  return null
}
