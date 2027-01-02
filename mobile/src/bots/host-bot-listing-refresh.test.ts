import { createElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, create } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BOTS_CREATE_RUNTIME_CAPABILITY,
  BOTS_GROUPS_RUNTIME_CAPABILITY,
  BOTS_MOBILE_RUNTIME_CAPABILITY
} from '../../../src/shared/bot-runtime-capabilities'
import {
  createFakeRpcClient,
  rpcSuccess,
  type FakeRpcClient
} from '../mobile-web-shell/test-support/bridge-host-test-fakes'
import { useHostEventRouter } from '../query/host-event-router'
import type { PhoneBot } from './core/host-bots-operations'
import { useHostBots } from './use-host-bots'
import { useHostListingRefresh } from '../host-screen/host-bot-listing-refresh'

const runtime = vi.hoisted(() => ({
  appStateListener: null as ((state: string) => void) | null,
  focus: null as (() => void | (() => void)) | null
}))

vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_type: string, listener: (state: string) => void) => {
      runtime.appStateListener = listener
      return {
        remove: () => {
          if (runtime.appStateListener === listener) {
            runtime.appStateListener = null
          }
        }
      }
    }
  },
  Platform: { OS: 'ios', select: (spec: Record<string, unknown>) => spec.ios ?? spec.default }
}))

vi.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    runtime.focus = callback
  }
}))

vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  getItemAsync: async () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {}
}))

vi.mock('../i18n/use-mobile-translation', () => ({
  useMobileTranslation: () => (_key: string, fallback?: string) => fallback ?? ''
}))

const pairedHostId = 'host-badge-refresh'
const CAPABILITIES = [
  BOTS_MOBILE_RUNTIME_CAPABILITY,
  BOTS_CREATE_RUNTIME_CAPABILITY,
  BOTS_GROUPS_RUNTIME_CAPABILITY
] as const

const makeBot = (id: string, name: string): PhoneBot => ({
  id,
  name,
  folder: id,
  folderWorkspaceId: `fw-${id}`,
  avatar: null,
  avatarColor: undefined,
  avatarOutfit: undefined,
  paused: false,
  agent: 'claude',
  permissionMode: undefined,
  launch: undefined,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  slackApps: undefined,
  linear: null,
  linearWorkspaces: undefined,
  github: null,
  google: undefined,
  lookAround: undefined,
  tidyUp: undefined,
  skillProjects: undefined,
  itemsStale: undefined,
  cancelledWaits: undefined,
  chatSessionId: null,
  chatStartedAt: undefined,
  offerAnswers: undefined,
  acceptedOffers: undefined,
  shareViewer: undefined,
  sharedFrom: undefined,
  createdAt: 1,
  updatedAt: 1
})

function wireAutoResponses(client: FakeRpcClient, state: { needsYou: Record<string, number> }) {
  const answer = (method: string): unknown => {
    if (method === 'status.get') {
      return { capabilities: [...CAPABILITIES], installationId: 'inst-host', runtimeId: 'rt-host' }
    }
    if (method === 'bots.list') {
      return {
        bots: [makeBot('bot-1', 'Helper')],
        botsEnabled: true,
        hideBotCreatedWorkspaces: false,
        needsYou: state.needsYou
      }
    }
    if (method === 'worktree.lineageList') {
      return { lineage: {}, workspaceLineage: {} }
    }
    if (method === 'bots.access.list') {
      return { ok: true, value: [] }
    }
    if (method === 'bots.upNext.unseen') {
      return { unseen: {} }
    }
    if (method === 'folderWorkspace.list') {
      return { folderWorkspaces: [] }
    }
    if (method === 'bots.chats.own') {
      return { chats: {} }
    }
    if (method === 'bots.groups.list') {
      return { groups: [] }
    }
    return {}
  }
  const baseRequest = client.sendRequest.bind(client)
  client.sendRequest = (method, params, options) => {
    const promise = baseRequest(method, params, options)
    const pending = client.requests.at(-1)
    pending?.resolve(rpcSuccess(`rpc-${client.requests.length}`, answer(method)))
    return promise
  }
}

async function flushPending(isDone?: () => boolean): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    if (isDone?.()) {
      return
    }
  }
}

function botsListCount(client: FakeRpcClient): number {
  return client.requests.filter((request) => request.method === 'bots.list').length
}

