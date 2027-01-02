import { useKeyboardOcclusion } from '../../../platform/keyboard/keyboard-occlusion'
import { hostOs } from '../../../platform/host-os'

// Read where the layout moves, so a keyboard change re-renders those views and not the whole session.
// Expo edge-to-edge keeps window size on IME open; lift input from keyboard height without resizing the desktop PTY.
export function useMobileSessionKeyboardLift(dockBottomInset: number): number {
  const keyboardHeight = useKeyboardOcclusion()
  if (keyboardHeight <= 0) {
    return 0
  }
  // Subtract only the space actually reserved below the input dock.
  return hostOs() === 'ios' ? Math.max(0, keyboardHeight - dockBottomInset) : keyboardHeight
}
