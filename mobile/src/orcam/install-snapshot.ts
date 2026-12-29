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
export type Queue = { revision: number; items: InstallItem[] }
export function createInstallSnapshot() {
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
  return { subscribe, receive, get: () => current }
}