function renderHost(client: FakeRpcClient, queryClient: QueryClient, onRefresh?: () => void) {
  let latest!: ReturnType<typeof useHostBots>
  function HostPage() {
    latest = useHostBots({
      client,
      pairedHostId,
      connState: 'connected',
      hostCapabilities: CAPABILITIES,
      hostLabel: 'Desktop',
      serverHosts: [],
      confirmedServerHosts: []
    })
    useHostEventRouter(pairedHostId, client)
    useHostListingRefresh({
      hostId: pairedHostId,
      enabled: true,
      refreshWorktrees: onRefresh
    })
    return null
  }
  let view!: ReturnType<typeof create>
  act(() => {
    view = create(
      createElement(QueryClientProvider, { client: queryClient }, createElement(HostPage))
    )
  })
  return {
    get latest() {
      return latest
    },
    unmount: () => act(() => view.unmount())
  }
}

describe('host bot listing live refresh', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    runtime.appStateListener = null
    runtime.focus = null
  })

  it('merges a botsChanged needsYou snapshot immediately, then re-reads on the floor', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] })
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } }
    })
    const client = createFakeRpcClient()
    const state = { needsYou: { 'bot-1': 1 } as Record<string, number> }
    wireAutoResponses(client, state)
    const page = renderHost(client, queryClient)
    await flushPending(() => !page.latest.pending && page.latest.listings.length === 1)
    const stream = client.streams[0]!
    act(() => stream.emit({ type: 'ready' }))
    expect(page.latest.listings[0]?.kind === 'listed' && page.latest.listings[0].needsYou).toEqual({
      'bot-1': 1
    })
    const before = botsListCount(client)
    state.needsYou = {}
    act(() =>
      stream.emit({
        type: 'botsChanged',
        kinds: ['items'],
        needsYou: { counts: {}, at: Date.now() }
      })
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    const listing = page.latest.listings[0]
    expect(listing?.kind === 'listed' && listing.needsYou).toEqual({})
    expect(botsListCount(client)).toBe(before)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    await flushPending(() => botsListCount(client) > before)
    expect(botsListCount(client)).toBe(before + 1)
    expect(page.latest.listings[0]?.kind === 'listed' && page.latest.listings[0].needsYou).toEqual(
      {}
    )
    page.unmount()
    queryClient.clear()
  })

  it('ignores line-only kinds and coalesces relevant bursts with floorMs', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] })
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } }
    })
    const client = createFakeRpcClient()
    const state = { needsYou: { 'bot-1': 1 } as Record<string, number> }
    wireAutoResponses(client, state)
    const page = renderHost(client, queryClient)
    await flushPending(() => !page.latest.pending && page.latest.listings.length === 1)
    const stream = client.streams[0]!
    act(() => stream.emit({ type: 'ready' }))
    const before = botsListCount(client)
    act(() => {
      stream.emit({ type: 'botsChanged', kinds: ['status'] })
      stream.emit({ type: 'botsChanged', kinds: ['chats'] })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500)
    })
    expect(botsListCount(client)).toBe(before)
    act(() => {
      stream.emit({ type: 'botsChanged', kinds: ['bot'] })
      stream.emit({ type: 'botsChanged', kinds: ['bot'] })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    await flushPending(() => botsListCount(client) > before)
    expect(botsListCount(client)).toBe(before + 1)
    page.unmount()
    queryClient.clear()
  })

  it('re-reads listings and worktrees on focus and on returning to the foreground', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] })
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } }
    })
    const client = createFakeRpcClient()
    const state = { needsYou: { 'bot-1': 1 } as Record<string, number> }
    wireAutoResponses(client, state)
    const refreshWorktrees = vi.fn()
    const page = renderHost(client, queryClient, refreshWorktrees)
    await flushPending(() => !page.latest.pending && page.latest.listings.length === 1)
    const focus = runtime.focus!
    const beforeFocus = botsListCount(client)
    act(() => {
      focus()
    })
    await flushPending(() => botsListCount(client) > beforeFocus)
    expect(botsListCount(client)).toBe(beforeFocus + 1)
    expect(refreshWorktrees).toHaveBeenCalledTimes(1)

    const beforeForeground = botsListCount(client)
    act(() => {
      runtime.appStateListener?.('background')
      runtime.appStateListener?.('active')
    })
    await flushPending(() => botsListCount(client) > beforeForeground)
    expect(botsListCount(client)).toBe(beforeForeground + 1)
    expect(refreshWorktrees).toHaveBeenCalledTimes(2)
    page.unmount()
    queryClient.clear()
  })
})
