package com.grandmasterstudio.app

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import com.grandmasterstudio.app.auth.LocalAuthRepository
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.FileInputStream
import java.io.InputStream
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class MainActivity : ComponentActivity() {

    companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val START_URL = "https://$APP_HOST/index.html"
        private const val DEFAULT_BG_HEX = "#050505"
    }

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private var bootOverlay: FrameLayout? = null
    private var currentBgColor: Int = Color.parseColor(DEFAULT_BG_HEX)
    private var currentIsLightTheme: Boolean = false
    private var webPageLoaded: Boolean = false
    private var initialUpdateCheckTriggered: Boolean = false
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null

    private lateinit var fileChooserLauncher: ActivityResultLauncher<Intent>
    private lateinit var appUpdater: AppUpdater
    private lateinit var dlcPackManager: DlcPackManager
    private lateinit var localAuthRepository: LocalAuthRepository
    private val authExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private var connectivityManager: ConnectivityManager? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }

        localAuthRepository = LocalAuthRepository(applicationContext)
        appUpdater = AppUpdater(this) { stateJson ->
            dispatchUpdateStateToWeb(stateJson)
        }
        dlcPackManager = DlcPackManager(
            context = applicationContext,
            onProgressEvent = { progressJson -> dispatchNativeDlcProgress(progressJson) },
            onResultEvent = { requestId, resultJson -> dispatchNativeDlcResult(requestId, resultJson) }
        )
        registerNetworkReconnectListener()

        fileChooserLauncher = registerForActivityResult(
            ActivityResultContracts.StartActivityForResult()
        ) { result ->
            val callback = fileUploadCallback
            fileUploadCallback = null
            if (callback == null) return@registerForActivityResult
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            callback.onReceiveValue(uris)
        }

        rootContainer = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(currentBgColor)
        }

        // True immersive edge-to-edge full screen: only pad bottom when the soft keyboard (IME) opens,
        // keeping status and navigation bars hidden with zero letterboxing around the WebView.
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(0, 0, 0, ime.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val assetLoader = buildAssetLoader()

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(currentBgColor)
            overScrollMode = WebView.OVER_SCROLL_NEVER
            setLayerType(android.view.View.LAYER_TYPE_HARDWARE, null)

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                cacheMode = WebSettings.LOAD_DEFAULT
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                textZoom = 100
            }

            CookieManager.getInstance().setAcceptCookie(true)

            addJavascriptInterface(AndroidBridge(), "Android")

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    view: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileUploadCallback?.onReceiveValue(null)
                    fileUploadCallback = filePathCallback
                    return try {
                        val intent = fileChooserParams?.createIntent()
                            ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "*/*"
                            }
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (_: ActivityNotFoundException) {
                        fileUploadCallback?.onReceiveValue(null)
                        fileUploadCallback = null
                        false
                    }
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val uri = request?.url ?: return null
                    if (!APP_HOST.equals(uri.host, ignoreCase = true)) {
                        return null
                    }
                    tryServeRangeAsset(request, uri.path)?.let { return it }
                    return assetLoader.shouldInterceptRequest(uri)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    return handleExternalNavigation(uri)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    webPageLoaded = true
                    dismissBootOverlay()
                    dispatchUpdateStateToWeb(appUpdater.getSnapshotJson())
                    if (!initialUpdateCheckTriggered) {
                        initialUpdateCheckTriggered = true
                        appUpdater.checkForUpdates(isManual = false)
                    }
                }
            }

            setDownloadListener { url, _, _, _, _ ->
                if (!url.isNullOrBlank()) {
                    openInCustomTab(url)
                }
            }
        }

        rootContainer.addView(webView)
        if (savedInstanceState == null) {
            val overlay = buildBootOverlay()
            bootOverlay = overlay
            rootContainer.addView(overlay)
        }
        setContentView(rootContainer)
        applySystemBarAppearance(currentBgColor, currentIsLightTheme)

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    webView.evaluateJavascript(
                        "(function(){return typeof window.__handleAndroidBack==='function' ? Boolean(window.__handleAndroidBack()) : false;})()"
                    ) { result ->
                        val handled = result == "true"
                        if (!handled) {
                            if (webView.canGoBack()) {
                                webView.goBack()
                            } else {
                                moveTaskToBack(true)
                            }
                        }
                    }
                }
            }
        )

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(START_URL)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        applyImmersiveFullscreen()
        appUpdater.onActivityResumed()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveFullscreen()
        }
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        unregisterNetworkReconnectListener()
        bootOverlay?.animate()?.cancel()
        bootOverlay = null
        appUpdater.shutdown()
        dlcPackManager.shutdown()
        authExecutor.shutdownNow()
        fileUploadCallback?.onReceiveValue(null)
        fileUploadCallback = null
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }

    private fun registerNetworkReconnectListener() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        connectivityManager = cm
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                if (webPageLoaded) {
                    appUpdater.checkForUpdatesIfDue("reconnect", minIntervalMs = 15_000L)
                }
            }
        }
        networkCallback = callback
        try {
            cm.registerDefaultNetworkCallback(callback)
        } catch (_: Exception) {
            networkCallback = null
        }
    }

    private fun unregisterNetworkReconnectListener() {
        val cm = connectivityManager
        val callback = networkCallback
        if (cm != null && callback != null) {
            try {
                cm.unregisterNetworkCallback(callback)
            } catch (_: Exception) {
                // ignore if already unregistered
            }
        }
        networkCallback = null
    }

    private fun dp(value: Int): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP,
        value.toFloat(),
        resources.displayMetrics
    ).toInt()

    private fun buildBootOverlay(): FrameLayout {
        val overlay = FrameLayout(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(currentBgColor)
            isClickable = true
            isFocusable = false
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
            contentDescription = "Loading Grandmaster Studio"
        }

        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        }

        val logo = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            layoutParams = LinearLayout.LayoutParams(dp(64), dp(64)).apply {
                bottomMargin = dp(14)
            }
        }

        val title = TextView(this).apply {
            text = "Grandmaster Studio"
            setTextColor(Color.parseColor("#E4E4E7"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(14)
            }
        }

        val progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            indeterminateTintList = ColorStateList.valueOf(Color.parseColor("#34D399"))
            layoutParams = LinearLayout.LayoutParams(dp(140), dp(4))
        }

        column.addView(logo)
        column.addView(title)
        column.addView(progress)
        overlay.addView(column)
        return overlay
    }

    private fun dismissBootOverlay() {
        val overlay = bootOverlay ?: return
        runOnUiThread {
            if (bootOverlay == null) return@runOnUiThread
            overlay.animate()
                .alpha(0f)
                .setDuration(220L)
                .withEndAction {
                    (overlay.parent as? ViewGroup)?.removeView(overlay)
                    if (bootOverlay === overlay) {
                        bootOverlay = null
                    }
                }
                .start()
        }
    }

    private fun buildAssetLoader(): WebViewAssetLoader {
        val assetsHandler = WebViewAssetLoader.AssetsPathHandler(this)
        return WebViewAssetLoader.Builder()
            .setDomain(APP_HOST)
            .addPathHandler("/") { path ->
                val cleanPath = path.trimStart('/').ifEmpty { "index.html" }
                val otaStream = WebOtaStore.openAssetStream(this, cleanPath)
                if (otaStream != null) {
                    val mime = resolveMimeType(cleanPath) ?: "application/octet-stream"
                    return@addPathHandler WebResourceResponse(mime, null, otaStream)
                }

                var response = assetsHandler.handle(cleanPath)
                var servedPath = cleanPath
                if ((response == null || response.data == null) && !cleanPath.contains('.')) {
                    val otaIndex = WebOtaStore.openAssetStream(this, "index.html")
                    if (otaIndex != null) {
                        return@addPathHandler WebResourceResponse("text/html", null, otaIndex)
                    }
                    response = assetsHandler.handle("index.html")
                    servedPath = "index.html"
                }
                if (response != null && response.data != null) {
                    val explicitMime = resolveMimeType(servedPath)
                    if (explicitMime != null) {
                        response.mimeType = explicitMime
                    }
                }
                response
            }
            .build()
    }

    private fun tryServeRangeAsset(
        request: WebResourceRequest,
        rawPath: String?
    ): WebResourceResponse? {
        val cleanPath = rawPath?.trimStart('/') ?: return null
        val lower = cleanPath.lowercase()
        if (!lower.endsWith(".bin") && !lower.endsWith(".sqlite")) {
            return null
        }
        val method = request.method?.uppercase() ?: "GET"
        val rangeHeader = request.requestHeaders?.entries
            ?.firstOrNull { it.key.equals("Range", ignoreCase = true) }
            ?.value
        if (method != "HEAD" && rangeHeader.isNullOrBlank()) {
            return null
        }
        val mime = resolveMimeType(cleanPath) ?: "application/octet-stream"
        val afd = try {
            assets.openFd(cleanPath)
        } catch (_: Exception) {
            return null
        }
        val totalLen = afd.length
        if (totalLen <= 0L) {
            try {
                afd.close()
            } catch (_: Exception) {
            }
            return null
        }
        if (method == "HEAD") {
            try {
                afd.close()
            } catch (_: Exception) {
            }
            val headers = mapOf(
                "Accept-Ranges" to "bytes",
                "Content-Length" to totalLen.toString(),
                "Cache-Control" to "public, max-age=86400"
            )
            return WebResourceResponse(mime, null, 200, "OK", headers, ByteArrayInputStream(ByteArray(0)))
        }

        val match = Regex("^bytes=(\\d*)-(\\d*)$", RegexOption.IGNORE_CASE).matchEntire(rangeHeader!!.trim())
        if (match == null) {
            try {
                afd.close()
            } catch (_: Exception) {
            }
            return null
        }
        val startGroup = match.groupValues[1]
        val endGroup = match.groupValues[2]
        if (startGroup.isEmpty() && endGroup.isEmpty()) {
            try {
                afd.close()
            } catch (_: Exception) {
            }
            return null
        }
        val (start, end) = if (startGroup.isEmpty()) {
            val suffix = endGroup.toLongOrNull() ?: 0L
            if (suffix <= 0L) {
                try {
                    afd.close()
                } catch (_: Exception) {
                }
                return WebResourceResponse("text/plain", "utf-8", 416, "Range Not Satisfiable", mapOf("Content-Range" to "bytes */$totalLen"), ByteArrayInputStream(ByteArray(0)))
            }
            maxOf(0L, totalLen - suffix) to (totalLen - 1L)
        } else {
            val parsedStart = startGroup.toLongOrNull() ?: 0L
            val parsedEnd = endGroup.toLongOrNull() ?: (totalLen - 1L)
            parsedStart to minOf(parsedEnd, totalLen - 1L)
        }
        if (start < 0L || start >= totalLen || end < start) {
            try {
                afd.close()
            } catch (_: Exception) {
            }
            val headers = mapOf("Content-Range" to "bytes */$totalLen")
            return WebResourceResponse("text/plain", "utf-8", 416, "Range Not Satisfiable", headers, ByteArrayInputStream(ByteArray(0)))
        }
        val sliceLen = (end - start) + 1L

        val fis = try {
            FileInputStream(afd.fileDescriptor).also { stream ->
                stream.channel.position(afd.startOffset + start)
            }
        } catch (_: Exception) {
            try {
                afd.close()
            } catch (_: Exception) {
            }
            return null
        }
        var remaining = sliceLen
        var closed = false
        val boundedStream = object : InputStream() {

            override fun read(): Int {
                if (remaining <= 0L) return -1
                val b = fis.read()
                if (b >= 0) remaining -= 1L
                return b
            }

            override fun read(b: ByteArray, off: Int, len: Int): Int {
                if (remaining <= 0L) return -1
                val toRead = minOf(len.toLong(), remaining).toInt()
                val n = fis.read(b, off, toRead)
                if (n > 0) remaining -= n.toLong()
                return n
            }

            override fun close() {
                if (!closed) {
                    closed = true
                    try {
                        fis.close()
                    } finally {
                        afd.close()
                    }
                }
            }
        }

        val headers = mapOf(
            "Accept-Ranges" to "bytes",
            "Content-Length" to sliceLen.toString(),
            "Content-Range" to "bytes $start-$end/$totalLen",
            "Cache-Control" to "public, max-age=86400"
        )
        return WebResourceResponse(mime, null, 206, "Partial Content", headers, boundedStream)
    }

    private fun resolveMimeType(path: String): String? {
        val lower = path.substringBefore('?').substringBefore('#').lowercase()
        return when {
            lower.endsWith(".wasm") -> "application/wasm"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".json") || lower.endsWith(".webmanifest") -> "application/json"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".bin") -> "application/octet-stream"
            lower.endsWith(".sqlite") -> "application/vnd.sqlite3"
            lower.endsWith(".txt") -> "text/plain"
            else -> null
        }
    }

    private fun handleExternalNavigation(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme == "https" && APP_HOST.equals(uri.host, ignoreCase = true)) {
            return false
        }
        if (scheme == "http" || scheme == "https") {
            openInCustomTab(uri.toString())
            return true
        }
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        } catch (_: ActivityNotFoundException) {
            true
        }
    }

    private fun openInCustomTab(url: String) {
        val uri = try {
            Uri.parse(url)
        } catch (_: Exception) {
            return
        }
        val scheme = uri.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") return

        val colorParams = CustomTabColorSchemeParams.Builder()
            .setToolbarColor(currentBgColor)
            .setNavigationBarColor(currentBgColor)
            .build()

        val customTabsIntent = CustomTabsIntent.Builder()
            .setDefaultColorSchemeParams(colorParams)
            .setColorScheme(
                if (currentIsLightTheme) CustomTabsIntent.COLOR_SCHEME_LIGHT
                else CustomTabsIntent.COLOR_SCHEME_DARK
            )
            .setShowTitle(true)
            .build()

        try {
            customTabsIntent.launchUrl(this, uri)
        } catch (_: ActivityNotFoundException) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, uri))
            } catch (_: ActivityNotFoundException) {
                // No browser installed
            }
        }
    }

    private fun dispatchNativeAuthResult(requestId: String, resultJson: JSONObject) {
        val idLiteral = JSONObject.quote(requestId)
        val payloadLiteral = resultJson.toString()
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__onNativeAuthResult && window.__onNativeAuthResult($idLiteral, $payloadLiteral);",
                null
            )
        }
    }

    private fun dispatchUpdateStateToWeb(stateJson: JSONObject) {
        if (!webPageLoaded) return
        val jsonLiteral = stateJson.toString()
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__onAndroidUpdateState && window.__onAndroidUpdateState($jsonLiteral);",
                null
            )
        }
    }

    private fun dispatchNativeDlcProgress(progressJson: JSONObject) {
        if (!webPageLoaded) return
        val jsonLiteral = progressJson.toString()
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__onNativeDlcProgress && window.__onNativeDlcProgress($jsonLiteral);",
                null
            )
        }
    }

    private fun dispatchNativeDlcResult(requestId: String, resultJson: JSONObject) {
        val idLiteral = JSONObject.quote(requestId)
        val payloadLiteral = resultJson.toString()
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__onNativeDlcResult && window.__onNativeDlcResult($idLiteral, $payloadLiteral);",
                null
            )
        }
    }

    private fun applyImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
            isAppearanceLightStatusBars = currentIsLightTheme
            isAppearanceLightNavigationBars = currentIsLightTheme
        }
    }

    private fun applySystemBarAppearance(bgColor: Int, isLight: Boolean) {
        currentBgColor = bgColor
        currentIsLightTheme = isLight
        rootContainer.setBackgroundColor(bgColor)
        webView.setBackgroundColor(bgColor)
        enableEdgeToEdge(
            statusBarStyle = if (isLight) {
                SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
            } else {
                SystemBarStyle.dark(Color.TRANSPARENT)
            },
            navigationBarStyle = if (isLight) {
                SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
            } else {
                SystemBarStyle.dark(Color.TRANSPARENT)
            }
        )
        applyImmersiveFullscreen()
    }

    @Suppress("DEPRECATION")
    private fun triggerVibration(durationMs: Long) {
        val safeDuration = durationMs.coerceIn(5L, 250L)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            vm?.defaultVibrator?.vibrate(
                VibrationEffect.createOneShot(safeDuration, VibrationEffect.DEFAULT_AMPLITUDE)
            )
        } else {
            val vibrator = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            if (vibrator != null && vibrator.hasVibrator()) {
                vibrator.vibrate(
                    VibrationEffect.createOneShot(safeDuration, VibrationEffect.DEFAULT_AMPLITUDE)
                )
            }
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun setSystemBarStyle(bgHex: String, isLight: Boolean) {
            val parsedColor = try {
                Color.parseColor(bgHex)
            } catch (_: Exception) {
                Color.parseColor(DEFAULT_BG_HEX)
            }
            runOnUiThread {
                applySystemBarAppearance(parsedColor, isLight)
            }
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            runOnUiThread {
                openInCustomTab(url)
            }
        }

        @JavascriptInterface
        fun authDispatch(requestId: String, action: String, payloadJson: String) {
            authExecutor.execute {
                val response = localAuthRepository.dispatch(action, payloadJson)
                dispatchNativeAuthResult(requestId, response)
            }
        }

        @JavascriptInterface
        fun vibrate(durationMs: Long) {
            runOnUiThread {
                triggerVibration(durationMs)
            }
        }

        @JavascriptInterface
        fun minimizeApp() {
            runOnUiThread {
                moveTaskToBack(true)
            }
        }

        @JavascriptInterface
        fun checkForAppUpdate() {
            appUpdater.checkForUpdates(isManual = true)
        }

        @JavascriptInterface
        fun checkForAppUpdateSilent() {
            appUpdater.checkForUpdatesIfDue("web_online", minIntervalMs = 15_000L)
        }

        @JavascriptInterface
        fun startApkUpdateDownload() {
            appUpdater.startUpdateDownload(forceFullApk = false)
        }

        @JavascriptInterface
        fun startFullApkFallbackDownload() {
            appUpdater.startUpdateDownload(forceFullApk = true)
        }

        @JavascriptInterface
        fun reloadUpdatedApp() {
            runOnUiThread {
                webView.clearCache(false)
                webView.loadUrl(START_URL)
            }
        }

        @JavascriptInterface
        fun cancelApkUpdateDownload() {
            appUpdater.cancelDownload()
        }

        @JavascriptInterface
        fun dismissUpdateForSession(versionCode: Int) {
            appUpdater.dismissForSession(versionCode)
        }

        @JavascriptInterface
        fun dismissUpdateVersion(versionCode: Int, versionName: String) {
            appUpdater.dismissForSession(versionCode, versionName)
        }

        @JavascriptInterface
        fun installDownloadedUpdate() {
            runOnUiThread {
                appUpdater.installPendingUpdate()
            }
        }

        @JavascriptInterface
        fun openInstallPermissionSettings() {
            runOnUiThread {
                appUpdater.openInstallPermissionSettings()
            }
        }

        @JavascriptInterface
        fun getAppUpdateState(): String {
            return appUpdater.getSnapshotJson().toString()
        }

        @JavascriptInterface
        fun dlcDispatch(requestId: String, action: String, payloadJson: String) {
            dlcPackManager.dispatch(requestId, action, payloadJson)
        }
    }
}
