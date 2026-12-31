package com.movn.orcam.host.browser

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OrcaMLocalBrowserModule : Module() {
  private fun manager(): LocalWebViewBrowserManager {
    val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
    return LocalWebViewBrowserManager.get(context)
  }

  override fun definition() = ModuleDefinition {
    Name("OrcaMLocalBrowser")

    Events(
      LocalWebViewBrowserManager.EVENT_FOCUS,
      LocalWebViewBrowserManager.EVENT_STATE_CHANGED,
    )

    OnCreate {
      runCatching {
        manager().setEventSink { eventName, payload -> sendEvent(eventName, payload) }
      }
    }

    OnDestroy {
      runCatching { manager().setEventSink(null) }
    }

    AsyncFunction("getBrowserState") Coroutine { -> manager().uiState() }

    AsyncFunction("openTab") Coroutine { url: String ->
      manager().uiOpenTab(url)
      manager().uiState()
    }

    AsyncFunction("navigate") Coroutine { url: String ->
      manager().uiNavigate(url)
      manager().uiState()
    }

    AsyncFunction("goBack") Coroutine { -> manager().uiGoBack() }
    AsyncFunction("goForward") Coroutine { -> manager().uiGoForward() }
    AsyncFunction("reload") Coroutine { -> manager().uiReload() }
    AsyncFunction("stop") Coroutine { -> manager().uiStop() }
    AsyncFunction("switchTab") Coroutine { id: String -> manager().uiSwitchTab(id) }
    AsyncFunction("closeTab") Coroutine { id: String -> manager().uiCloseTab(id) }
    AsyncFunction("answerDialog") Coroutine { accept: Boolean, text: String -> manager().uiDialogAnswer(accept, text.ifEmpty { null }) }

    View(OrcaMLocalBrowserView::class) {
      OnViewDestroys { view: OrcaMLocalBrowserView -> view.destroyHost() }
    }
  }
}
