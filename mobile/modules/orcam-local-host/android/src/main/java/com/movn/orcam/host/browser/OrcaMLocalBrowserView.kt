package com.movn.orcam.host.browser

import android.annotation.SuppressLint
import android.content.Context
import android.view.ViewGroup
import android.webkit.WebView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/** Hosts the manager's active WebView inside React Native without destroying the tab on unmount. */
@SuppressLint("ViewConstructor")
class OrcaMLocalBrowserView(
  context: Context,
  appContext: AppContext,
) : ExpoView(context, appContext) {
  private val manager = LocalWebViewBrowserManager.get(context.applicationContext)
  private var attachedWebView: WebView? = null
  private val stateListener: () -> Unit = { post { reattachIfNeeded() } }

  init {
    clipChildren = true
    layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    manager.addStateListener(stateListener)
  }

  fun showWebView(webView: WebView) {
    if (attachedWebView === webView && webView.parent === this) return
    clearWebView()
    (webView.parent as? ViewGroup)?.removeView(webView)
    attachedWebView = webView
    addView(webView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun clearWebView() {
    val current = attachedWebView ?: return
    attachedWebView = null
    if (current.parent === this) {
      removeView(current)
    }
  }

  private fun reattachIfNeeded() {
    if (!isAttachedToWindow) return
    val managerState = manager.uiState()
    val activeId = managerState["activeTabId"] as? String
    if (activeId == null) {
      clearWebView()
    } else if (attachedWebView == null || manager.currentWebView(activeId) !== attachedWebView) {
      manager.registerHost(this)
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    manager.registerHost(this)
  }

  override fun onDetachedFromWindow() {
    clearWebView()
    manager.unregisterHost(this)
    super.onDetachedFromWindow()
  }

  fun destroyHost() {
    clearWebView()
    manager.removeStateListener(stateListener)
    manager.unregisterHost(this)
  }
}
