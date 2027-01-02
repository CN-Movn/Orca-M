import type { ComponentProps } from 'react'
import { TransientToast } from '../components/feedback/TransientToast'
import { MobileBrowserTabBody } from '../browser/MobileBrowserTabBody'
import { MobileSessionMarkdownPane } from '../files/session-documents/MobileSessionMarkdownReader'
import { TerminalPaneView } from '../terminal/session/pane-layout/TerminalPaneView'
import { MountedTerminalPanes } from '../terminal/session/pane-layout/mounted-terminal-lru'
import { computeActiveTerminalKeyboardLift } from '../terminal/keyboard/terminal-keyboard-avoidance-lift'
import { terminalPaneKeyboardLayout } from '../terminal/session/pane-layout/mobile-terminal-pane-layout'
import type { MobileSessionActiveContentController } from './mobile-session-active-content-controller'
import { useSessionKeyboardLift } from './session-keyboard-lift'

type Frame = { width: number; height: number }

/** Toast that rides the keyboard: only this leaf subscribes to the keyboard height. */
export function SessionKeyboardToast(props: {
  message: ComponentProps<typeof TransientToast>['message']
}) {
  const lift = useSessionKeyboardLift()
  return <TransientToast message={props.message} bottomInset={0} lift={lift} />
}

export function SessionKeyboardMarkdownPane(
  props: Omit<ComponentProps<typeof MobileSessionMarkdownPane>, 'keyboardLift'>
) {
  const keyboardLift = useSessionKeyboardLift()
  return <MobileSessionMarkdownPane {...props} keyboardLift={keyboardLift} />
}

export function SessionKeyboardBrowserBody(
  props: Omit<ComponentProps<typeof MobileBrowserTabBody>, 'keyboardLift'>
) {
  const keyboardLift = useSessionKeyboardLift()
  return <MobileBrowserTabBody {...props} keyboardLift={keyboardLift} />
}

/** Terminal panes subscribe to the keyboard inset themselves, leaving the chat subtree alone. */
export function SessionKeyboardTerminalPanes(props: {
  controller: MobileSessionActiveContentController
  paneFrame: Frame
  paneDirection: 'row' | 'column'
  terminalSplitActive: boolean
  handleTerminalOpenUrl: (handle: string, url: string) => void
}) {
  const { controller, paneFrame, paneDirection, terminalSplitActive, handleTerminalOpenUrl } = props
  const keyboardLift = useSessionKeyboardLift()
  const { terminals } = controller.terminalState
  const { terminalTextScale, terminalFontStyle } = controller.terminalPreferences
  const { commitPinchedTextScale } = controller.preferenceFocus
  const { activeHandle } = controller.tabState
  const {
    notifyTerminalPaneFrame,
    handleTerminalInteraction,
    handleTerminalTap,
    setTerminalWebViewRef,
    handleTerminalWebReady
  } = controller.terminalWebview
  const { visibleTerminalHandles } = controller.visiblePanes
  const { notifyTerminalCellBoxChange } = controller.keyboardState
  const { handleTerminalInput, handleTerminalQueryReply } = controller.terminalInput
  const {
    handleSelectionMode,
    handleSelectionCopy,
    handleSelectionEvicted,
    handleClipboardWrite,
    handleModesChanged,
    handleKeyboardAvoidanceMetrics,
    handleHaptic
  } = controller.accessorySelection
  const { handleFileTap } = controller.fileActions
  const { releaseTerminalDocument } = controller.subscriptions
  const activeTerminalKeyboardLift = computeActiveTerminalKeyboardLift({
    keyboardLift,
    metrics: activeHandle
      ? controller.terminalState.terminalKeyboardMetrics.get(activeHandle)
      : undefined,
    terminalFrameHeight:
      (activeHandle
        ? controller.panes.getTerminalPaneViewport(activeHandle).terminalFrameRef.current?.height
        : null) ??
      controller.panes.terminalFrameRef.current?.height ??
      0
  })
  return (
    <MountedTerminalPanes terminals={terminals} visibleHandles={visibleTerminalHandles}>
      {(terminal) => (
        <TerminalPaneView
          key={terminal.handle}
          handle={terminal.handle}
          active={terminal.handle === activeHandle}
          visible={visibleTerminalHandles.includes(terminal.handle)}
          splitIndex={
            terminalSplitActive && visibleTerminalHandles.includes(terminal.handle)
              ? visibleTerminalHandles.indexOf(terminal.handle)
              : undefined
          }
          splitDirection={paneDirection}
          splitFrame={paneFrame}
          keyboardInset={keyboardLift}
          title={terminal.title}
          onFrame={notifyTerminalPaneFrame}
          keyboardLift={
            terminal.handle !== activeHandle &&
            !(terminalSplitActive && visibleTerminalHandles.includes(terminal.handle))
              ? 0
              : terminalSplitActive
                ? computeActiveTerminalKeyboardLift({
                    keyboardLift: terminalPaneKeyboardLayout(
                      paneFrame,
                      paneDirection,
                      visibleTerminalHandles.indexOf(terminal.handle),
                      keyboardLift
                    ).occlusion,
                    metrics: controller.terminalState.terminalKeyboardMetrics.get(terminal.handle),
                    terminalFrameHeight:
                      controller.panes.getTerminalPaneViewport(terminal.handle).terminalFrameRef
                        .current?.height ?? 0
                  })
                : activeTerminalKeyboardLift
          }
          terminalTheme={terminal.terminalTheme}
          hostSettings={controller.hostSettings.terminalHostSettings}
          textScale={terminalTextScale}
          fontStyle={terminalFontStyle}
          onTextScaleChange={commitPinchedTextScale}
          onRef={setTerminalWebViewRef}
          onDocumentReleased={releaseTerminalDocument}
          onWebReady={handleTerminalWebReady}
          onCellBoxChange={notifyTerminalCellBoxChange}
          onSelectionMode={handleSelectionMode}
          onSelectionCopy={handleSelectionCopy}
          onSelectionEvicted={handleSelectionEvicted}
          onClipboardWrite={handleClipboardWrite}
          onModesChanged={handleModesChanged}
          onKeyboardAvoidanceMetrics={handleKeyboardAvoidanceMetrics}
          onHaptic={handleHaptic}
          onTerminalInput={handleTerminalInput}
          onTerminalQueryReply={handleTerminalQueryReply}
          onTerminalInteraction={handleTerminalInteraction}
          onTerminalTap={handleTerminalTap}
          onFileTap={handleFileTap}
          onOpenUrl={handleTerminalOpenUrl}
        />
      )}
    </MountedTerminalPanes>
  )
}
