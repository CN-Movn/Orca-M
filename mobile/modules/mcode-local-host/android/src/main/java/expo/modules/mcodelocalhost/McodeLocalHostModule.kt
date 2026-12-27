package expo.modules.mcodelocalhost

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class McodeLocalHostModule : Module() {
  private var attachedController: LocalHostController? = null
  private val eventSink: (Map<String, Any?>) -> Unit = { state ->
    sendEvent(EVENT_STATE_CHANGED, state)
  }

  private fun controller(): LocalHostController {
    val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
    val controller = LocalHostController.get(context)
    if (attachedController !== controller) {
      attachedController?.attachEventSink(null)
      controller.attachEventSink(eventSink)
      attachedController = controller
    }
    return controller
  }

  override fun definition() = ModuleDefinition {
    Name("MCodeLocalHost")

    Events(EVENT_STATE_CHANGED)

    OnCreate {
      runCatching { controller() }
    }

    OnDestroy {
      attachedController?.attachEventSink(null)
      attachedController = null
    }

    AsyncFunction("getState") Coroutine { ->
      controller().getState()
    }

    AsyncFunction("ensureRuntimeAndStart") Coroutine { ->
      controller().ensureRuntimeAndStart()
    }

    AsyncFunction("stopOrcad") Coroutine { ->
      controller().stopOrcad()
    }

    AsyncFunction("restartOrcad") Coroutine { ->
      controller().restartOrcad()
    }

    AsyncFunction("refreshAgents") Coroutine { ->
      controller().refreshAgents()
    }

    AsyncFunction("installOrUpdateAgent") Coroutine { agentId: String ->
      controller().installOrUpdateAgent(agentId)
    }

    AsyncFunction("getStoragePaths") Coroutine { ->
      controller().storagePaths()
    }
  }

  companion object {
    const val EVENT_STATE_CHANGED = "mcodeLocalHostStateChanged"
  }
}
