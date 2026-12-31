package com.movn.orcam.host.browser

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.URL
import java.net.URLDecoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.min

data class BrowserBridgeEndpoint(val url: String, val token: String)

class BrowserBridgeException(val code: String, message: String) : Exception(message)

/**
 * Native Android WebView tab pool and loopback HTTP bridge. It has no extra binaries: pages render
 * in the app's real WebViews, share CookieManager, and stay directly touchable inside Orca-M.
 */
class LocalWebViewBrowserManager private constructor(private val appContext: Context) {
  private val mainHandler = Handler(Looper.getMainLooper())
  private val lock = Any()
  private var serverSocket: ServerSocket? = null
  private var acceptThread: Thread? = null
  private var executor: ExecutorService? = null

  @Volatile private var token: String? = null
  @Volatile private var downloadsDir: File? = null

  private val tabs = LinkedHashMap<String, TabState>()
  private var activeTabId: String? = null
  private val hosts = mutableListOf<OrcaMLocalBrowserView>()
  private val stateListeners = mutableListOf<() -> Unit>()
  private var eventSink: ((String, Map<String, Any?>) -> Unit)? = null
  @Volatile private var cachedState: Map<String, Any?> = emptyMap()

  private inner class TabState(val id: String, val webView: WebView) {
    var url: String = "about:blank"
    var title: String = ""
    var loading: Boolean = false
    var loadFinished: Boolean = false
    var lastError: String? = null
    var httpStatus: Int? = null
    var pendingDialog: PendingDialog? = null
    var refCounter: Int = 0
    var lastLoadStartElapsed: Long = 0L
    var lastLoadEndElapsed: Long = 0L
  }

  private class PendingDialog(
    val type: String,
    val message: String,
    val defaultValue: String?,
    val jsResult: JsResult?,
    val promptResult: JsPromptResult?,
  )

  fun startForEngine(downloadsDir: File): BrowserBridgeEndpoint {
    synchronized(lock) {
      downloadsDir.mkdirs()
      this.downloadsDir = downloadsDir
      val nextToken = BrowserBridgeSecurity.generateToken()
      token = nextToken
      ensureServerLocked()
      val port = serverSocket?.localPort ?: error("Browser bridge server is not bound")
      return BrowserBridgeEndpoint("http://127.0.0.1:$port", nextToken)
    }
  }

