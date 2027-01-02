import type { ComponentProps, ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MobileNativeChatComposerMenuHost } from './composer/menus/MobileNativeChatComposerMenuHost'
import { liveKeyboardBottomPadStyle } from './composer/use-chat-dismiss-zone'
import { MobileNativeChatPromptCard } from './input/prompts/MobileNativeChatPromptCard'
import { useSessionKeyboardLift } from '../session-keyboard-lift'

/**
 * The chat's root padding subscribes to the keyboard height itself, keeping its children elements
 * untouched when the keyboard opens or closes.
 */
export function NativeChatKeyboardRoot(props: {
  style: StyleProp<ViewStyle>
  testID?: string
  keyboardInset?: number
  children: ReactNode
}) {
  const sessionLift = useSessionKeyboardLift()
  const insets = useSafeAreaInsets()
  const keyboardInset = props.keyboardInset ?? sessionLift
  const bottomPad = keyboardInset > 0 ? keyboardInset + insets.bottom : insets.bottom
  return (
    <MobileNativeChatComposerMenuHost
      testID={props.testID}
      style={[props.style, liveKeyboardBottomPadStyle(bottomPad, insets.bottom)]}
    >
      {props.children}
    </MobileNativeChatComposerMenuHost>
  )
}

type PromptCardProps = ComponentProps<typeof MobileNativeChatPromptCard>

/** Only the prompt card re-renders when the keyboard rises; the transcript list stays put. */
export function NativeChatKeyboardPromptCard(
  props: Omit<PromptCardProps, 'answering'> & { ownsInput: boolean; keyboardInset?: number }
) {
  const { ownsInput, keyboardInset: inset, ...card } = props
  const sessionLift = useSessionKeyboardLift()
  const keyboardInset = inset ?? sessionLift
  return <MobileNativeChatPromptCard {...card} answering={ownsInput && keyboardInset > 0} />
}
