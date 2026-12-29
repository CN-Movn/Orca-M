import { useCallback, useMemo, useState } from 'react'
import { Alert } from 'react-native'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { useHostConnectionInputs } from '../transport/connection/client-context-connection-metrics'
import { useMobileAccountsSnapshot } from '../accounts/use-mobile-accounts-snapshot'
import { useHostAccountSignIn } from '../accounts/sign-in/use-host-account-sign-in'
import { MobileHostAccountSignInSheet } from '../accounts/sign-in/MobileHostAccountSignInSheet'
import { requestProviderAccountSelect } from '../accounts/provider-account-select'
import { getAccountUsageReadings } from '../accounts/usage/usage-selectors'
import { useNow } from '../hooks/use-now'
import { getLocalHostBridge } from './local-host-bridge'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
import { SheetHeader } from '../components/nav-bar/SheetHeader'

type CodexSwitchAccount = {
  id: string
  email: string
  displayName?: string
  workspaceLabel?: string | null
}

export function useLocalCodexAccount(input: {
  fallbackSignedIn?: boolean
  fallbackSummary?: string | null
  onChanged?: () => void
}) {
  const t = useMobileTranslation()
  const host = useHostClient(ORCAM_LOCAL_HOST_ID)
  const connectionInputs = useHostConnectionInputs(ORCAM_LOCAL_HOST_ID)
  const accounts = useMobileAccountsSnapshot({
    hostId: ORCAM_LOCAL_HOST_ID,
    client: host.client,
    connState: host.state,
    lastConnectedAt: connectionInputs.lastConnectedAt
  })
  const [switchOpen, setSwitchOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const now = useNow(60_000, true)

  const signIn = useHostAccountSignIn(host.client, () => {
    void accounts.refresh()
    input.onChanged?.()
  })

  const snapshot = accounts.snapshot
  const codexState = snapshot?.codex
  const activeAccountId = codexState?.activeAccountId ?? null
  const accountsList = codexState?.accounts ?? []
  const activeAccount = activeAccountId
    ? (accountsList.find((account) => account.id === activeAccountId) ?? null)
    : null
  const systemDefault = (
    codexState as
      | {
          systemDefault?: {
            hasAuth?: boolean
            authKind?: string
            email?: string | null
            workspaceLabel?: string | null
          }
        }
      | undefined
  )?.systemDefault
  const snapshotAvailable = snapshot !== null
  const signedIn = snapshotAvailable
    ? activeAccountId
      ? activeAccount !== null
      : systemDefault?.hasAuth === true ||
        (systemDefault?.authKind !== undefined && systemDefault.authKind !== 'none') ||
        input.fallbackSignedIn === true
    : input.fallbackSignedIn === true
  const email =
    activeAccount?.email ??
    systemDefault?.email ??
    (input.fallbackSummary && input.fallbackSummary.includes('@') ? input.fallbackSummary : null)
  const planLabel = activeAccount?.workspaceLabel ?? systemDefault?.workspaceLabel ?? null
  const readingFor = snapshot ? getAccountUsageReadings(snapshot, 'codex') : null
  const limits = readingFor ? readingFor(activeAccount) : null
  const isFetching = limits?.status === 'fetching'

  const startLogin = useCallback(() => {
    if (!host.client || host.state !== 'connected') {
      Alert.alert(
        t('accounts.local.loginFailed', 'Sign-in failed'),
        t('orcam.agents.offline', 'Local engine is offline')
      )
      return
    }
    signIn.start({
      provider: 'codex',
      knownAccountIds: accountsList.map((account) => account.id)
    })
  }, [accountsList, host.client, host.state, signIn, t])

  const selectAccount = useCallback(
    async (accountId: string | null) => {
      if (!host.client || busy) {
        return
      }
      setBusy(true)
      try {
        await requestProviderAccountSelect(host.client, snapshot, 'codex', accountId)
        await accounts.refresh()
        setSwitchOpen(false)
        input.onChanged?.()
      } catch (reason) {
        Alert.alert(
          t('accounts.screen.switchFailed', 'Could not switch account'),
          reason instanceof Error ? reason.message : String(reason)
        )
      } finally {
        setBusy(false)
      }
    },
    [accounts, busy, host.client, input, snapshot, t]
  )

  const logout = useCallback(async () => {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      if (host.client && host.state === 'connected') {
        await requestProviderAccountSelect(host.client, snapshot, 'codex', null).catch(
          () => undefined
        )
      }
      await getLocalHostBridge().logoutAgent('codex')
      if (host.client && host.state === 'connected') {
        await accounts.refresh().catch(() => undefined)
      }
      input.onChanged?.()
    } catch (reason) {
      Alert.alert(
        t('accounts.local.logoutFailed', 'Could not sign out'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setBusy(false)
    }
  }, [accounts, busy, host.client, host.state, input, snapshot, t])

  const overlay = (
    <>
      <MobileHostAccountSignInSheet
        target={signIn.target}
        open={signIn.open}
        view={signIn.view}
        hostName={t('orcam.agents.device', 'This device')}
        onCancel={signIn.cancel}
        onRetry={signIn.start}
        submitCode={signIn.submitCode}
      />
      <CodexSwitchSheet
        visible={switchOpen}
        onClose={() => setSwitchOpen(false)}
        accounts={accountsList}
        activeAccountId={activeAccountId}
        systemDefaultEmail={systemDefault?.email ?? null}
        systemDefaultSignedIn={systemDefault?.hasAuth === true}
        busy={busy}
        onSelect={(accountId) => void selectAccount(accountId)}
      />
    </>
  )

  return useMemo(
    () => ({
      signedIn,
      email,
      planLabel,
      limits,
      isFetching,
      now,
      accounts: accountsList,
      activeAccountId,
      systemDefaultEmail: systemDefault?.email ?? null,
      systemDefaultSignedIn: systemDefault?.hasAuth === true,
      busy,
      startLogin,
      logout,
      openSwitch: () => setSwitchOpen(true),
      switchOpen,
      setSwitchOpen,
      selectAccount,
      overlay
    }),
    [
      accountsList,
      activeAccountId,
      busy,
      email,
      isFetching,
      limits,
      logout,
      now,
      overlay,
      planLabel,
      selectAccount,
      signedIn,
      startLogin,
      switchOpen,
      systemDefault?.email,
      systemDefault?.hasAuth
    ]
  )
}

function CodexSwitchSheet(props: {
  visible: boolean
  onClose: () => void
  accounts: readonly CodexSwitchAccount[]
  activeAccountId: string | null
  systemDefaultEmail: string | null
  systemDefaultSignedIn: boolean
  busy: boolean
  onSelect: (accountId: string | null) => void
}) {
  const t = useMobileTranslation()
  return (
    <BottomDrawer visible={props.visible} onClose={props.onClose}>
      <SheetHeader
        title={t('orcam.agents.switchCodex', 'Switch Codex account')}
        onClose={props.onClose}
      />
      <SectionHeader title={t('orcam.agents.codex', 'Codex accounts')} />
      <ListGroup style={{ marginTop: 8 }}>
        <ListRow
          title={t('accounts.screen.default', 'System default')}
          subtitle={
            props.systemDefaultSignedIn
              ? (props.systemDefaultEmail ??
                t('orcam.agents.agentLogin', 'Use the agent’s own sign-in'))
              : t('orcam.agents.signedOut', 'Signed out')
          }
          selected={props.activeAccountId === null}
          disabled={props.busy}
          onPress={() => props.onSelect(null)}
        />
        {props.accounts.map((account) => (
          <ListRow
            key={account.id}
            title={account.displayName || account.email}
            subtitle={
              [account.email, account.workspaceLabel].filter(Boolean).join(' · ') || undefined
            }
            selected={props.activeAccountId === account.id}
            disabled={props.busy}
            onPress={() => props.onSelect(account.id)}
          />
        ))}
      </ListGroup>
    </BottomDrawer>
  )
}
