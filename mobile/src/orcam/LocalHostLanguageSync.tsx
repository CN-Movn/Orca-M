import { useEffect, useRef } from 'react'
import { useMobileUiLocale } from '../i18n/use-mobile-translation'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { isLocalOnlyMode, ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { writeOrcamHostSettings } from './orcam-rpc'

/** Mirrors the phone's UI language to its local engine so host notifications and errors match. */
export function LocalHostLanguageSync(): null {
  const locale = useMobileUiLocale()
  const { client, state } = useHostClient(ORCAM_LOCAL_HOST_ID)
  const lastSynced = useRef<string | null>(null)

  useEffect(() => {
    if (!isLocalOnlyMode() || !client || state !== 'connected') {
      return
    }
    const key = `${locale}`
    if (lastSynced.current === key) {
      return
    }
    lastSynced.current = key
    void writeOrcamHostSettings(client, { uiLanguage: locale })
      .then((accepted) => {
        if (!accepted && lastSynced.current === key) {
          lastSynced.current = null
        }
      })
      .catch(() => {
        if (lastSynced.current === key) {
          lastSynced.current = null
        }
      })
  }, [client, locale, state])

  return null
}
