import { isLocalOnlyMode } from '../orcam/local-mode-config'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouteHandoff } from '../navigation/route-handoff'
import { ListRow } from '../components/list/ListGroup'
import type { Translate } from '../i18n/mobile-i18n'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import {
  DEFAULT_LINK_OPEN_MODE,
  loadLinkOpenMode,
  saveLinkOpenMode,
  type MobileLinkOpenMode
} from '../storage/preferences'
import { SettingsNote, SettingsScreen, SettingsSection } from './settings-screen-frame'

function linkModeOptions(
  t: Translate
): { value: MobileLinkOpenMode; label: string; subtitle: string }[] {
  return [
    {
      value: 'ask',
      label: t('settings.browserSettingsScreen.askEachTime', 'Ask each time'),
      subtitle: t('settings.browserSettingsScreen.askHint', 'Pick a browser or copy the link')
    },
    {
      value: 'orca-browser',
      label: isLocalOnlyMode()
        ? t('settings.browserSettingsScreen.builtInBrowser', 'Orca-M built-in browser')
        : t('settings.browserSettingsScreen.desktopBrowser', 'Orca browser on desktop'),
      subtitle: isLocalOnlyMode()
        ? t(
            'settings.browserSettingsScreen.builtInHint',
            'Opens pages inside Orca-M; bots can operate them and you can take over'
          )
        : t('settings.browserSettingsScreen.desktopHint', 'Streamed from your computer')
    },
    {
      value: 'phone-browser',
      label: t('settings.browserSettingsScreen.phoneBrowser', 'Phone browser'),
      subtitle: t('settings.browserSettingsScreen.phoneHint', 'Chrome or your default browser')
    }
  ]
}

export default function BrowserSettingsScreen({
  onBack
}: {
  onBack?: () => void
}): React.JSX.Element {
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  const [linkMode, setLinkMode] = useState<MobileLinkOpenMode>(DEFAULT_LINK_OPEN_MODE)
  const [error, setError] = useState<'load' | 'save' | null>(null)
  const options = linkModeOptions(t)
  const selectionRevision = useRef(0)
  const failedSelectionRevision = useRef<number | null>(null)
  const savedMode = useRef<MobileLinkOpenMode>(DEFAULT_LINK_OPEN_MODE)
  const hasSaved = useRef(false)

  useEffect(() => {
    let active = true
    void loadLinkOpenMode().then(
      (mode) => {
        if (!hasSaved.current) {
          savedMode.current = mode
        }
        if (
          active &&
          (selectionRevision.current === 0 ||
            failedSelectionRevision.current === selectionRevision.current)
        ) {
          setLinkMode(savedMode.current)
        }
      },
      () => {
        if (active) {
          setError('load')
        }
      }
    )
    return () => {
      active = false
    }
  }, [])

  const selectLinkMode = useCallback((mode: MobileLinkOpenMode) => {
    setError(null)
    const revision = ++selectionRevision.current
    setLinkMode(mode)
    void saveLinkOpenMode(mode).then(
      () => {
        savedMode.current = mode
        hasSaved.current = true
      },
      () => {
        if (revision === selectionRevision.current) {
          failedSelectionRevision.current = revision
          setLinkMode(savedMode.current)
          setError('save')
        }
      }
    )
  }, [])

  const errorNote = error ? (
    <SettingsNote error>
      {error === 'load'
        ? t(
            'settings.browserSettingsScreen.loadFailed',
            'Could not load browser preferences. Try again.'
          )
        : t(
            'settings.browserSettingsScreen.saveFailed',
            'Could not save browser preferences. Try again.'
          )}
    </SettingsNote>
  ) : null

  return (
    <SettingsScreen
      title={t('settings.browserSettingsScreen.title', 'Browser')}
      onBack={onBack ?? (() => router.back())}
    >
      <SettingsSection
        first
        radioGroup
        title={t('settings.browserSettingsScreen.openLinks', 'Open links')}
        footer={errorNote}
      >
        {options.map((option) => (
          <ListRow
            key={option.value}
            title={option.label}
            subtitle={option.subtitle}
            wrapTitle
            selected={linkMode === option.value}
            onPress={() => selectLinkMode(option.value)}
          />
        ))}
      </SettingsSection>
      {isLocalOnlyMode() ? (
        <SettingsNote>
          {t(
            'settings.browserSettingsScreen.builtInNote',
            'Ordinary web pages open in the built-in browser and bots can operate them while you watch and take over. Some sites, such as Google sign-in, may block embedded WebViews; switch to the phone browser for those.'
          )}
        </SettingsNote>
      ) : null}
    </SettingsScreen>
  )
}
