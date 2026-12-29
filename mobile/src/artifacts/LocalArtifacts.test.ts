import { createElement, type ReactNode } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'

const markdown = '# Artifact title\n\n- first item\n- second item'

vi.mock('react-native', () => ({
  Alert: { alert: () => {} },
  FlatList: (props: {
    data: readonly unknown[]
    keyExtractor?: (item: unknown) => string
    renderItem: (args: { item: unknown; index: number }) => ReactNode
  }) =>
    createElement(
      'FlatList',
      null,
      props.data.map((item, index) =>
        createElement(
          'FlatListItem',
          { key: props.keyExtractor ? props.keyExtractor(item) : String(index) },
          props.renderItem({ item, index })
        )
      )
    ),
  Image: 'Image',
  Modal: 'Modal',
  ScrollView: 'ScrollView',
  Text: 'Text',
  View: 'View'
}))

vi.mock('react-native-webview', () => ({ WebView: 'WebView' }))

vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: { queryKey: readonly unknown[]; queryFn: () => Promise<unknown> }) =>
    options.queryKey[0] === 'local-preview'
      ? { data: markdown, isLoading: false, isError: false, refetch: () => {} }
      : {
          data: [{ name: 'qa-sample.md', path: '/sdcard/Download/qa-sample.md', folder: 'orcam' }],
          isLoading: false,
          isError: false,
          refetch: () => {}
        }
}))

vi.mock('expo-file-system', () => ({
  Directory: class {
    exists = false
    name = ''
    list() {
      return []
    }
    create() {}
    delete() {}
  },
  File: class {
    uri = 'file:///sdcard/Download/qa-sample.md'
    size = markdown.length
    type = 'text/markdown'
    contentUri = this.uri
    constructor(..._parts: unknown[]) {}
    text = async () => markdown
    copy() {}
  },
  Paths: { cache: '/cache' }
}))

vi.mock('../../modules/orca-mobile-web-shell/src', () => ({
  presentPdf: async () => {},
  shareFile: async () => {}
}))

vi.mock('../../modules/orcam-local-host/src', () => ({
  OrcaMLocalHost: {
    listLocalArtifacts: async () => [
      { name: 'qa-sample.md', path: '/sdcard/Download/qa-sample.md', folder: 'orcam' }
    ]
  }
}))

vi.mock('../automations/automation-operations', () => ({
  automationWorkspacesRead: {
    request: async () => ({ ok: true, result: { worktrees: [] } }),
    interpret: () => ({ worktrees: [] })
  }
}))

vi.mock('../transport/connection/host-client-hooks', () => ({
  useHostClient: () => ({ client: null, clientId: 'local', state: 'disconnected' })
}))

vi.mock('../transport/rpc/rpc-operation', () => ({
  defineRpcOperation: () => ({}),
  runRpcOperation: async () => ({})
}))
vi.mock('../transport/rpc/rpc-operation-result-reader', () => ({
  rpcResultVariant: () => undefined
}))

vi.mock('../components/markdown/MobileMarkdown', () => ({
  MobileMarkdown: (props: { content?: string }) => createElement('MobileMarkdown', props)
}))

vi.mock('../components/feedback/MobileStateView', () => ({ MobileStateView: () => null }))
vi.mock('../components/list/ListGroup', () => ({
  ListGroup: ({ children }: { children: ReactNode }) => createElement('ListGroup', null, children),
  ListRow: (props: { title: string; onPress?: () => void }) => createElement('ListRow', props)
}))
vi.mock('../components/nav-bar/NavBar', () => ({ NavBar: () => null }))
vi.mock('../components/nav-bar/NavBarButton', () => ({ NavBarButton: () => null }))
vi.mock('../i18n/use-mobile-translation', () => ({
  useMobileTranslation: () => (_key: string, fallback: string) => fallback
}))
vi.mock('../layout/side-safe-area', () => ({
  useWindowSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 })
}))
vi.mock('../orcam/ui/orcam-icon-adapter', () => ({
  OrcaMEmptyIllustration: () => null
}))
vi.mock('../theme/use-mobile-color-scheme', () => ({
  useMobileColors: () => ({ bgBase: '#fff', textPrimary: '#000' })
}))
vi.mock('lucide-react-native', () => ({
  ChevronLeft: 'ChevronLeft',
  RefreshCw: 'RefreshCw',
  Share2: 'Share2',
  X: 'X'
}))
vi.mock('zod', () => ({
  array: () => ({}),
  object: () => ({ safeParse: () => ({ success: false }) }),
  string: () => ({})
}))

import { LocalArtifacts } from './LocalArtifacts'

let rendered: ReactTestRenderer | null = null

afterEach(() => {
  act(() => rendered?.unmount())
  rendered = null
})

describe('LocalArtifacts markdown preview', () => {
  it('renders a .md artifact through MobileMarkdown with its text', () => {
    act(() => {
      rendered = create(createElement(LocalArtifacts, { onClose: () => {} }))
    })
    const row = rendered!.root.find(
      (node) => String(node.type) === 'ListRow' && node.props.title === 'qa-sample.md'
    )
    act(() => row.props.onPress())
    const preview = rendered!.root.find((node) => String(node.type) === 'MobileMarkdown')
    expect(preview.props.content).toBe(markdown)
  })
})
