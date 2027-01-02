// Settings › Connectors: the desktop's BotConnectorsSection as a page inside the bot's settings, from the same
// list in its order: each Slack workspace, Linear workspace and GitHub org, Google, Webhooks, each app signed in
// through Composio, then the apps the bot has as tools.
import { useEffect, useState, type ReactNode } from 'react'
import { CircleUserRound, Plus } from 'lucide-react-native'
import { botLinearWorkspaces, botSlackApps } from '../../../../src/shared/bot-types'
import type { BotUpdateParams } from '../../../../src/shared/rpc-contract/bots-params'
import { ListRow, LIST_LEADING_INSET } from '../../components/list/ListGroup'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useBackClaim } from '../../navigation/use-back-claim'
import { useRouteHandoff } from '../../navigation/route-handoff'
import {
  rereadMobileComposio,
  useMobileComposio
} from '../../session/native-chat/transcript/bot-cards/mobile-composio-store'
import { SettingsSection } from '../../settings/settings-screen-frame'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { useHostBotsEntry } from '../core/host-bot-store'
import { memberRemoval } from '../core/bot-sheet-operations'
import type { PhoneBot } from '../core/host-bots-operations'
import type { BotAccessRequests } from '../access/use-bot-access-requests'
import { useMobileBotWebhookSettings } from '../webhooks/MobileBotWebhooks'
import { MobileBotConnectorsAddPage } from './MobileBotConnectorsAddPage'
import { connectorPageDepth, connectorPageLevel, type ConnectorPage } from './connector-pages'
import { useTeammateConnection } from './use-teammate-connection'
import type { SettingsFeature } from '../settings/MobileBotSettingsRoot'
import { MobileBotConnectorAccountPage } from './MobileBotConnectorAccountPages'
import { usePhoneGoogleStatus } from './phone-google-accounts'
import {
  usePhoneGitHubAccount,
  usePhoneIMessage,
  usePhoneLinearAccount
} from './use-phone-connector-account'
import { useRouteCapability } from '../../worktree/execution-hosts/use-route-capability'
import { BOTS_CHAT_APP_PEOPLE_RUNTIME_CAPABILITY } from '../../../../src/shared/bot-runtime-capabilities'
import { MobileBotWhoCanAskPage } from '../access/MobileBotWhoCanAskPage'
import { connectorNames, connectorRows } from './connector-entry-rows'
import { MobileBotSlackPage } from './MobileBotSlackPage'
import { MobileBotSlackSetup } from './MobileBotSlackSetup'
import { otherSlackTeams } from '../../../../src/shared/bots/connectors/bot-slack-setup-teams'
import { usePhoneBotSlack } from './use-phone-bot-slack'
import { MobileBotConnectorToolPages } from './MobileBotConnectorToolPages'
import { useBotToolsPage } from '../tools/use-bot-tools-page'
import { PushLevels } from '../../components/bottom-drawer/BottomDrawer'

type ConnectorsContext = {
  client: RpcClient | null
  routeBot: { reads: number; bot: PhoneBot; hostKey: string; applyBot: (bot: PhoneBot) => void }
  showToast: (message: string, durationMs?: number) => void
  online: boolean
  hostName: string
  onAskInChat?: ((draft: string) => void) | null
  accessRequests: BotAccessRequests | null
}

/** What Slack's page needs from Settings: the bot shaped for the access confirm, and removing a person. */
type ConnectorsActions = {
  accessBot: Parameters<typeof MobileBotSlackPage>[0]['accessBot']
  /** Settings' own save: a connector's page stops one person asking, turns it on or removes it. */
  save: (updates: BotUpdateParams['updates']) => Promise<boolean>
  /** Settings' own save state, so a pending save locks the people page too. */
  locked: boolean
  setSaving: (saving: boolean) => void
  /** The page Connectors opens on, from outside Settings; read as it mounts. */
  initialPage?: ConnectorPage
}

type Page = ConnectorPage

/** The Settings row and, while open, the page that replaces Settings (or Webhooks, opened from it). */
export function useMobileBotConnectorSettings(
  settings: ConnectorsContext,
  banner: ReactNode,
  actions: ConnectorsActions
): SettingsFeature {
  const t = useMobileTranslation()
  // The page Connectors mounts on, while open.
  const [open, setOpen] = useState<ConnectorPage | null>(actions.initialPage ?? null)
  const webhooks = useMobileBotWebhookSettings(settings, banner)
  if (webhooks.page) {
    return { rows: [], page: webhooks.page }
  }
  const names = connectorNames(settings.routeBot.bot, webhooks.row !== null, t)
  const row = (
    <ListRow
      title={t('settings.bots.connectors', 'Connectors')}
      subtitle={names.length > 0 ? names.join(', ') : undefined}
      subtitleLines={1}
      navigates
      onPress={() => setOpen({ kind: 'list' })}
    />
  )
  return {
    // Access's first row, as on the desktop.
    rows: [{ key: 'connectors', group: 'access', node: row }],
    page: open ? (
      <ConnectorsPage
        {...settings}
        {...actions}
        banner={banner}
        webhooksRow={webhooks.row}
        initialPage={open}
        onBack={() => setOpen(null)}
      />
    ) : null
  }
}

