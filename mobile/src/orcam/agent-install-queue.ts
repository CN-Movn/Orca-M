import { requireOptionalNativeModule } from 'expo-modules-core'
import { useEffect, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { preflightRefreshAgentsRead } from '../session/agent-launch/mobile-agent-detection-operations'
import { ORCAM_LOCAL_HOST_ID, isLocalOnlyMode } from './local-mode-config'
import type { LocalAgentId } from './local-host-contract'

export type InstallItem = {
  agentId: LocalAgentId
  status:
    | 'queued'
    | 'downloading'
    | 'verifying'
    | 'extracting'
    | 'activating'
    | 'installed'
    | 'failed'
    | 'cancelled'
  downloadedBytes: number
  totalBytes: number | null
  progress: number
  queuePosition: number
  errorMessage: string | null
}
type Queue = { revision: number; items: InstallItem[] }
type QueueModule = {
  enqueueAgentInstall(id: string): Promise<Queue>
  cancelAgentInstall(id: string): Promise<Queue>
  getAgentInstallQueue(): Promise<Queue>
  addListener(event: string, listener: (value: Queue) => void): { remove(): void }
}
const native = requireOptionalNativeModule<QueueModule>('OrcaMLocalHost')
let current: Queue = { revision: -1, items: [] }
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function receive(value: Queue) {
  if (value.revision <= current.revision) {
    return
  }
  current = value
  for (const listener of listeners) {
    listener()
  }
}
export async function changeInstall(id: string, cancel: boolean) {
  if (!native?.enqueueAgentInstall) {
    throw new Error('请更新本机安装组件')
  }
  receive(await (cancel ? native.cancelAgentInstall(id) : native.enqueueAgentInstall(id)))
}
let catalogRevision = 0
const revision = () => catalogRevision
export function useInstalledRevision() {
  return useSyncExternalStore(subscribe, revision)
}
function invalidateCatalog() {
  catalogRevision++
  for (const listener of listeners) {
    listener()
  }
}
export function useInstallItems() {
  return useSyncExternalStore(subscribe, () => current.items)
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
        current.items.filter((item) => item.status === 'installed').map((item) => item.agentId)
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