  private fun ensureServerLocked() {
    if (serverSocket != null && acceptThread?.isAlive == true) return
    val socket = ServerSocket()
    socket.reuseAddress = true
    socket.bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0), 32)
    serverSocket = socket
    executor = Executors.newCachedThreadPool { runnable ->
      Thread(runnable, "orcam-browser-bridge-worker").apply { isDaemon = true }
    }
    acceptThread = Thread({
      while (!socket.isClosed) {
        val client = try {
          socket.accept()
        } catch (_: Throwable) {
          break
        }
        val pool = executor
        if (pool == null) {
          runCatching { client.close() }
        } else {
          runCatching { pool.execute { handleConnection(client) } }
        }
      }
    }, "orcam-browser-bridge-accept").apply {
      isDaemon = true
      start()
    }
  }

  fun shutdown() {
    synchronized(lock) {
      token = null
      downloadsDir = null
      runCatching { serverSocket?.close() }
      serverSocket = null
      acceptThread = null
      runCatching { executor?.shutdownNow() }
      executor = null
    }
    val latch = CountDownLatch(1)
    mainHandler.post {
      try {
        val ids = tabs.keys.toList()
        ids.forEach { id -> destroyTabLocked(id, notify = false) }
        CookieManager.getInstance().flush()
        emitStateChanged()
      } finally {
        latch.countDown()
      }
    }
    runCatching { latch.await(4, TimeUnit.SECONDS) }
  }

  fun setEventSink(sink: ((String, Map<String, Any?>) -> Unit)?) {
    eventSink = sink
  }

  fun addStateListener(listener: () -> Unit) {
    if (!stateListeners.contains(listener)) stateListeners.add(listener)
  }

  fun removeStateListener(listener: () -> Unit) {
    stateListeners.remove(listener)
  }

  fun registerHost(view: OrcaMLocalBrowserView) {
    if (!hosts.contains(view)) hosts.add(view)
    attachActiveToHosts()
    // A freshly mounted pane may have missed earlier events; hand it the live tab state.
    emitStateChanged()
  }

  fun unregisterHost(view: OrcaMLocalBrowserView) {
    hosts.remove(view)
    attachActiveToHosts()
    emitStateChanged()
  }

  /** Re-parents the active WebView into the most recently attached native host view. */
  private fun attachActiveToHosts() {
    val active = activeTabId?.let { tabs[it] }
    hosts.toList().forEach { host ->
      if (active != null && host === hosts.lastOrNull() && host.isAttachedToWindow) {
        host.showWebView(active.webView)
      } else {
        host.clearWebView()
      }
    }
  }

  private fun emitStateChanged() {
    val snapshot =
      if (Looper.myLooper() == Looper.getMainLooper()) {
        browserStateMap().also { cachedState = it }
      } else {
        cachedState
      }
    stateListeners.toList().forEach { listener -> runCatching { listener() } }
    eventSink?.let { sink ->
      runCatching { sink(EVENT_STATE_CHANGED, snapshot) }
    }
  }

  private fun emitFocus(browserPageId: String?, worktreeId: String?, url: String?, show: Boolean) {
    eventSink?.let { sink ->
      runCatching {
        sink(
          EVENT_FOCUS,
          mapOf(
            "browserPageId" to browserPageId,
            "worktreeId" to worktreeId,
            "url" to url,
            "show" to show,
          ),
        )
      }
    }
  }

  fun browserStateMap(): Map<String, Any?> {
    val list = JSONArray()
    tabs.values.forEachIndexed { index, tab ->
      list.put(
        JSONObject()
          .put("browserPageId", tab.id)
          .put("url", tab.url)
          .put("title", tab.title.ifBlank { tab.url })
          .put("loading", tab.loading && !tab.loadFinished)
          .put("canGoBack", runCatching { tab.webView.canGoBack() }.getOrDefault(false))
          .put("canGoForward", runCatching { tab.webView.canGoForward() }.getOrDefault(false))
          .put("active", tab.id == activeTabId)
          .put("index", index),
      )
    }
    val dialog = activeTabId?.let { tabs[it]?.pendingDialog }?.let {
      JSONObject().put("type", it.type).put("message", it.message).put("defaultValue", it.defaultValue)
    }
    return linkedMapOf(
      "tabs" to list.toPlain(),
      "activeTabId" to activeTabId,
      "pendingDialog" to dialog?.toPlain(),
    )
  }

  private fun JSONArray.toPlain(): List<Any?> =
    (0 until length()).map { index ->
      when (val value = opt(index)) {
        is JSONObject -> value.toPlain()
        is JSONArray -> value.toPlain()
        JSONObject.NULL -> null
        else -> value
      }
    }

  private fun JSONObject.toPlain(): Map<String, Any?> =
    keys().asSequence().associateWith { key ->
      when (val value = opt(key)) {
        is JSONObject -> value.toPlain()
        is JSONArray -> value.toPlain()
        JSONObject.NULL -> null
        else -> value
      }
    }

  private fun tabJson(tab: TabState, index: Int): JSONObject =
    JSONObject()
      .put("browserPageId", tab.id)
      .put("url", tab.url)
      .put("title", tab.title.ifBlank { tab.url })
      .put("loading", tab.loading && !tab.loadFinished)
      .put("canGoBack", runCatching { tab.webView.canGoBack() }.getOrDefault(false))
      .put("canGoForward", runCatching { tab.webView.canGoForward() }.getOrDefault(false))
      .put("active", tab.id == activeTabId)
      .put("index", index)

  private fun requireTab(id: String?): TabState {
    val resolved = id?.takeIf { it.isNotBlank() } ?: activeTabId
    return resolved?.let { tabs[it] } ?: throw BrowserBridgeException("browser_no_tab", "No browser tab is open")
  }

  private fun indexOf(tab: TabState): Int = tabs.keys.indexOf(tab.id).coerceAtLeast(0)

  @SuppressLint("SetJavaScriptEnabled")
  private fun createTabOnMain(url: String, requestedId: String?): TabState {
    val id = requestedId?.takeIf { it.isNotBlank() } ?: "page-${UUID.randomUUID()}"
    tabs[id]?.let { existing ->
      activeTabId = id
      if (url.isNotBlank() && url != "about:blank" && existing.url != url) {
        existing.webView.loadUrl(url)
      }
      attachActiveToHosts()
      emitStateChanged()
      return existing
    }
    val webView = WebView(appContext)
    webView.setBackgroundColor(Color.WHITE)
    val settings: WebSettings = webView.settings
    settings.javaScriptEnabled = true
    settings.domStorageEnabled = true
    settings.databaseEnabled = true
    settings.javaScriptCanOpenWindowsAutomatically = true
    settings.setSupportMultipleWindows(false)
    settings.loadWithOverviewMode = true
    settings.useWideViewPort = true
    settings.builtInZoomControls = true
    settings.displayZoomControls = false
    settings.mediaPlaybackRequiresUserGesture = false
    settings.cacheMode = WebSettings.LOAD_DEFAULT
    settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
    CookieManager.getInstance().setAcceptCookie(true)
    CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
    val tab = TabState(id, webView)
    tabs[id] = tab
    activeTabId = id
    configureWebView(tab)
    if (url.isNotBlank()) {
      tab.url = url
      tab.title = url
      webView.loadUrl(url)
    }
    attachActiveToHosts()
    emitStateChanged()
    return tab
  }

  private fun configureWebView(tab: TabState) {
    val webView = tab.webView
    webView.addJavascriptInterface(DownloadBridge(tab.id), "__orcamDownload")
    webView.webViewClient =
      object : WebViewClient() {
        override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
          tab.url = url ?: tab.url
          tab.loading = true
          tab.loadFinished = false
          tab.lastError = null
          tab.lastLoadStartElapsed = android.os.SystemClock.elapsedRealtime()
          tab.pendingDialog = null
          emitStateChanged()
        }

        override fun onPageFinished(view: WebView?, url: String?) {
          tab.url = url ?: view?.url ?: tab.url
          tab.title = view?.title?.takeIf { it.isNotBlank() } ?: tab.title
          tab.loading = false
          tab.loadFinished = true
          tab.lastLoadEndElapsed = android.os.SystemClock.elapsedRealtime()
          injectPageHooks(tab)
          emitStateChanged()
        }

        override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
          tab.url = url ?: tab.url
          tab.title = view?.title?.takeIf { it.isNotBlank() } ?: tab.title
          emitStateChanged()
        }

        override fun onReceivedError(
          view: WebView?,
          request: WebResourceRequest?,
          error: WebResourceError?,
        ) {
          if (request?.isForMainFrame == true) {
            tab.loading = false
            tab.loadFinished = true
            tab.lastError = error?.description?.toString()
            tab.lastLoadEndElapsed = android.os.SystemClock.elapsedRealtime()
            emitStateChanged()
          }
        }

        override fun onReceivedHttpError(
          view: WebView?,
          request: WebResourceRequest?,
          errorResponse: WebResourceResponse?,
        ) {
          if (request?.isForMainFrame == true && errorResponse != null) {
            tab.httpStatus = errorResponse.statusCode
          }
        }

        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
          val scheme = request?.url?.scheme?.lowercase()
          if (scheme != null && scheme != "http" && scheme != "https" && scheme != "about" && scheme != "data" && scheme != "blob" && scheme != "file") {
            return true
          }
          return false
        }
      }
    webView.webChromeClient =
      object : WebChromeClient() {
        override fun onReceivedTitle(view: WebView?, title: String?) {
          if (title != null) {
            tab.title = title
            emitStateChanged()
          }
        }

        override fun onJsAlert(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
          tab.pendingDialog = PendingDialog("alert", message ?: "", null, result, null)
          emitStateChanged()
          return true
        }

        override fun onJsConfirm(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
          tab.pendingDialog = PendingDialog("confirm", message ?: "", null, result, null)
          emitStateChanged()
          return true
        }

        override fun onJsPrompt(
          view: WebView?,
          url: String?,
          message: String?,
          defaultValue: String?,
          result: JsPromptResult?,
        ): Boolean {
          tab.pendingDialog = PendingDialog("prompt", message ?: "", defaultValue, null, result)
          emitStateChanged()
          return true
        }
      }
    webView.setDownloadListener(
      DownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
        handleDownload(tab, url, userAgent, contentDisposition, mimetype)
      },
    )
  }

  private fun injectPageHooks(tab: TabState) {
    val js =
      """
      (function(){
        if (window.__orcamDownloadHook) return;
        window.__orcamDownloadHook = true;
        document.addEventListener('click', function(e){
          var a = e.target && e.target.closest ? e.target.closest('a[download],a[href^="blob:"],a[href^="data:"]') : null;
          if (!a) return;
          var href = a.getAttribute('href') || '';
          var name = a.getAttribute('download') || '';
          if (!/^(blob:|data:)/i.test(href)) return;
          e.preventDefault();
          fetch(href).then(function(r){ return r.blob(); }).then(function(blob){
            var reader = new FileReader();
            reader.onload = function(){
              var data = String(reader.result || '');
              var comma = data.indexOf(',');
              if (comma >= 0 && window.__orcamDownload) window.__orcamDownload.saveBase64(name || 'download.bin', blob.type || 'application/octet-stream', data.substring(comma + 1));
            };
            reader.readAsDataURL(blob);
          }).catch(function(){});
        }, true);
      })();
      """.trimIndent()
    runCatching { tab.webView.evaluateJavascript(js, null) }
  }

  private inner class DownloadBridge(private val tabId: String) {
    @JavascriptInterface
    fun saveBase64(name: String, mime: String, base64: String) {
      runCatching {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        saveDownloadBytes(tabId, name, bytes)
      }
    }
  }

  private fun handleDownload(
    tab: TabState,
    url: String,
    userAgent: String?,
    contentDisposition: String?,
    mime: String?,
  ) {
    if (url.startsWith("data:")) {
      runCatching {
        val comma = url.indexOf(',')
        if (comma > 0) {
          val payload = url.substring(comma + 1)
          val bytes =
            if (url.substring(0, comma).contains(";base64")) Base64.decode(payload, Base64.DEFAULT)
            else URLDecoder.decode(payload, "UTF-8").toByteArray()
          saveDownloadBytes(tab.id, null, bytes)
        }
      }
      return
    }
    if (url.startsWith("blob:")) {
      val js =
        """
        (function(){
          fetch(${jsQuote(url)}).then(function(r){ return r.blob(); }).then(function(blob){
            var reader = new FileReader();
            reader.onload = function(){
              var data = String(reader.result || '');
              var comma = data.indexOf(',');
              if (comma >= 0 && window.__orcamDownload) window.__orcamDownload.saveBase64('download.bin', blob.type || 'application/octet-stream', data.substring(comma + 1));
            };
            reader.readAsDataURL(blob);
          }).catch(function(){});
        })();
        """.trimIndent()
      runCatching { tab.webView.evaluateJavascript(js, null) }
      return
    }
    if (!url.startsWith("http://") && !url.startsWith("https://")) return
    Thread {
      runCatching {
        val cookies = CookieManager.getInstance().getCookie(url)
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 15_000
        connection.readTimeout = 30_000
        connection.instanceFollowRedirects = true
        if (userAgent != null) connection.setRequestProperty("User-Agent", userAgent)
        if (!cookies.isNullOrBlank()) connection.setRequestProperty("Cookie", cookies)
        connection.connect()
        val name = downloadFileName(contentDisposition, url)
        connection.inputStream.use { input -> saveDownloadStream(tab.id, name, input) }
        connection.disconnect()
      }
    }.apply { isDaemon = true; start() }
  }

  private fun downloadFileName(contentDisposition: String?, url: String): String {
    val fromHeader =
      contentDisposition
        ?.let { Regex("filename=\"?([^\";]+)\"?").find(it)?.groupValues?.getOrNull(1) }
        ?.trim()
    val candidate = fromHeader?.takeIf { it.isNotBlank() } ?: runCatching {
      Uri.parse(url).lastPathSegment
    }.getOrNull()?.takeIf { it.isNotBlank() } ?: "download.bin"
    return candidate.replace(Regex("[^A-Za-z0-9._-]"), "_")
  }

  private fun saveDownloadBytes(tabId: String, name: String?, bytes: ByteArray) {
    val dir = downloadsDir ?: File(appContext.filesDir, "browser-downloads")
    dir.mkdirs()
    val safe = (name?.takeIf { it.isNotBlank() } ?: "download.bin").replace(Regex("[^A-Za-z0-9._-]"), "_")
    val target = uniqueFile(dir, safe)
    FileOutputStream(target).use { it.write(bytes) }
  }

  private fun saveDownloadStream(tabId: String, name: String, input: InputStream) {
    val dir = downloadsDir ?: File(appContext.filesDir, "browser-downloads")
    dir.mkdirs()
    val target = uniqueFile(dir, name)
    FileOutputStream(target).use { output -> input.copyTo(output) }
  }

  private fun uniqueFile(dir: File, name: String): File {
    var candidate = File(dir, name)
    if (!candidate.exists()) return candidate
    val dot = name.lastIndexOf('.')
    val stem = if (dot > 0) name.substring(0, dot) else name
    val ext = if (dot > 0) name.substring(dot) else ""
    var index = 1
    while (candidate.exists() && index < 1000) {
      candidate = File(dir, "$stem-$index$ext")
      index++
    }
    return candidate
  }

  private fun destroyTabLocked(id: String, notify: Boolean = true) {
    val tab = tabs.remove(id) ?: return
    val webView = tab.webView
    runCatching { webView.stopLoading() }
    runCatching { (webView.parent as? ViewGroup)?.removeView(webView) }
    runCatching { webView.removeJavascriptInterface("__orcamDownload") }
    runCatching {
      webView.loadUrl("about:blank")
      webView.removeAllViews()
      webView.destroy()
    }
    if (activeTabId == id) {
      activeTabId = tabs.keys.lastOrNull()
    }
    if (notify) {
      attachActiveToHosts()
      emitStateChanged()
    }
  }

  private fun destroyAllOnMain() {
    val ids = tabs.keys.toList()
    ids.forEach { id -> destroyTabLocked(id, notify = false) }
    activeTabId = null
    CookieManager.getInstance().flush()
    attachActiveToHosts()
    emitStateChanged()
  }

  // ---- Bridge HTTP server ----

  private class HttpRequest(
    val method: String,
    val path: String,
    val headers: Map<String, String>,
    val body: ByteArray,
  )

  private fun handleConnection(socket: java.net.Socket) {
    try {
      socket.soTimeout = 15_000
      val input = BufferedInputStream(socket.getInputStream())
      val headerBytes = readHeaders(input) ?: return
      val headerText = String(headerBytes, Charsets.UTF_8)
      val lines = headerText.split("\r\n")
      val requestParts = lines.firstOrNull()?.split(" ") ?: return
      if (requestParts.size < 2) return
      val headers = HashMap<String, String>()
      for (line in lines.drop(1)) {
        val colon = line.indexOf(':')
        if (colon > 0) headers[line.substring(0, colon).trim().lowercase()] = line.substring(colon + 1).trim()
      }
      val length = headers["content-length"]?.toIntOrNull()?.coerceIn(0, 4 * 1024 * 1024) ?: 0
      val body = ByteArray(length)
      var read = 0
      while (read < length) {
        val count = input.read(body, read, length - read)
        if (count <= 0) break
        read += count
      }
      val request = HttpRequest(requestParts[0].uppercase(), requestParts[1], headers, body.copyOf(read))
      val response = routeRequest(request)
      writeHttpResponse(socket.getOutputStream(), response)
    } catch (_: Throwable) {
      runCatching {
        writeHttpResponse(
          socket.getOutputStream(),
          HttpResponse(400, "Bad Request", errorBody("bridge_error", "Bad request")),
        )
      }
    } finally {
      runCatching { socket.close() }
    }
  }

  private fun readHeaders(input: InputStream): ByteArray? {
    val buffer = ArrayList<Byte>(512)
    var state = 0
    while (buffer.size < 64 * 1024) {
      val next = input.read()
      if (next < 0) return null
      buffer.add(next.toByte())
      when (state) {
        0 -> if (next == '\r'.code) state = 1
        1 -> state = if (next == '\n'.code) 2 else 0
        2 -> state = if (next == '\r'.code) 3 else 0
        3 -> {
          if (next == '\n'.code) return buffer.toByteArray()
          state = 0
        }
      }
    }
    return buffer.toByteArray()
  }

  private data class HttpResponse(
    val status: Int,
    val reason: String,
    val body: ByteArray,
  )

  private fun routeRequest(request: HttpRequest): HttpResponse {
    val expected = token
    val auth = request.headers["authorization"]
    if (!BrowserBridgeSecurity.isAuthorized(expected, auth)) {
      return errorResponse("unauthorized", "Missing or invalid bridge token")
    }
    if (request.method == "GET" && request.path == "/v1/health") {
      return HttpResponse(200, "OK", okBody(JSONObject().put("ok", true).put("version", 1)))
    }
    if (request.method != "POST" || request.path != "/v1/command") {
      return errorResponse("not_found", "Unknown bridge route")
    }
    return try {
      val payload = JSONObject(String(request.body, Charsets.UTF_8))
      val action = payload.getString("action")
      val params = payload.optJSONObject("params") ?: JSONObject()
      val result = execute(action, params)
      HttpResponse(200, "OK", okBody(result))
    } catch (error: BrowserBridgeException) {
      errorResponse(error.code, error.message ?: error.code)
    } catch (error: Throwable) {
      errorResponse("bridge_error", error.message ?: "Bridge command failed")
    }
  }

  private fun constantTimeEquals(a: String, b: String): Boolean =
    MessageDigest.isEqual(a.toByteArray(Charsets.UTF_8), b.toByteArray(Charsets.UTF_8))

  private fun okBody(result: Any?): ByteArray {
    val root =
      JSONObject()
        .put("ok", true)
        .put("result", if (result == null) JSONObject.NULL else result)
    return root.toString().toByteArray(Charsets.UTF_8)
  }

  private fun errorBody(code: String, message: String): ByteArray =
    JSONObject()
      .put("ok", false)
      .put("error", JSONObject().put("code", code).put("message", message))
      .toString()
      .toByteArray(Charsets.UTF_8)

  private fun errorResponse(code: String, message: String): HttpResponse {
    val (status, reason) = BrowserBridgeSecurity.httpStatusForError(code)
    return HttpResponse(status, reason, errorBody(code, message))
  }

  private fun writeHttpResponse(output: java.io.OutputStream, response: HttpResponse) {
    val header =
      "HTTP/1.1 ${response.status} ${response.reason}\r\n" +
        "Content-Type: application/json; charset=utf-8\r\n" +
        "Content-Length: ${response.body.size}\r\n" +
        "Connection: close\r\n\r\n"
    output.write(header.toByteArray(Charsets.US_ASCII))
    output.write(response.body)
    output.flush()
  }

  private fun <T> onMain(block: () -> T): T {
    if (Looper.myLooper() == Looper.getMainLooper()) return block()
    val queue = ArrayBlockingQueue<Pair<T?, Throwable?>>(1)
    mainHandler.post {
      try {
        queue.offer(block() to null)
      } catch (error: Throwable) {
        queue.offer(null to error)
      }
    }
    val result = queue.poll(30, TimeUnit.SECONDS) ?: throw BrowserBridgeException("bridge_timeout", "WebView main thread timed out")
    result.second?.let { throw it }
    @Suppress("UNCHECKED_CAST")
    return result.first as T
  }

  private fun postMain(block: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) block() else mainHandler.post { runCatching { block() } }
  }

  private fun evaluateRaw(tabId: String, script: String, timeoutMs: Long = 5000L): String? {
    val latch = CountDownLatch(1)
    val valueRef = AtomicReference<String?>(null)
    onMain {
      val tab = tabs[tabId] ?: throw BrowserBridgeException("browser_tab_not_found", "Browser tab was closed")
      tab.webView.evaluateJavascript(script) { value ->
        valueRef.set(value)
        latch.countDown()
      }
    }
    if (!latch.await(timeoutMs.coerceAtLeast(100L), TimeUnit.MILLISECONDS)) {
      throw BrowserBridgeException("bridge_timeout", "Page script timed out")
    }
    return valueRef.get()
  }

  private fun decodeJsString(raw: String?): String? {
    if (raw == null || raw == "null") return null
    return try {
      when (val parsed = JSONTokener(raw).nextValue()) {
        is String -> parsed
        else -> parsed?.toString()
      }
    } catch (_: Throwable) {
      null
    }
  }

  private fun evaluateJson(tabId: String, expression: String, timeoutMs: Long = 5000L): Any? {
    val wrapped =
      "(function(){try{var __orcamValue=($expression);return JSON.stringify({ok:true,value:__orcamValue});}catch(e){return JSON.stringify({ok:false,error:String(e&&e.message||e)});}})()"
    val raw = evaluateRaw(tabId, wrapped, timeoutMs)
    val text = decodeJsString(raw) ?: throw BrowserBridgeException("script_error", "Empty page script result")
    val parsed = JSONObject(text)
    if (!parsed.optBoolean("ok")) {
      throw BrowserBridgeException("script_error", parsed.optString("error", "Page script failed"))
    }
    return parsed.opt("value").let { if (it == JSONObject.NULL) null else it }
  }

  private fun jsQuote(value: String): String = JSONObject.quote(value)

  private fun jsObject(value: Any?): String =
    when (value) {
      null, JSONObject.NULL -> "null"
      is JSONObject -> value.toString()
      is JSONArray -> value.toString()
      is String -> jsQuote(value)
      is Number, is Boolean -> value.toString()
      else -> jsQuote(value.toString())
    }

  // ---- Commands ----

  private fun execute(action: String, params: JSONObject): Any? {
    return when (action) {
      "ping" -> JSONObject().put("pong", true)
      "tabCreate" -> executeTabCreate(params)
      "tabList" -> executeTabList(params)
      "tabCurrent" -> executeTabCurrent(params)
      "tabShow" -> executeTabShow(params)
      "tabSwitch" -> executeTabSwitch(params)
      "tabClose" -> executeTabClose(params)
      "goto" -> executeGoto(params)
      "back" -> executeHistory(params, back = true)
      "forward" -> executeHistory(params, back = false)
      "reload" -> executeReload(params)
      "stop" -> executeStop(params)
      "snapshot" -> executeSnapshot(params)
      "screenshot" -> executeScreenshot(params, full = false)
      "fullScreenshot" -> executeScreenshot(params, full = true)
      "eval" -> executeEval(params)
      "click" -> executeElementAction(params, "click")
      "dblclick" -> executeElementAction(params, "dblclick")
      "fill" -> executeElementAction(params, "fill")
      "type" -> executeType(params)
      "keypress" -> executeKeypress(params)
      "select" -> executeElementAction(params, "select")
      "check" -> executeElementAction(params, "check")
      "uncheck" -> executeElementAction(params, "uncheck")
      "focus" -> executeElementAction(params, "focus")
      "clear" -> executeElementAction(params, "clear")
      "selectAll" -> executeElementAction(params, "selectAll")
      "hover" -> executeElementAction(params, "hover")
      "scroll" -> executeScroll(params)
      "scrollIntoView" -> executeElementAction(params, "scrollIntoView")
      "wait" -> executeWait(params)
      "cookieGet" -> executeCookieGet(params)
      "cookieSet" -> executeCookieSet(params)
      "cookieDelete" -> executeCookieDelete(params)
      "storageGet" -> executeStorage(params, "get")
      "storageSet" -> executeStorage(params, "set")
      "storageClear" -> executeStorage(params, "clear")
      "dialogAccept" -> executeDialog(params, accept = true)
      "dialogDismiss" -> executeDialog(params, accept = false)
      "download" -> executeDownload(params)
      "focusTab" -> executeFocusTab(params)
      "getUrl" -> executeGetUrl(params)
      "pageInfo" -> executePageInfo(params)
      else -> throw BrowserBridgeException("browser_command_unavailable", "Android WebView bridge does not implement $action")
    }
  }

  private fun executeTabCreate(params: JSONObject): Any {
    val url = params.optString("url", "about:blank").ifBlank { "about:blank" }
    val pageId = params.optString("pageId", "").takeIf { it.isNotBlank() }
    val tab = onMain { createTabOnMain(url, pageId) }
    return onMain { tabJson(tab, indexOf(tab)) }
  }

  private fun executeTabList(params: JSONObject): Any {
    return onMain {
      val list = JSONArray()
      tabs.values.forEachIndexed { index, tab -> list.put(tabJson(tab, index)) }
      JSONObject().put("tabs", list)
    }
  }

  private fun executeTabCurrent(params: JSONObject): Any {
    return onMain {
      val tab = requireTab(null)
      JSONObject().put("tab", tabJson(tab, indexOf(tab)))
    }
  }

  private fun executeTabShow(params: JSONObject): Any {
    return onMain {
      val tab = requireTab(params.optString("browserPageId", params.optString("page", "")))
      JSONObject().put("tab", tabJson(tab, indexOf(tab)))
    }
  }

  private fun executeTabSwitch(params: JSONObject): Any {
    return onMain {
      val id = params.optString("browserPageId", params.optString("page", ""))
      val index = if (params.has("index")) params.optInt("index", -1) else -1
      val tab =
        if (id.isNotBlank()) requireTab(id)
        else tabs.values.elementAtOrNull(index) ?: throw BrowserBridgeException("browser_tab_not_found", "Browser tab was not found")
      activeTabId = tab.id
      attachActiveToHosts()
      emitStateChanged()
      JSONObject().put("switched", indexOf(tab)).put("browserPageId", tab.id).put("tab", tabJson(tab, indexOf(tab)))
    }
  }

  private fun executeTabClose(params: JSONObject): Any {
    val target = params.optString("browserPageId", params.optString("page", ""))
    val closed = onMain {
      val id =
        if (target.isNotBlank()) target
        else activeTabId ?: return@onMain false
      if (!tabs.containsKey(id)) return@onMain false
      destroyTabLocked(id)
      true
    }
    return JSONObject().put("closed", closed)
  }

  private fun executeGoto(params: JSONObject): Any {
    val tabId = params.optString("browserPageId", "").takeIf { it.isNotBlank() }
    val url = params.optString("url", "")
    if (url.isBlank()) throw BrowserBridgeException("invalid_argument", "Missing url")
    val timeoutMs = params.optLong("timeoutMs", 30_000L).coerceIn(1000L, 55_000L)
    val tab = onMain {
      val state = if (tabId != null) requireTab(tabId) else (activeTabId?.let { tabs[it] } ?: createTabOnMain("about:blank", null))
      activeTabId = state.id
      state.url = url
      state.loading = true
      state.loadFinished = false
      state.lastError = null
      state.webView.loadUrl(url)
      attachActiveToHosts()
      emitStateChanged()
      state
    }
    waitForLoad(tab, timeoutMs)
    return onMain {
      JSONObject()
        .put("browserPageId", tab.id)
        .put("url", tab.url)
        .put("title", tab.title)
        .put("loading", tab.loading && !tab.loadFinished)
        .put("error", tab.lastError ?: JSONObject.NULL)
    }
  }

  private fun waitForLoad(tab: TabState, timeoutMs: Long) {
    val deadline = System.currentTimeMillis() + timeoutMs
    Thread.sleep(120)
    while (System.currentTimeMillis() < deadline) {
      val done = onMain { !tab.loading && tab.loadFinished }
      if (done) {
        Thread.sleep(120)
        val stillDone = onMain { !tab.loading && tab.loadFinished }
        if (stillDone) return
      }
      Thread.sleep(150)
    }
  }

  private fun executeHistory(params: JSONObject, back: Boolean): Any {
    val tab =
      onMain {
        val state = requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() })
        activeTabId = state.id
        if (back) state.webView.goBack() else state.webView.goForward()
        state.loading = true
        state.loadFinished = false
        state.lastLoadStartElapsed = android.os.SystemClock.elapsedRealtime()
        emitStateChanged()
        state
      }
    waitForLoad(tab, params.optLong("timeoutMs", 10_000L))
    return onMain { JSONObject().put("url", tab.url).put("title", tab.title) }
  }

  private fun executeReload(params: JSONObject): Any {
    val tab =
      onMain {
        val state = requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() })
        activeTabId = state.id
        if (params.optBoolean("ignoreCache", false)) state.webView.settings.cacheMode = WebSettings.LOAD_NO_CACHE
        state.webView.reload()
        state.loading = true
        state.loadFinished = false
        state.lastLoadStartElapsed = android.os.SystemClock.elapsedRealtime()
        emitStateChanged()
        state
      }
    waitForLoad(tab, params.optLong("timeoutMs", 15_000L))
    onMain { if (params.optBoolean("ignoreCache", false)) tab.webView.settings.cacheMode = WebSettings.LOAD_DEFAULT }
    return onMain { JSONObject().put("url", tab.url).put("title", tab.title) }
  }

  private fun executeStop(params: JSONObject): Any {
    return onMain {
      val tab = requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() })
      tab.webView.stopLoading()
      tab.loading = false
      tab.loadFinished = true
      emitStateChanged()
      JSONObject().put("url", tab.url).put("title", tab.title)
    }
  }

  private fun executeSnapshot(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val interactive = params.optBoolean("interactive", false)
    val selector = params.optString("selector", "")
    val script =
      """
      (function(){
        var interactive = ${if (interactive) "true" else "false"};
        var selector = ${jsQuote(selector)};
        var root = selector ? document.querySelector(selector) : (document.body || document.documentElement);
        if (!root) return { tree: '', refs: [], url: location.href, title: document.title };
        try { document.querySelectorAll('[data-orcam-ref]').forEach(function(el){ el.removeAttribute('data-orcam-ref'); }); } catch (e) {}
        var lines = [];
        var refs = [];
        var counter = 0;
        var interactiveSelector = 'a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=textbox],[role=checkbox],[role=radio],[role=combobox],[role=switch],[role=tab],[role=menuitem],[tabindex],[contenteditable=true]';
        function visible(el){
          try {
            var style = window.getComputedStyle(el);
            if (!style || style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
            var rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          } catch (e) { return false; }
        }
        function roleOf(el){
          var role = (el.getAttribute('role') || '').trim();
          if (role) return role;
          var tag = el.tagName.toLowerCase();
          if (tag === 'a') return 'link';
          if (tag === 'button') return 'button';
          if (tag === 'select') return 'combobox';
          if (tag === 'textarea') return 'textbox';
          if (tag === 'input') {
            var type = (el.getAttribute('type') || 'text').toLowerCase();
            if (type === 'checkbox') return 'checkbox';
            if (type === 'radio') return 'radio';
            if (type === 'submit' || type === 'button' || type === 'reset') return 'button';
            return 'textbox';
          }
          if (el.isContentEditable) return 'textbox';
          return tag;
        }
        function nameOf(el){
          var name = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('alt') || '';
          if (!name) {
            var tag = el.tagName.toLowerCase();
            if (tag === 'input' || tag === 'textarea') name = el.value || '';
            else name = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
          }
          name = String(name || '').replace(/\s+/g, ' ').trim();
          if (name.length > 200) name = name.slice(0, 197) + '...';
          return name;
        }
        function stateOf(el){
          var tag = el.tagName.toLowerCase();
          if (tag === 'input' || tag === 'textarea') return ' value="' + String(el.value || '').slice(0, 80).replace(/"/g, '&quot;') + '"';
          if (tag === 'select') return ' value="' + String(el.value || '').slice(0, 80).replace(/"/g, '&quot;') + '"';
          if (tag === 'input' && (el.type === 'checkbox' || el.type === 'radio')) return el.checked ? ' checked' : '';
          return '';
        }
        function tagInteractive(el){
          counter++;
          var ref = '@e' + counter;
          el.setAttribute('data-orcam-ref', ref);
          refs.push({ ref: ref, role: roleOf(el), name: nameOf(el) });
          lines.push('- ' + ref + ' ' + roleOf(el) + (nameOf(el) ? ' "' + nameOf(el).replace(/"/g, '\\"') + '"' : '') + stateOf(el));
        }
        function walk(node, depth){
          if (depth > 30) return;
          for (var child = node.firstElementChild; child; child = child.nextElementSibling) {
            var tag = child.tagName.toLowerCase();
            if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'template' || tag === 'svg' || tag === 'canvas') continue;
            if (!visible(child)) continue;
            var matches = false;
            try { matches = child.matches(interactiveSelector); } catch (e) {}
            if (matches) tagInteractive(child);
            else if (!interactive) {
              if (/^h[1-6]$/.test(tag) || tag === 'p' || tag === 'li' || tag === 'label' || tag === 'td' || tag === 'th' || tag === 'dt' || tag === 'dd') {
                var text = (child.innerText || child.textContent || '').replace(/\s+/g, ' ').trim();
                if (text) lines.push('- ' + tag + ': ' + text.slice(0, 160));
              }
            }
            walk(child, depth + 1);
          }
        }
        walk(root, 0);
        if (lines.length === 0) {
          var bodyText = (root.innerText || root.textContent || '').replace(/\s+/g, ' ').trim();
          if (bodyText) lines.push(bodyText.slice(0, 2000));
        }
        return { tree: lines.join('\n'), refs: refs, url: location.href, title: document.title };
      })()
      """.trimIndent()
    val result = evaluateJson(tab.id, script, 8000L)
    val obj = result as? JSONObject ?: JSONObject()
    return JSONObject()
      .put("browserPageId", tab.id)
      .put("tree", obj.optString("tree", ""))
      .put("refs", obj.optJSONArray("refs") ?: JSONArray())
      .put("url", obj.optString("url", tab.url))
      .put("title", obj.optString("title", tab.title))
  }

  private fun executeScreenshot(params: JSONObject, full: Boolean): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val format = params.optString("format", "png").lowercase()
    val bitmap =
      onMain {
        val webView = tab.webView
        val width = if (webView.width > 0) webView.width else 1080
        val height = if (webView.height > 0) webView.height else 1920
        if (webView.width == 0 || webView.height == 0) {
          webView.measure(
            View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY),
          )
          webView.layout(0, 0, width, height)
        }
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        webView.draw(canvas)
        bitmap
      }
    val output = java.io.ByteArrayOutputStream()
    if (format == "jpeg" || format == "jpg") {
      bitmap.compress(Bitmap.CompressFormat.JPEG, 85, output)
    } else {
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
    }
    bitmap.recycle()
    val data = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    return JSONObject()
      .put("data", data)
      .put("format", if (format == "jpeg" || format == "jpg") "jpeg" else "png")
  }

  private fun executeEval(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val expression = params.optString("expression", "")
    val script =
      "(function(){try{var __orcamResult=eval(${jsQuote(expression)});var __orcamType=typeof __orcamResult;var __orcamNorm=__orcamType==='undefined'?null:__orcamResult;return JSON.stringify({ok:true,type:__orcamType,value:__orcamNorm});}catch(e){return JSON.stringify({ok:false,error:String(e&&e.message||e)});}})()"
    val raw = evaluateRaw(tab.id, script, params.optLong("timeoutMs", 8000L))
    val text = decodeJsString(raw) ?: throw BrowserBridgeException("script_error", "Empty eval result")
    val obj = JSONObject(text)
    if (!obj.optBoolean("ok")) throw BrowserBridgeException("script_error", obj.optString("error", "Evaluation failed"))
    val type = obj.optString("type", "undefined")
    val value = obj.opt("value").takeUnless { it == JSONObject.NULL }
    val resultText =
      when {
        value == null -> "null"
        type == "string" -> value.toString()
        value is String -> value
        else -> value.toString()
      }
    return JSONObject()
      .put("result", resultText)
      .put("origin", runCatching { Uri.parse(tab.url).let { "${it.scheme}://${it.host}" } }.getOrDefault(""))
  }

  private fun buildResolveHelper(): String =
    """
    function __orcamResolve(target){
      if (!target) return null;
      var t = String(target);
      if (/^@?e\d+$/.test(t)) {
        var ref = t.charAt(0) === '@' ? t : '@' + t;
        var byRef = document.querySelector('[data-orcam-ref="' + ref + '"]');
        if (byRef) return byRef;
      }
      var css = t.replace(/^css=/, '');
      try { var byCss = document.querySelector(css); if (byCss) return byCss; } catch (e) {}
      var text = t.replace(/^text=/, '').replace(/^"|"$/g, '').trim().toLowerCase();
      if (!text) return null;
      var all = Array.prototype.slice.call(document.querySelectorAll('a,button,input,textarea,select,label,[role],[onclick],[tabindex]'));
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        var name = (el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('value') || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (name === text) return el;
      }
      for (var j = 0; j < all.length; j++) {
        var el2 = all[j];
        var name2 = (el2.getAttribute('aria-label') || el2.getAttribute('placeholder') || el2.innerText || el2.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (name2 && name2.indexOf(text) >= 0) return el2;
      }
      return null;
    }
    function __orcamSetValue(el, value){
      var proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : (el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype);
      var desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, value); else el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    """.trimIndent()

  private fun executeElementAction(params: JSONObject, action: String): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val target = params.optString("element", params.optString("target", ""))
    val value = params.optString("value", params.optString("text", ""))
    val checked = params.optBoolean("checked", action == "check")
    val script =
      """
      (function(){
        ${buildResolveHelper()}
        var el = __orcamResolve(${jsQuote(target)});
        if (!el) return { ok: false, error: 'Element not found: ' + ${jsQuote(target)} };
        el.scrollIntoView({ block: 'center', inline: 'center' });
        var action = ${jsQuote(action)};
        if (action === 'click' || action === 'dblclick') {
          el.focus && el.focus();
          if (action === 'dblclick') { el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window })); }
          if (el.click) el.click(); else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
          return { ok: true, value: ${jsQuote(target)} };
        }
        if (action === 'fill' || action === 'clear') {
          el.focus && el.focus();
          __orcamSetValue(el, action === 'clear' ? '' : ${jsQuote(value)});
          return { ok: true, value: ${jsQuote(target)} };
        }
        if (action === 'select') {
          __orcamSetValue(el, ${jsQuote(value)});
          return { ok: true, value: String(el.value || ${jsQuote(value)}) };
        }
        if (action === 'check' || action === 'uncheck') {
          var want = ${if (checked) "true" else "false"};
          if (el.type === 'checkbox' || el.type === 'radio') {
            if (!!el.checked !== want) { el.click(); }
            if (!!el.checked !== want) { el.checked = want; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
            return { ok: true, value: !!el.checked };
          }
          if (want) { el.setAttribute('aria-checked', 'true'); if (el.getAttribute('role') === 'switch' && !el.checked) el.click(); }
          return { ok: true, value: want };
        }
        if (action === 'focus') { el.focus && el.focus(); return { ok: true, value: ${jsQuote(target)} }; }
        if (action === 'selectAll') {
          el.focus && el.focus();
          if (el.select) el.select();
          else if (window.getSelection && document.createRange) { var r = document.createRange(); r.selectNodeContents(el); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
          return { ok: true, value: ${jsQuote(target)} };
        }
        if (action === 'hover') {
          el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, view: window }));
          el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false, cancelable: true, view: window }));
          el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, cancelable: true, view: window }));
          return { ok: true, value: ${jsQuote(target)} };
        }
        if (action === 'scrollIntoView') {
          el.scrollIntoView({ block: 'center', inline: 'center' });
          return { ok: true, value: ${jsQuote(target)} };
        }
        return { ok: false, error: 'Unsupported action ' + action };
      })()
      """.trimIndent()
    val result = evaluateJson(tab.id, script) as? JSONObject ?: JSONObject()
    if (!result.optBoolean("ok")) throw BrowserBridgeException("browser_element_not_found", result.optString("error", "Element not found"))
    val outValue = result.opt("value")
    return when (action) {
      "click" -> JSONObject().put("clicked", target)
      "dblclick" -> JSONObject().put("clicked", target)
      "fill" -> JSONObject().put("filled", target)
      "clear" -> JSONObject().put("cleared", target)
      "select" -> JSONObject().put("selected", outValue?.toString() ?: value)
      "check", "uncheck" -> JSONObject().put("checked", outValue == true)
      "focus" -> JSONObject().put("focused", target)
      "selectAll" -> JSONObject().put("selected", target)
      "hover" -> JSONObject().put("hovered", target)
      "scrollIntoView" -> JSONObject().put("scrolled", target)
      else -> JSONObject().put("ok", true)
    }
  }

  private fun executeType(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val input = params.optString("input", params.optString("text", ""))
    val script =
      """
      (function(){
        ${buildResolveHelper()}
        var el = document.activeElement;
        if (!el || el === document.body || (!('value' in el) && !el.isContentEditable)) {
          el = document.querySelector('input:not([type=hidden]),textarea,[contenteditable=true]');
        }
        if (!el) return { ok: false, error: 'No focused input' };
        el.focus && el.focus();
        if (el.isContentEditable) {
          el.textContent = (el.textContent || '') + ${jsQuote(input)};
          el.dispatchEvent(new InputEvent('input', { bubbles: true, data: ${jsQuote(input)} }));
        } else {
          __orcamSetValue(el, String(el.value || '') + ${jsQuote(input)});
        }
        return { ok: true, value: true };
      })()
      """.trimIndent()
    val result = evaluateJson(tab.id, script) as? JSONObject ?: JSONObject()
    if (!result.optBoolean("ok")) throw BrowserBridgeException("browser_element_not_found", result.optString("error", "No focused input"))
    return JSONObject().put("typed", true)
  }

  private fun executeKeypress(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val key = params.optString("key", "")
    val script =
      """
      (function(){
        var key = ${jsQuote(key)};
        var el = document.activeElement || document.body;
        if (key === 'Tab') {
          var focusable = Array.prototype.slice.call(document.querySelectorAll('a[href],button,input,textarea,select,[tabindex]:not([tabindex="-1"])')).filter(function(n){ return !n.disabled && n.offsetParent !== null; });
          var idx = focusable.indexOf(el);
          var next = focusable[(idx + 1) % Math.max(focusable.length, 1)];
          if (next) next.focus();
          return { ok: true };
        }
        var code = key.length === 1 ? key.toUpperCase().charCodeAt(0) : ({ Enter: 13, Escape: 27, Backspace: 8, Delete: 46, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Tab: 9, ' ': 32 }[key] || 0);
        var ev = { key: key, code: key, keyCode: code, which: code, bubbles: true, cancelable: true };
        var down = new KeyboardEvent('keydown', ev);
        el.dispatchEvent(down);
        el.dispatchEvent(new KeyboardEvent('keypress', ev));
        if (key === 'Enter' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
          if (el.form && el.form.requestSubmit && el.type !== 'textarea') { try { el.form.requestSubmit(); } catch (e) {} }
        }
        if (key === 'Backspace' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
          var v = String(el.value || '');
          if (v.length > 0) __orcamSetValue(el, v.slice(0, -1));
        }
        el.dispatchEvent(new KeyboardEvent('keyup', ev));
        return { ok: true };
      })()
      """.trimIndent()
    val result = evaluateJson(tab.id, script) as? JSONObject ?: JSONObject()
    if (!result.optBoolean("ok")) throw BrowserBridgeException("browser_error", result.optString("error", "Keypress failed"))
    return JSONObject().put("pressed", key)
  }

  private fun executeScroll(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val direction = params.optString("direction", "down")
    val amount = params.optInt("amount", 0)
    val script =
      """
      (function(){
        var dir = ${jsQuote(direction)};
        var amount = ${if (amount > 0) amount else 0};
        var delta = amount > 0 ? amount : Math.max(300, Math.round(window.innerHeight * 0.8));
        window.scrollBy(0, dir === 'up' ? -delta : delta);
        return { ok: true };
      })()
      """.trimIndent()
    evaluateJson(tab.id, script)
    return JSONObject().put("scrolled", if (direction == "up") "up" else "down")
  }

  private fun executeWait(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val timeoutMs = params.optLong("timeout", 5000L).coerceIn(0L, 55_000L)
    val selector = params.optString("selector", "")
    val text = params.optString("text", "")
    val url = params.optString("url", "")
    val fn = params.optString("fn", "")
    val state = params.optString("state", "")
    if (selector.isBlank() && text.isBlank() && url.isBlank() && fn.isBlank()) {
      Thread.sleep(timeoutMs.coerceAtMost(30_000L))
      return JSONObject().put("waited", true)
    }
    val deadline = System.currentTimeMillis() + timeoutMs
    var lastError: String? = null
    while (true) {
      val script =
        """
        (function(){
          var selector = ${jsQuote(selector)};
          var text = ${jsQuote(text)};
          var url = ${jsQuote(url)};
          var fn = ${jsQuote(fn)};
          var state = ${jsQuote(state)};
          var ok = true;
          var detail = '';
          if (selector) {
            var el = document.querySelector(selector);
            if (state === 'hidden') ok = !el || el.offsetParent === null;
            else if (state === 'detached') ok = !el;
            else if (state === 'visible') ok = !!el && el.offsetParent !== null;
            else ok = !!el;
            if (!ok) detail = 'selector not ready: ' + selector;
          }
          if (ok && text) {
            var body = (document.body && document.body.innerText) || '';
            ok = body.indexOf(text) >= 0;
            if (!ok) detail = 'text not found: ' + text;
          }
          if (ok && url) {
            try { ok = new RegExp(url).test(location.href) || location.href.indexOf(url) >= 0; } catch (e) { ok = location.href.indexOf(url) >= 0; }
            if (!ok) detail = 'url mismatch: ' + location.href;
          }
          if (ok && fn) {
            try { ok = !!(new Function('return (' + fn + ')')()); } catch (e) { ok = false; detail = String(e); }
            if (!ok && !detail) detail = 'fn not truthy';
          }
          return { ok: ok, detail: detail };
        })()
        """.trimIndent()
      try {
        val result = evaluateJson(tab.id, script, 3000L) as? JSONObject
        if (result?.optBoolean("ok") == true) return JSONObject().put("waited", true)
        lastError = result?.optString("detail", "")
      } catch (error: Throwable) {
        lastError = error.message
      }
      if (System.currentTimeMillis() >= deadline) {
        throw BrowserBridgeException("browser_timeout", "Wait timed out${if (lastError.isNullOrBlank()) "" else ": $lastError"}")
      }
      Thread.sleep(120)
    }
  }

  private fun executeCookieGet(params: JSONObject): Any {
    val url = params.optString("url", "").takeIf { it.isNotBlank() } ?: onMain { requireTab(null).url }
    val cookieManager = CookieManager.getInstance()
    val header = cookieManager.getCookie(url) ?: ""
    val list = JSONArray()
    if (header.isNotBlank()) {
      header.split(";").forEach { part ->
        val idx = part.indexOf('=')
        if (idx > 0) {
          val name = part.substring(0, idx).trim()
          val value = part.substring(idx + 1).trim()
          val uri = runCatching { Uri.parse(url) }.getOrNull()
          list.put(
            JSONObject()
              .put("name", name)
              .put("value", value)
              .put("domain", uri?.host ?: "")
              .put("path", "/")
              .put("expires", -1)
              .put("httpOnly", false)
              .put("secure", uri?.scheme == "https")
              .put("sameSite", "Lax"),
          )
        }
      }
    }
    return JSONObject().put("cookies", list)
  }

  private fun executeCookieSet(params: JSONObject): Any {
    val name = params.optString("name", "")
    val value = params.optString("value", "")
    var domain = params.optString("domain", "")
    var path = params.optString("path", "/")
    if (domain.isBlank()) {
      val tabUrl = onMain { requireTab(null).url }
      domain = runCatching { Uri.parse(tabUrl).host }.getOrNull() ?: ""
    }
    if (name.isBlank() || domain.isBlank()) throw BrowserBridgeException("invalid_argument", "Cookie name and domain are required")
    val scheme = if (params.optBoolean("secure", false)) "https" else "http"
    val cookie = StringBuilder().append(name).append('=').append(value).append("; Domain=").append(domain).append("; Path=").append(path.ifBlank { "/" })
    if (params.optBoolean("secure", false)) cookie.append("; Secure")
    if (params.optBoolean("httpOnly", false)) cookie.append("; HttpOnly")
    val expires = params.optLong("expires", -1L)
    if (expires > 0) cookie.append("; Max-Age=").append(((expires - System.currentTimeMillis() / 1000L)).coerceAtLeast(0))
    val sameSite = params.optString("sameSite", "")
    if (sameSite.isNotBlank()) cookie.append("; SameSite=").append(sameSite)
    onMain { CookieManager.getInstance().setCookie("$scheme://$domain$path", cookie.toString()) }
    return JSONObject().put("set", true)
  }

  private fun executeCookieDelete(params: JSONObject): Any {
    val name = params.optString("name", "")
    val domain = params.optString("domain", "")
    val url = params.optString("url", "").takeIf { it.isNotBlank() } ?: onMain { requireTab(null).url }
    val cookieManager = CookieManager.getInstance()
    val header = cookieManager.getCookie(url) ?: ""
    var deleted = false
    if (header.isNotBlank()) {
      val remaining =
        header.split(";").map { it.trim() }.filter { part ->
          val idx = part.indexOf('=')
          val cookieName = if (idx > 0) part.substring(0, idx).trim() else ""
          if (cookieName == name) {
            deleted = true
            false
          } else true
        }
      val scheme = runCatching { Uri.parse(url).scheme }.getOrNull() ?: "https"
      val host = runCatching { Uri.parse(url).host }.getOrNull() ?: ""
      if (deleted && host.isNotBlank()) {
        val rebuilt = remaining.joinToString("; ")
        onMain { cookieManager.setCookie("$scheme://$host/", rebuilt) }
      }
    }
    if (domain.isNotBlank() && !deleted) {
      val conn = runCatching { URL("$url") }.getOrNull()
      if (conn != null) {
        onMain { cookieManager.setCookie(url, "$name=; Domain=$domain; Path=/; Max-Age=0") }
        deleted = true
      }
    }
    return JSONObject().put("deleted", deleted)
  }

  private fun executeStorage(params: JSONObject, mode: String): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val area = if (params.optString("area", "local") == "session") "sessionStorage" else "localStorage"
    val key = params.optString("key", "")
    val value = params.optString("value", "")
    val script =
      when (mode) {
        "get" -> "(function(){try{return {ok:true,value:$area.getItem(${jsQuote(key)})};}catch(e){return {ok:false,error:String(e)}}})()"
        "set" -> "(function(){try{$area.setItem(${jsQuote(key)}, ${jsQuote(value)});return {ok:true,value:true};}catch(e){return {ok:false,error:String(e)}}})()"
        else -> "(function(){try{$area.clear();return {ok:true,value:true};}catch(e){return {ok:false,error:String(e)}}})()"
      }
    val result = evaluateJson(tab.id, script) as? JSONObject ?: JSONObject()
    if (!result.optBoolean("ok")) throw BrowserBridgeException("script_error", result.optString("error", "Storage operation failed"))
    return JSONObject().put("ok", true).put("value", result.opt("value") ?: JSONObject.NULL)
  }

  private fun executeDialog(params: JSONObject, accept: Boolean): Any {
    return onMain {
      val tab = requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() })
      val dialog = tab.pendingDialog ?: throw BrowserBridgeException("browser_no_dialog", "No JavaScript dialog is open on this page")
      tab.pendingDialog = null
      try {
        if (accept) {
          if (dialog.type == "prompt") dialog.promptResult?.confirm(params.optString("text", dialog.defaultValue ?: "")) else dialog.jsResult?.confirm()
        } else {
          if (dialog.type == "prompt") dialog.promptResult?.cancel() else dialog.jsResult?.cancel()
        }
      } catch (_: Throwable) {}
      emitStateChanged()
      JSONObject().put("accepted", accept)
    }
  }

  private fun executeDownload(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    val selector = params.optString("selector", "")
    val url = params.optString("url", "")
    val resolvedUrl =
      url.ifBlank {
        val script =
          "(function(){var el=document.querySelector(${jsQuote(selector)});return el ? (el.href || el.getAttribute('href') || '') : '';})()"
        (evaluateJson(tab.id, script) as? String) ?: ""
      }
    if (resolvedUrl.isBlank()) throw BrowserBridgeException("invalid_argument", "No download link found")
    onMain {
      val target = if (resolvedUrl.startsWith("blob:") || resolvedUrl.startsWith("data:")) {
        val js =
          "(function(){var a=document.createElement('a');a.href=${jsQuote(resolvedUrl)};a.download=${jsQuote(params.optString("filename", "download"))};document.body.appendChild(a);a.click();a.remove();})()"
        tab.webView.evaluateJavascript(js, null)
      } else {
        handleDownload(tab, resolvedUrl, null, null, null)
      }
      target
    }
    return JSONObject().put("downloaded", true)
  }

  private fun executeFocusTab(params: JSONObject): Any {
    val id = params.optString("browserPageId", "").takeIf { it.isNotBlank() }
    val worktreeId = params.optString("worktreeId", "").takeIf { it.isNotBlank() }
    val show = params.optBoolean("show", true)
    val info = onMain {
      val tab = id?.let { tabs[it] } ?: activeTabId?.let { tabs[it] }
      if (tab != null && tab.id != activeTabId) {
        activeTabId = tab.id
        attachActiveToHosts()
        emitStateChanged()
      }
      tabJsonOrNull(tab)
    }
    emitFocus(info?.optString("browserPageId"), worktreeId, info?.optString("url"), show)
    return JSONObject().put("ok", true)
  }

  private fun tabJsonOrNull(tab: TabState?): JSONObject? = tab?.let { onMain { tabJson(it, indexOf(it)) } }

  private fun executeGetUrl(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    return JSONObject().put("url", tab.url).put("title", tab.title)
  }

  private fun executePageInfo(params: JSONObject): Any {
    val tab = onMain { requireTab(params.optString("browserPageId", "").takeIf { it.isNotBlank() }) }
    return onMain { tabJson(tab, indexOf(tab)) }
  }

  // ---- Native UI helpers ----

  fun uiNavigate(url: String) {
    postMain {
      val target = url.trim()
      if (target.isBlank()) return@postMain
      val normalized = if (target.startsWith("http://") || target.startsWith("https://") || target.startsWith("about:") || target.startsWith("file:")) target else "https://$target"
      val tab = activeTabId?.let { tabs[it] } ?: createTabOnMain("about:blank", null)
      tab.loading = true
      tab.loadFinished = false
      tab.webView.loadUrl(normalized)
    }
  }

  fun uiOpenTab(url: String) {
    postMain { createTabOnMain(url.ifBlank { "about:blank" }, null) }
  }

  fun uiGoBack() {
    postMain {
      val tab = activeTabId?.let { tabs[it] } ?: return@postMain
      if (tab.webView.canGoBack()) {
        tab.loading = true
        tab.loadFinished = false
        tab.webView.goBack()
      }
    }
  }

  fun uiGoForward() {
    postMain {
      val tab = activeTabId?.let { tabs[it] } ?: return@postMain
      if (tab.webView.canGoForward()) {
        tab.loading = true
        tab.loadFinished = false
        tab.webView.goForward()
      }
    }
  }

  fun uiReload() {
    postMain {
      val tab = activeTabId?.let { tabs[it] } ?: return@postMain
      tab.loading = true
      tab.loadFinished = false
      tab.webView.reload()
    }
  }

  fun uiStop() {
    postMain {
      val tab = activeTabId?.let { tabs[it] } ?: return@postMain
      tab.webView.stopLoading()
      tab.loading = false
      tab.loadFinished = true
      emitStateChanged()
    }
  }

  fun uiSwitchTab(id: String) {
    postMain {
      if (tabs.containsKey(id)) {
        activeTabId = id
        attachActiveToHosts()
        emitStateChanged()
      }
    }
  }

  fun uiCloseTab(id: String) {
    postMain { destroyTabLocked(id) }
  }

  fun uiState(): Map<String, Any?> =
    if (Looper.myLooper() == Looper.getMainLooper()) {
      browserStateMap().also { cachedState = it }
    } else {
      cachedState
    }

  fun currentWebView(id: String): WebView? = onMain { tabs[id]?.webView }

  fun uiDialogAnswer(accept: Boolean, text: String?) {
    postMain {
      val tab = activeTabId?.let { tabs[it] } ?: return@postMain
      val dialog = tab.pendingDialog ?: return@postMain
      tab.pendingDialog = null
      try {
        if (accept) {
          if (dialog.type == "prompt") dialog.promptResult?.confirm(text ?: dialog.defaultValue ?: "") else dialog.jsResult?.confirm()
        } else {
          if (dialog.type == "prompt") dialog.promptResult?.cancel() else dialog.jsResult?.cancel()
        }
      } catch (_: Throwable) {}
      emitStateChanged()
    }
  }

  companion object {
    const val EVENT_FOCUS = "orcamLocalBrowserFocus"
    const val EVENT_STATE_CHANGED = "orcamLocalBrowserStateChanged"

    @Volatile private var instance: LocalWebViewBrowserManager? = null

    fun get(context: Context): LocalWebViewBrowserManager =
      instance ?: synchronized(this) {
        instance ?: LocalWebViewBrowserManager(context.applicationContext).also { instance = it }
      }
  }
}
