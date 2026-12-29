import { MobileMarkdown } from '../components/markdown/MobileMarkdown'
import { useQuery } from '@tanstack/react-query'
import { File, Paths, Directory } from 'expo-file-system'
import { ChevronLeft, RefreshCw, Share2, X } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, FlatList, Image, Modal, ScrollView, Text, View } from 'react-native'
import { WebView } from 'react-native-webview'
import * as z from 'zod'
import { presentPdf, shareFile } from '../../modules/orca-mobile-web-shell/src'
import { OrcaMLocalHost } from '../../modules/orcam-local-host/src'
import { automationWorkspacesRead } from '../automations/automation-operations'
import { MobileStateView } from '../components/feedback/MobileStateView'
import { ListGroup, ListRow } from '../components/list/ListGroup'
import { NavBar } from '../components/nav-bar/NavBar'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useWindowSafeAreaInsets } from '../layout/side-safe-area'
import { ORCAM_LOCAL_HOST_ID } from '../orcam/local-mode-config'
import { OrcaMEmptyIllustration } from '../orcam/ui/orcam-icon-adapter'
import { spacing } from '../theme/mobile-theme'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { defineRpcOperation, runRpcOperation } from '../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../transport/rpc/rpc-operation-result-reader'

const folders = defineRpcOperation({
  name: 'folderWorkspace.local-artifacts',
  method: 'folderWorkspace.list',
  barrier: 'on-settle',
  acceptance: 'require-result-or-throw',
  read: rpcResultVariant(
    'artifact-folders',
    z.object({ folderWorkspaces: z.array(z.object({ folderPath: z.string() })) })
  )
})
type Item = { name: string; path: string; folder: string }

function localFile(item: Item) {
  return new File('file://' + item.path.split('/').map(encodeURIComponent).join('/'))
}

function staged(item: Item) {
  const cache = new Directory(Paths.cache, 'orcam-exports')
  if (cache.exists) {
    for (const entry of cache.list()) {
      if (
        entry instanceof Directory &&
        /^\d+$/.test(entry.name) &&
        Number(entry.name) < Date.now() - 86400000
      ) {
        entry.delete()
      }
    }
  }
  const dir = new Directory(Paths.cache, 'orcam-exports', String(Date.now()))
  dir.create({ intermediates: true })
  const file = new File(dir, item.name)
  localFile(item).copy(file)
  return file
}

function Preview({ item }: { item: Item }) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const image = /\.(png|jpe?g|webp|gif)$/i.test(item.name)
  const file = localFile(item)
  const text = useQuery({
    queryKey: ['local-preview', item.path],
    gcTime: 0,
    retry: false,
    enabled: !image,
    queryFn: async () => {
      if (file.size > 4 * 1024 * 1024) {
        throw new Error('Large document')
      }
      return file.text()
    }
  })
  if (image) {
    return <Image source={{ uri: file.uri }} resizeMode="contain" style={{ flex: 1 }} />
  }
  if (text.data === undefined) {
    return (
      <MobileStateView
        loading={text.isLoading}
        title={text.isLoading ? '' : t('orcam.artifacts.previewFailed', 'Preview unavailable')}
      />
    )
  }
  if (/\.html?$/i.test(item.name)) {
    return (
      <WebView
        javaScriptEnabled={false}
        allowFileAccess={false}
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'}
        source={{
          html:
            '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; img-src data:; style-src &apos;unsafe-inline&apos;"><meta name="viewport" content="width=device-width">' +
            text.data
        }}
      />
    )
  }
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
      {/\.(?:md|markdown)$/i.test(item.name) ? (
        <MobileMarkdown content={text.data ?? ''} />
      ) : (
        <Text selectable style={{ color: colors.textPrimary }}>
          {text.data}
        </Text>
      )}
    </ScrollView>
  )
}

export function LocalArtifacts({ onClose }: { onClose: () => void }) {
  const { client, clientId, state } = useHostClient(ORCAM_LOCAL_HOST_ID)
  const [selected, select] = useState<Item | null>(null)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const insets = useWindowSafeAreaInsets()
  const query = useQuery({
    queryKey: ['local-artifacts', clientId, state],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const paths: string[] = []
      if (client && state === 'connected') {
        const options = { failWhenDisconnected: true, timeoutMs: 5000 }
        const [folderList, trees] = await Promise.all([
          runRpcOperation(client, folders, undefined, options).catch(() => null),
          automationWorkspacesRead
            .request(client, { limit: 200 }, options)
            .then((reply) => automationWorkspacesRead.interpret(reply))
            .catch(() => null)
        ])
        for (const folder of folderList?.folderWorkspaces ?? []) {
          paths.push(folder.folderPath)
        }
        for (const tree of trees?.worktrees ?? []) {
          const row = z.object({ path: z.string() }).safeParse(tree)
          if (row.success) {
            paths.push(row.data.path)
          }
        }
      }
      return (await OrcaMLocalHost?.listLocalArtifacts(paths)) ?? []
    }
  })
  const back = () => (selected ? select(null) : onClose())
  async function open(item: Item, share = false) {
    try {
      if (!share && !/\.pdf$/i.test(item.name)) {
        select(item)
        return
      }
      const file = staged(item)
      if (share) {
        await shareFile(file.contentUri, file.type || 'application/octet-stream')
      } else {
        await presentPdf(file.contentUri)
      }
    } catch {
      Alert.alert(t('orcam.artifacts.openFailed', 'Unable to open file'), undefined, [
        { text: t('common.ok', 'OK') }
      ])
    }
  }
  return (
    <Modal visible onRequestClose={back} statusBarTranslucent navigationBarTranslucent>
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bgBase,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right
        }}
      >
        <NavBar
          title={selected?.name ?? t('home.more.artifacts', 'Artifacts')}
          leading={
            <NavBarButton
              icon={selected ? ChevronLeft : X}
              accessibilityLabel={t('common.back', 'Back')}
              onPress={back}
            />
          }
          trailing={
            selected ? (
              <NavBarButton
                icon={Share2}
                accessibilityLabel={t('common.share', 'Share')}
                onPress={() => void open(selected, true)}
              />
            ) : (
              <NavBarButton
                icon={RefreshCw}
                accessibilityLabel={t('artifacts.refresh', 'Refresh artifacts')}
                onPress={() => void query.refetch()}
              />
            )
          }
        />
        {selected ? (
          <Preview item={selected} />
        ) : query.data?.length ? (
          <View style={{ paddingHorizontal: spacing.lg, flex: 1 }}>
            <ListGroup>
              <FlatList
                data={query.data}
                keyExtractor={(item) => item.path}
                renderItem={({ item }) => (
                  <ListRow
                    title={item.name}
                    subtitle={item.folder}
                    onPress={() => void open(item)}
                    accessory={
                      <NavBarButton
                        icon={Share2}
                        accessibilityLabel={t('common.share', 'Share')}
                        onPress={() => void open(item, true)}
                      />
                    }
                  />
                )}
              />
            </ListGroup>
          </View>
        ) : (
          <MobileStateView
            loading={query.isLoading}
            iconElement={<OrcaMEmptyIllustration kind="artifacts" size={64} />}
            title={
              query.isError
                ? t('orcam.artifacts.readFailed', 'Unable to read local artifacts')
                : t('orcam.artifacts.empty', 'No local artifacts')
            }
          />
        )}
      </View>
    </Modal>
  )
}
