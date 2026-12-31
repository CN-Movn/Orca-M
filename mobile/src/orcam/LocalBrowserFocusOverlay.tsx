import { useEffect, useState } from 'react'
import { DeviceEventEmitter, Modal, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { LocalWebViewBrowserPane } from './LocalWebViewBrowserPane'
import {
  ORCAM_LOCAL_BROWSER_FOCUS_EVENT,
  ORCAM_LOCAL_BROWSER_OPEN_EVENT,
  subscribeLocalBrowserEvent
} from './local-browser-bridge'

/**
 * A bot's `tab create` / `tab switch --focus` asks the phone to surface the native WebView tab.
 * The user can close this overlay; the page stays alive in its native tab.
 */
export function LocalBrowserFocusOverlay(): React.JSX.Element {
  const colors = useMobileColors()
  const insets = useSafeAreaInsets()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    return subscribeLocalBrowserEvent(ORCAM_LOCAL_BROWSER_FOCUS_EVENT, (payload) => {
      if (typeof payload !== 'object' || payload === null) {
        return
      }
      const show = (payload as Record<string, unknown>).show
      if (show !== false) {
        setVisible(true)
      }
    })
  }, [])

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(ORCAM_LOCAL_BROWSER_OPEN_EVENT, () => {
      setVisible(true)
    })
    return () => subscription.remove()
  }, [])

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent={false}
      onRequestClose={() => setVisible(false)}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bgBase,
          paddingTop: insets.top,
          paddingBottom: insets.bottom
        }}
      >
        <LocalWebViewBrowserPane overlay onClose={() => setVisible(false)} />
      </View>
    </Modal>
  )
}
