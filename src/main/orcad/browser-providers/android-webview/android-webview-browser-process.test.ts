import { createServer, type Server } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { RuntimeBrowserCommandHost } from '../../../runtime/browser/commands/browser-command-contracts'
import { resolveOrcadBrowserProvider } from '../orcad-browser-provider'

type Recorded = { action: string; params: Record<string, unknown> }

const servers: Server[] = []
const dirs: string[] = []

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections()
          server.close(() => resolve())
        })
    )
  )
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

async function startBridge(token: string): Promise<{
  url: string
  calls: Recorded[]
  respond: (action: string, result: unknown) => void
}> {
  const calls: Recorded[] = []
  const responses = new Map<string, unknown>()
  const respond = (action: string): unknown => {
    if (action === 'ping') {
      return { pong: true }
    }
    return responses.get(action) ?? { ok: true }
  }
  const server = createServer((request, response) => {
    if (request.headers.authorization !== `Bearer ${token}`) {
      response.writeHead(200).end(JSON.stringify({ ok: false, error: { code: 'unauthorized' } }))
      return
    }
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Recorded
      calls.push(body)
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ ok: true, result: respond(body.action) }))
    })
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('bridge did not bind')
  }
  return {
    url: `http://127.0.0.1:${address.port}`,
    calls,
    respond: (action, result) => {
      responses.set(action, result)
    }
  }
}

function hostStub(): {
  host: RuntimeBrowserCommandHost
  focused: string[]
  active: string[]
} {
  const focused: string[] = []
  const active: string[] = []
  const host = {
    getRuntimeBrowserPageRegistry: () => ({
      everyPage: () => [],
      pagesOf: () => [],
      pagesNamed: () => [],
      getPage: () => undefined,
      selectedPage: () => null
    }),
    getBrowserHostRequestRegistry: () => ({ hasVolunteer: () => false }),
    getBrowserHostLeaseRegistry: () => ({ everyLease: () => [] }),
    resolveBrowserWorkspace: async (selector: string) => ({ id: selector.replace(/^id:/, '') }),
    markHeadlessBrowserSessionTabActive: async (worktreeId: string, pageId: string) => {
      active.push(`${worktreeId}/${pageId}`)
    },
    notifyHeadlessBrowserSessionTabsChanged: (worktreeId: string) => {
      focused.push(worktreeId)
    },
    retireRuntimeOwnedBrowserSessionTab: () => undefined,
    markBrowserDefaultProfileSet: () => undefined
  } as unknown as RuntimeBrowserCommandHost
  return { host, focused, active }
}

describe('Android WebView orcad browser provider', () => {
  it('resolves from bridge env ahead of Electron and publishes visible session tabs', async () => {
    const token = 't'.repeat(64)
    const bridge = await startBridge(token)
    bridge.respond('tabCreate', {
      browserPageId: 'page-1',
      url: 'https://example.com/',
      title: 'Example',
      loading: false,
      canGoBack: false,
      canGoForward: false,
      active: true,
      index: 0
    })
    bridge.respond('snapshot', {
      tree: '- @e1 link "Example Domain"',
      refs: [{ ref: '@e1', role: 'link', name: 'Example Domain' }],
      url: 'https://example.com/',
      title: 'Example'
    })
    const dir = await mkdtemp(join(tmpdir(), 'orcam-android-browser-'))
    dirs.push(dir)
    const provider = await resolveOrcadBrowserProvider({
      userDataPath: dir,
      environment: {
        ORCAM_BROWSER_BRIDGE_URL: bridge.url,
        ORCAM_BROWSER_BRIDGE_TOKEN: token,
        ORCA_BROWSER_EXECUTABLE: '/nonexistent/chromium'
      },
      resolveInstalledElectronExecutable: async () => '/nonexistent/orca'
    })
    expect(provider?.kind).toBe('android-webview')
    expect(provider?.tabsVisibleToClients).toBe(true)
    expect(provider?.isAvailable()).toBe(true)

    const { host, active } = hostStub()
    const commands = provider!.factory(host)
    await expect(
      commands.browserTabCreate({ url: 'https://example.com', worktree: 'id:w1' }, { agent: true })
    ).resolves.toEqual({ browserPageId: 'page-1' })
    expect(active).toEqual(['w1/page-1'])
    expect(provider!.getWorktreeIdForTab('page-1')).toBe('w1')
    expect(provider!.listEngineSessionTabs('w1')).toEqual([
      expect.objectContaining({
        type: 'browser',
        browserPageId: 'page-1',
        url: 'https://example.com/',
        isActive: true
      })
    ])
    expect(bridge.calls.some((call) => call.action === 'focusTab')).toBe(true)

    const snapshot = await commands.browserSnapshot({ worktree: 'id:w1' })
    expect(snapshot).toMatchObject({
      browserPageId: 'page-1',
      snapshot: '- @e1 link "Example Domain"',
      refs: [{ ref: '@e1', role: 'link', name: 'Example Domain' }]
    })
    await provider!.stop()
    expect(provider!.isAvailable()).toBe(false)
  })

  it('reports unsupported desktop capabilities instead of pretending they work', async () => {
    const token = 's'.repeat(64)
    const bridge = await startBridge(token)
    const dir = await mkdtemp(join(tmpdir(), 'orcam-android-browser-'))
    dirs.push(dir)
    const provider = await resolveOrcadBrowserProvider({
      userDataPath: dir,
      environment: {
        ORCAM_BROWSER_BRIDGE_URL: bridge.url,
        ORCAM_BROWSER_BRIDGE_TOKEN: token
      }
    })
    const { host } = hostStub()
    const commands = provider!.factory(host)
    await expect(commands.browserPdf({ worktree: 'id:w1' })).rejects.toMatchObject({
      code: 'browser_command_unavailable'
    })
    await expect(commands.browserScreencast({ worktree: 'id:w1' }, {})).rejects.toMatchObject({
      code: 'browser_screencast_unavailable'
    })
    await provider!.stop()
  })
})
