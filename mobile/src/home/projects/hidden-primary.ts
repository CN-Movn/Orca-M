import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import { createListenerSet } from '../../../../src/shared/collections/listener-set'

export const HIDDEN_PRIMARY_STORAGE_KEY = 'orca:projectsHiddenPrimary:v1'

export type HiddenPrimaryState = {
  loaded: boolean
  repoIds: ReadonlySet<string>
}

const EMPTY_REPO_IDS: ReadonlySet<string> = new Set()
let snapshot: HiddenPrimaryState = { loaded: false, repoIds: EMPTY_REPO_IDS }
let revision = 0
let loading: Promise<void> | null = null
const listeners = createListenerSet()

export function decodeHiddenPrimary(raw: string | null | undefined): ReadonlySet<string> {
  if (!raw) {
    return EMPTY_REPO_IDS
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return EMPTY_REPO_IDS
    }
    const ids = parsed.filter(
      (value): value is string => typeof value === 'string' && value.trim().length > 0
    )
    return ids.length > 0 ? new Set(ids) : EMPTY_REPO_IDS
  } catch {
    return EMPTY_REPO_IDS
  }
}

export function encodeHiddenPrimary(repoIds: ReadonlySet<string> | Iterable<string>): string {
  const ids = [...repoIds].filter((id) => typeof id === 'string' && id.trim().length > 0).sort()
  return JSON.stringify([...new Set(ids)])
}

function publish(next: HiddenPrimaryState): void {
  snapshot = next
  listeners.notify()
}

function ensureLoaded(): Promise<void> {
  if (snapshot.loaded) {
    return Promise.resolve()
  }
  if (!loading) {
    const startedRevision = revision
    loading = AsyncStorage.getItem(HIDDEN_PRIMARY_STORAGE_KEY)
      .then((raw) => {
        if (!snapshot.loaded) {
          publish({
            loaded: true,
            repoIds: revision === startedRevision ? decodeHiddenPrimary(raw) : snapshot.repoIds
          })
        }
      })
      .catch(() => {
        if (!snapshot.loaded) {
          publish({ loaded: true, repoIds: snapshot.repoIds })
        }
      })
  }
  return loading
}

function writeHiddenPrimary(repoIds: ReadonlySet<string>): void {
  void AsyncStorage.setItem(HIDDEN_PRIMARY_STORAGE_KEY, encodeHiddenPrimary(repoIds)).catch(
    (error: unknown) => console.warn('[projects] could not save hidden main branch state', error)
  )
}

function updateHiddenPrimary(mutate: (next: Set<string>) => boolean): void {
  const next = new Set(snapshot.repoIds)
  if (!mutate(next)) {
    if (!snapshot.loaded) {
      publish({ loaded: true, repoIds: snapshot.repoIds })
    }
    return
  }
  revision += 1
  publish({ loaded: true, repoIds: next })
  writeHiddenPrimary(next)
}

/** Hides or restores a project's main branch workspace entry without touching its folder. */
export function setPrimaryBranchHidden(repoId: string, hidden: boolean): void {
  if (!repoId.trim()) {
    return
  }
  updateHiddenPrimary((next) => {
    const had = next.has(repoId)
    if (hidden) {
      next.add(repoId)
    } else {
      next.delete(repoId)
    }
    return had !== hidden
  })
}

export function clearHiddenPrimary(repoId: string): void {
  setPrimaryBranchHidden(repoId, false)
}

function subscribe(listener: () => void): () => void {
  const unsubscribe = listeners.subscribe(listener)
  void ensureLoaded()
  return unsubscribe
}

const read = (): HiddenPrimaryState => snapshot

export function useHiddenPrimaryRepos(): HiddenPrimaryState {
  return useSyncExternalStore(subscribe, read, read)
}
