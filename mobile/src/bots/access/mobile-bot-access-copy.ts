// The shared Who can ask and Request access wording in the phone's language; the shared table's
// English is each key's fallback, and the desktop's bots.access keys carry the translations.
import {
  BOT_ACCESS_COPY,
  botAccessPlace,
  type BotAccessCopyId,
  type BotAccessHost
} from '#shared/bots/access/bot-access-copy'
import type { Translate } from '../../i18n/mobile-i18n'
import { formatList } from '../../i18n/list-format'

const FALLBACK_COPY: Readonly<Record<string, string>> = {
  fixOnlyMeAction: 'Keep only me',
  fixOnlyMeConfirm: 'Keep {{name}} for yourself?',
  fixOnlyMeConfirmDetail:
    '{{people}} will no longer be able to ask {{name}}. Giving them access again will ask you first.',
  fixOnlyMeFailed: 'Could not remove {{names}}. Try again',
  fixAskConfirm: 'Ask for approval again?',
  fixAskDetail: '{{name}} asks you before tools that need approval.',
  fixAskDetailCodex: 'Codex asks you before commands that need approval.',
  fixAskAction: 'Ask for approval'
}

export function mobileBotAccessCopy(
  t: Translate,
  id: BotAccessCopyId | string,
  values: Record<string, string | number> = {}
): string {
  const fallback = (BOT_ACCESS_COPY as Record<string, string>)[id] ?? FALLBACK_COPY[id] ?? id
  return t(`bots.access.${id}`, fallback, values)
}

/** {{computer}} and {{there}} for the bot's host, in the phone's language. */
export function mobileBotAccessPlace(
  t: Translate,
  host: BotAccessHost
): { computer: string; there: string } {
  return botAccessPlace(host, (id) => mobileBotAccessCopy(t, id))
}

export function mobileBotAccessNames(
  t: Translate,
  names: readonly string[],
  intlLocale: string
): string {
  return formatList(t, names, intlLocale, { type: 'conjunction', style: 'narrow' })
}
