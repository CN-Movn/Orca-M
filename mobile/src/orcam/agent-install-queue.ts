import { requireOptionalNativeModule } from 'expo-modules-core'
import { useEffect, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { preflightRefreshAgentsRead } from '../session/agent-launch/mobile-agent-detection-operations'
import { ORCAM_LOCAL_HOST_ID, isLocalOnlyMode } from './local-mode-config'

import { createInstallSnapshot, type Queue } from './install-snapshot'
export type { InstallItem } from './install-snapshot'
type QueueModule = {
  enqueueAgentInstall(id: string): Promise<Queue>
  cancelAgentInstall(id: string): Promise<Queue>
  getAgentInstallQueue(): Promise<Queue>
  addListener(event: string, listener: (value: Queue) => void): { remove(): void }
}
const native = requireOptionalNativeModule<QueueModule>('OrcaMLocalHost')
const { get, receive, subscribe } = createInstallSnapshot()
export async function changeInstall(id: string, cancel: boolean) {
  if (!native?.enqueueAgentInstall) {
    throw new Error('请更新本机安装组件')
  }
  receive(await (cancel ? native.cancelAgentInstall(id) : native.enqueueAgentInstall(id)))
}
const listeners = new Set<() => void>()
function subscribeCatalog(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
let catalogRevision = 0
const revision = () => catalogRevision
export function useInstalledRevision() {
  return useSyncExternalStore(subscribeCatalog, revision)
}
function invalidateCatalog() {
  catalogRevision++
  for (const listener of listeners) {
    listener()
  }
}
export function useInstallItems() {
  return useSyncExternalStore(subscribe, () => get().items)
}
export function useInstallSync() {
  const { client, state } = useHostClient(isLocalOnlyMode() ? ORCAM_LOCAL_HOST_ID : undefined, {
    passive: true
  })
  useEffect(() => {
    if (!isLocalOnlyMode() || !native?.getAgentInstallQueue) {
      return
    }
    const module = native
    const sync = () =>
      void module
        .getAgentInstallQueue()
        .then(receive)
        .catch(() => undefined)
    const events = module.addListener('orcamAgentInstallQueueChanged', receive)
    const foreground = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        sync()
      }
    })
    sync()
    return () => {
      events.remove()
      foreground.remove()
    }
  }, [])
  useEffect(() => {
    if (!client || state !== 'connected' || !isLocalOnlyMode()) {
      return
    }
    let previous = new Set<string>()
    const refresh = () => {
      const installed = new Set(
        get()
          .items.filter((item) => item.status === 'installed')
          .map((item) => item.agentId)
      )
      if (installed.size !== previous.size || [...installed].some((id) => !previous.has(id))) {
        void preflightRefreshAgentsRead.request(client).then(invalidateCatalog, invalidateCatalog)
      }
      previous = installed
    }
    refresh()
    return subscribe(refresh)
  }, [client, state])
}
