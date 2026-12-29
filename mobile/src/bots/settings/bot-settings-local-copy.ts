import type { Translate } from '../../i18n/mobile-i18n'

export function botDeviceLabel(localOnly: boolean, t: Translate): string {
  return localOnly ? t('orcam.bot.device', 'Device') : t('bots.settings.computer', 'Device')
}

export function botDeleteConfirmMessage(args: {
  localOnly: boolean
  folderPath: string | null | undefined
  hostName: string
  t: Translate
}): string {
  if (args.localOnly) {
    return args.t(
      'orcam.bot.keepFiles',
      'Its local files (soul and memory) will stay on this device.'
    )
  }
  return args.folderPath
    ? args.t(
        'bots.settings.deleteDetail',
        'Its folder stays at {{path}}, with its soul and memory.',
        { path: args.folderPath }
      )
    : args.t(
        'bots.settings.deleteDetailNoPath',
        'Its folder stays on {{host}}, with its soul and memory.',
        { host: args.hostName }
      )
}
