import { CircleAlert } from 'lucide-react-native'
import { MobileLoadErrorState, MobileStateView } from '../components/feedback/MobileStateView'
import { isLocalOnlyMode } from '../orcam/local-mode-config'
import { MobileOfflineState } from '../components/host-connection/MobileOfflineState'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { ConnectionState } from '../transport/connection/connection-state'

/** Accounts before its first snapshot: connecting, offline, re-pair, failed load or loading. */
export function MobileAccountsLoadState({
  connState,
  hostName,
  error,
  isReading,
  onRetry,
  onReconnect,
  onRepair
}: {
  connState: ConnectionState
  hostName: string
  error: string | null
  isReading: () => boolean
  onRetry: () => void
  onReconnect?: () => void
  onRepair?: () => void
}) {
  const t = useMobileTranslation()
  // A missing host never connects, so its error must not wait behind the connecting spinner.
  if (error && (connState === 'connected' || !hostName)) {
    return (
      <MobileLoadErrorState error={error} onRetry={connState === 'connected' ? onRetry : null} />
    )
  }
  if (isLocalOnlyMode() && connState === 'auth-failed') {
    return (
      <MobileStateView
        icon={CircleAlert}
        title={t('orcam.host.unavailableTitle', 'Local engine reconnecting')}
        message={t(
          'orcam.host.unavailableMessage',
          'Refreshing the local pairing and reconnecting automatically.'
        )}
        action={
          onReconnect || onRepair
            ? {
                label: t('common.offline.reconnect', 'Reconnect'),
                onPress: onReconnect ?? onRepair!
              }
            : null
        }
      />
    )
  }
  if (connState === 'auth-failed' || connState === 'disconnected' || connState === 'reconnecting') {
    return <MobileOfflineState hostName={hostName} />
  }
  if (connState !== 'connected') {
    return (
      <MobileStateView
        loading
        title={
          hostName
            ? t('accounts.screen.connectingTo', 'Connecting to {{name}}…', { name: hostName })
            : t('common.connectingToHost', 'Connecting to your computer…')
        }
      />
    )
  }
  return (
    <MobileStateView
      loading
      onRetry={() => {
        // The slow wait itself asks again for a read that is still out.
        if (!isReading()) {
          onRetry()
        }
      }}
      title={t('accounts.screen.loadingAccounts', 'Loading accounts…')}
    />
  )
}