function useHostOrcaAccountSignedOut(client: RpcClient | null): boolean {
  const [signedOut, setSignedOut] = useState(false)
  useEffect(() => {
    if (!client) {
      setSignedOut(false)
      return undefined
    }
    let live = true
    const accept = (value: unknown) => {
      if (!live || !value || typeof value !== 'object') {
        return
      }
      const state = (value as { state?: unknown }).state
      setSignedOut(state === 'signed-out' || state === 'reconnect-required')
    }
    const unsubscribe = client.subscribe('orcaAccount.subscribe', null, (payload) => {
      if (!payload || typeof payload !== 'object') {
        return
      }
      const message = payload as { type?: unknown; status?: unknown }
      if (message.type === 'ready' || message.type === 'status') {
        accept(message.status)
      }
    })
    void client
      .sendRequest('orcaAccount.status')
      .then((reply) => {
        if (reply.ok) {
          accept(reply.result)
        }
      })
      .catch(() => undefined)
    return () => {
      live = false
      unsubscribe()
    }
  }, [client])
  return signedOut
}

function ConnectorsPage(
  props: ConnectorsContext &
    ConnectorsActions & { banner: ReactNode; webhooksRow: ReactNode; onBack: () => void }
) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  const { bot, reads, hostKey } = props.routeBot
  const [page, setPage] = useState<Page>(props.initialPage ?? { kind: 'list' })
  const setConnection = useTeammateConnection(props)
  const chatApps = useRouteCapability(BOTS_CHAT_APP_PEOPLE_RUNTIME_CAPABILITY)
  const iMessage = usePhoneIMessage(props.client, hostKey, chatApps, reads)
  const list = () => setPage({ kind: 'list' })
  useBackClaim(
    page.kind === 'list' || page.kind === 'people'
      ? () => {
          ;(page.kind === 'list' ? props.onBack : list)()
          return true
        }
      : null
  )
  const slackApps = botSlackApps(bot)
  const slack = usePhoneBotSlack(
    props.client,
    hostKey,
    bot.id,
    reads,
    slackApps.length > 0 || bot.slackPending !== undefined || page.kind === 'slack-setup'
  )
  const linearPages = page.kind === 'linear' || page.kind === 'linear-setup'
  const linear = usePhoneLinearAccount(
    props.client,
    hostKey,
    botLinearWorkspaces(bot).length > 0 || linearPages,
    reads
  )
  const github = usePhoneGitHubAccount(
    props.client,
    hostKey,
    bot.github !== null ||
      page.kind === 'github' ||
      page.kind === 'github-setup' ||
      page.kind === 'add',
    reads
  )
  const google = usePhoneGoogleStatus(
    props.client,
    hostKey,
    bot.google === true || page.kind.startsWith('google'),
    reads
  )
  const composio = useMobileComposio(props.client, hostKey, bot.id)
  // Only the apps' URL servers are checked, as the desktop's Connectors does.
  const tools = useBotToolsPage(props.client, bot.id, 'apps', reads, hostKey)
  const hostBotsEntry = useHostBotsEntry(hostKey)
  const hostBots = hostBotsEntry?.bots ?? []
  const githubState = github.view.status === 'ready' ? github.view.value : null
  const githubInstallUrl = githubState?.installUrl ?? null
  const accountSignedOut = useHostOrcaAccountSignedOut(props.client)
  const signedOut =
    accountSignedOut ||
    (slack.view.status === 'failed' && slack.view.error === 'signed_out') ||
    (linear.view.status === 'failed' && linear.view.error === 'signed_out') ||
    (github.view.status === 'failed' && github.view.error === 'signed_out')

  // Each connector page slides in over the one it opened from.
  const levelNode = (): ReactNode => {
    if (page.kind === 'slack-setup') {
      return (
        <MobileBotSlackSetup
          client={props.client}
          botId={bot.id}
          botName={bot.name}
          teamId={page.teamId}
          inSlack={slackApps.length > 0}
          // The workspaces a later bot reuses: those other bots on this host are in.
          knownTeams={otherSlackTeams(hostBots, bot)}
          hostBots={hostBots}
          slack={slack}
          hostName={props.hostName}
          online={props.online}
          banner={props.banner}
          showToast={props.showToast}
          onClose={() => setPage(page.from)}
          onInstalled={(teamId) => setPage({ kind: 'slack', teamId })}
        />
      )
    }
    if (page.kind === 'slack') {
      return (
        <MobileBotSlackPage
          client={props.client}
          bot={bot}
          accessBot={props.accessBot}
          teamId={page.teamId}
          slack={slack}
          access={props.accessRequests}
          hostName={props.hostName}
          online={props.online}
          banner={props.banner}
          showToast={props.showToast}
          removeMember={(member) => void props.save(memberRemoval(member))}
          onBack={list}
          onSetUp={(teamId) => setPage({ kind: 'slack-setup', teamId, from: page })}
        />
      )
    }
    if (page.kind === 'tool' || page.kind === 'add-tool') {
      return (
        <MobileBotConnectorToolPages
          page={page}
          setPage={setPage}
          client={props.client}
          bot={bot}
          tools={tools}
          hostName={props.hostName}
          online={props.online}
          banner={props.banner}
          showToast={props.showToast}
        />
      )
    }
    if (page.kind === 'people') {
      return (
        <MobileBotWhoCanAskPage
          bot={{ ...bot, ...props.accessBot }}
          client={props.client}
          access={props.accessRequests}
          online={props.online}
          locked={props.locked}
          banner={props.banner}
          hostName={props.hostName}
          only={page.key}
          routeBot={props.routeBot}
          onBack={{ label: t('settings.bots.connectors', 'Connectors'), onPress: list }}
          save={props.save}
          setSaving={props.setSaving}
          showToast={props.showToast}
        />
      )
    }
    if (page.kind !== 'list' && page.kind !== 'add') {
      return (
        <MobileBotConnectorAccountPage
          page={page}
          setPage={setPage}
          client={props.client}
          bot={bot}
          accessBot={props.accessBot}
          hostKey={hostKey}
          hostBots={hostBots}
          access={props.accessRequests}
          hostName={props.hostName}
          online={props.online}
          banner={props.banner}
          showToast={props.showToast}
          save={props.save}
          setConnection={setConnection}
          removeMember={(member) => void props.save(memberRemoval(member))}
          onAskInChat={props.onAskInChat}
          linear={linear}
          github={github}
          google={google}
          composio={composio}
        />
      )
    }
    if (page.kind === 'add') {
      return (
        <MobileBotConnectorsAddPage
          client={props.client}
          bot={bot}
          online={props.online}
          banner={props.banner}
          page={page}
          setPage={setPage}
          tools={tools}
          composio={composio}
          githubInstallUrl={githubInstallUrl}
          hasWebhooks={props.webhooksRow !== null}
          onAskInChat={props.onAskInChat}
        />
      )
    }

    const iMessageCard = iMessage.view.status === 'ready' ? iMessage.view.value : null
    const rows = connectorRows({
      bot,
      slack: slack.view,
      linear: linear.view,
      githubState,
      googleEmails: (google.status?.accounts ?? []).map((account) => account.email),
      composio,
      iMessage: iMessageCard?.botId === bot.id ? iMessageCard : null,
      tools: tools.tools ? { own: tools.tools.own, problems: tools.problems } : null,
      webhooksRow: props.webhooksRow,
      rereadComposio: () => rereadMobileComposio(hostKey, bot.id),
      hostName: props.hostName,
      teamsOff: hostBotsEntry?.teams === false,
      online: props.online,
      setPage,
      save: props.online ? props.save : null,
      setConnection,
      t,
      colors
    })
    return (
      <>
        <SheetHeader
          title={t('settings.bots.connectors', 'Connectors')}
          onBack={{ label: t('bots.lookAround.back', 'Back to Settings'), onPress: props.onBack }}
        />
        {props.banner}
        {signedOut ? (
          <SettingsSection first>
            <ListRow
              leading={<CircleUserRound size={18} color={colors.accentBlue} />}
              accent
              title={t('orcam.account.signIn', 'Sign in to Orca Cloud')}
              subtitle={t(
                'orcam.account.connectorsSignedOut',
                'Sign in so this computer can connect GitHub, Linear, Slack and Webhooks.'
              )}
              navigates
              onPress={() => router.push('/orcam-account')}
            />
          </SettingsSection>
        ) : null}
        <SettingsSection first={!signedOut} separatorInset={LIST_LEADING_INSET}>
          {rows}
          <ListRow
            key="add"
            leading={<Plus size={18} color={colors.textMuted} />}
            title={t('settings.bots.addConnector', 'Add a connector')}
            onPress={() => setPage({ kind: 'add' })}
          />
        </SettingsSection>
      </>
    )
  }
  return (
    <PushLevels level={connectorPageLevel(page)} depth={connectorPageDepth(page)}>
      {levelNode()}
    </PushLevels>
  )
}
