import type { Translate } from '../../i18n/mobile-i18n'

export type HomeUsageEmptyCopy = {
  message: string
  actionLabel: string | null
}

export function homeUsageEmptyCopy(t: Translate, localOnly: boolean): HomeUsageEmptyCopy {
  if (localOnly) {
    return {
      message: t(
        'home.usage.localAgentsPrompt',
        'Sign in or configure an agent in Settings → Agents.'
      ),
      actionLabel: t('home.usage.openAgents', 'Open Agents')
    }
  }
  return {
    message: t(
      'home.usage.addAccountsOnComputer',
      'Add accounts in Orca on your computer, in Settings → Accounts.'
    ),
    actionLabel: null
  }
}

export function homeUsageDisconnectedCopy(
  t: Translate,
  localOnly: boolean,
  desktop: string
): string {
  return localOnly
    ? t('home.usage.connectLocal', 'Waiting for the local engine to connect.')
    : t('home.usage.connectDesktop', 'Connect {{desktop}} to see agent account usage.', {
        desktop
      })
}
