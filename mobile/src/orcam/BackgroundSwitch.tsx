import { requireOptionalNativeModule } from 'expo-modules-core'
import { useEffect, useState } from 'react'
import { MobileSwitch } from '../components/controls/MobileSwitch'
import { Alert } from 'react-native'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'

const background = requireOptionalNativeModule<{
  backgroundEnabled(): Promise<boolean>
  setBackgroundEnabled(enabled: boolean): Promise<boolean>
}>('OrcaMLocalHost')
export function BackgroundSwitch() {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const t = useMobileTranslation()
  const title = t('orcam.agents.keepAwake', 'Allow background keep-alive and auto-restart')
  const subtitle = enabled
    ? t(
        'orcam.agents.keepAwakeOnHint',
        'The engine can keep running in the background after you close the app and restarts after an unexpected exit.'
      )
    : t(
        'orcam.agents.keepAwakeOffHint',
        'Closing or removing the app from recents stops the local engine; it will not come back on its own.'
      )
  useEffect(() => {
    void background
      ?.backgroundEnabled?.()
      .then(setEnabled)
      .catch(() => setEnabled(null))
  }, [])
  if (!background || enabled === null) {
    return null
  }
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      wrapTitle
      accessory={
        <MobileSwitch
          accessibilityLabel={title}
          value={enabled}
          disabled={saving}
          onValueChange={(next) => {
            setSaving(true)
            setEnabled(next)
            void background
              .setBackgroundEnabled(next)
              .catch(() => {
                setEnabled(!next)
                Alert.alert(
                  t(
                    'orcam.agents.backgroundFailed',
                    'Could not change background settings. Check notification permissions and free space.'
                  )
                )
              })
              .finally(() => setSaving(false))
          }}
        />
      }
    />
  )
}
