package com.movn.orcam.host

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OrcaMLocalHostModule : Module() {
  private var attachedController: LocalHostController? = null
  private val eventSink: (Map<String, Any?>) -> Unit = { state ->
    sendEvent(EVENT_STATE_CHANGED, state)
  }
  private val cliProgressSink: (Map<String, Any?>) -> Unit = { progress ->
    sendEvent(EVENT_CLI_INSTALL_PROGRESS, progress)
  }

  private fun controller(): LocalHostController {
    val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
    val controller = LocalHostController.get(context)
    if (attachedController !== controller) {
      attachedController?.attachEventSink(null)
      attachedController?.attachCliProgressSink(null)
      controller.installs.sink = { sendEvent("orcamAgentInstallQueueChanged", it) }
      controller.attachEventSink(eventSink)
      controller.attachCliProgressSink(cliProgressSink)
      attachedController = controller
    }
    return controller
  }

  override fun definition() = ModuleDefinition {
    Name("OrcaMLocalHost")

    Events("orcamAgentInstallQueueChanged", EVENT_STATE_CHANGED, EVENT_CLI_INSTALL_PROGRESS)

    OnCreate {
      runCatching { controller() }
    }

    OnDestroy {
      attachedController?.installs?.sink = null
      attachedController?.attachEventSink(null)
      attachedController?.attachCliProgressSink(null)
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

    AsyncFunction("getLogs") Coroutine { ->
      controller().getLogs()
    }

    AsyncFunction("refreshAgents") Coroutine { ->
      controller().refreshAgents()
    }

    AsyncFunction("refreshNotification") Coroutine { ->
      controller().refreshNotification()
    }

    AsyncFunction("backgroundEnabled") Coroutine { -> controller().backgroundEnabled() }
    AsyncFunction("setBackgroundEnabled") Coroutine { enabled: Boolean -> controller().setBackgroundEnabled(enabled) }

    AsyncFunction("enqueueAgentInstall") Coroutine { id: String -> controller().installs.enqueue(id) }
    AsyncFunction("cancelAgentInstall") Coroutine { id: String -> controller().installs.cancel(id) }
    AsyncFunction("getAgentInstallQueue") Coroutine { -> controller().installs.snapshot() }

    AsyncFunction("installAgentBinary") Coroutine { agentId: String ->
      controller().installAgentBinary(agentId)
    }

    AsyncFunction("uninstallAgentBinary") Coroutine { agentId: String ->
      controller().uninstallAgentBinary(agentId)
    }

    AsyncFunction("getInstalledBinaries") Coroutine { ->
      controller().getInstalledBinaries()
    }

    AsyncFunction("installOrUpdateAgent") Coroutine { agentId: String ->
      controller().installOrUpdateAgent(agentId)
    }

    AsyncFunction("listLocalArtifacts") Coroutine { workspaces: List<String> ->
      controller().localArtifacts(workspaces)
    }

    AsyncFunction("getStoragePaths") Coroutine { ->
      controller().storagePaths()
    }

    AsyncFunction("getPhoneStorageAccess") Coroutine { ->
      controller().phoneStorageAccess()
    }

    AsyncFunction("openPhoneStorageSettings") Coroutine { ->
      controller().openPhoneStorageSettings()
    }

    AsyncFunction("listPhoneDirectories") Coroutine { path: String ->
      controller().listPhoneDirectories(path)
    }

    AsyncFunction("createPhoneDirectory") Coroutine { parentPath: String, name: String ->
      controller().createPhoneDirectory(parentPath, name)
    }

    AsyncFunction("deletePhoneDirectory") Coroutine { path: String ->
      controller().deletePhoneDirectory(path)
    }

    AsyncFunction("readAgentAuth") Coroutine { ->
      controller().readAgentAuth()
    }

    AsyncFunction("saveAgentCredential") Coroutine {
      agentId: String,
      providerId: String,
      apiKey: String,
      baseUrl: String,
      name: String,
      defaultModel: String ->
      controller().saveAgentCredential(
        agentId,
        providerId,
        apiKey,
        baseUrl.ifEmpty { null },
        name.ifEmpty { null },
        defaultModel.ifEmpty { null },
      )
    }

    AsyncFunction("clearAgentCredential") Coroutine { agentId: String, providerId: String ->
      controller().clearAgentCredential(agentId, providerId)
    }

    AsyncFunction("logoutAgent") Coroutine { agentId: String ->
      controller().logoutAgent(agentId)
    }

    AsyncFunction("startAgentLogin") Coroutine { agentId: String ->
      controller().startAgentLogin(agentId)
    }

    AsyncFunction("submitAgentLoginCode") Coroutine {
      agentId: String,
      flowId: String,
      code: String ->
      controller().submitAgentLoginCode(agentId, flowId, code)
    }

    AsyncFunction("cancelAgentLogin") Coroutine { agentId: String, flowId: String ->
      controller().cancelAgentLogin(agentId, flowId)
    }

    AsyncFunction("getAgentLoginState") Coroutine { agentId: String, flowId: String ->
      controller().getAgentLoginState(agentId, flowId)
    }
  }

  companion object {
    const val EVENT_STATE_CHANGED = "orcamLocalHostStateChanged"
    const val EVENT_CLI_INSTALL_PROGRESS = "orcamLocalHostCliInstallProgress"
  }
}
