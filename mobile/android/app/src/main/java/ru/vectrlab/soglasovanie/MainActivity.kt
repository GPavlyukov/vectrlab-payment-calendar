package ru.vectrlab.soglasovanie

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.OpenableColumns
import android.provider.Settings
import android.widget.FrameLayout
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import org.json.JSONArray
import org.json.JSONObject
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import de.blinkt.openvpn.core.VpnStatus

/**
 * Оболочка: WebView с интерфейсом из assets/web и мост VLNative.call(json) → VL.onNative(id, json).
 * Сеть, ключ устройства, VPN, камера и голос — здесь; интерфейс получает только данные.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private lateinit var api: ApiClient
    private lateinit var vpn: VpnController
    private lateinit var speech: Speech
    private val io = Executors.newFixedThreadPool(3)

    private var scanId: String? = null
    private var pickId: String? = null
    private var listenId: String? = null
    private var vpnId: String? = null
    private var batteryId: String? = null
    private var pendingMicId: String? = null

    private val scanLauncher = registerForActivityResult(ScanContract()) { r ->
        val id = scanId ?: return@registerForActivityResult
        scanId = null
        reply(id, if (r.contents != null) JSONObject().put("text", r.contents) else JSONObject().put("error", "cancel"))
    }
    private val pickLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> onOvpnPicked(uri) }
    private val vpnConsent = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val id = vpnId ?: return@registerForActivityResult
        vpnId = null
        if (r.resultCode == RESULT_OK) reply(id, try { JSONObject().put("state", vpn.connect()) } catch (e: Exception) { JSONObject().put("error", e.message) })
        else reply(id, JSONObject().put("error", "Без разрешения на VPN приложение не подключится к сети предприятия"))
    }
    private val micPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        val id = pendingMicId ?: return@registerForActivityResult
        pendingMicId = null
        if (ok) startListening(id) else reply(id, JSONObject().put("error", "Нет доступа к микрофону — разрешите его в настройках"))
    }
    private val batteryLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        val id = batteryId ?: return@registerForActivityResult
        batteryId = null
        reply(id, JSONObject().put("ignored", ignoringBattery()))
    }
    private val notifPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instance = this
        api = ApiClient(this); vpn = VpnController(this); speech = Speech(this)
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true // внешние ссылки не открываем
            override fun onPageFinished(view: WebView, url: String) { handleIntent(intent) }
        }
        web.addJavascriptInterface(Bridge(), "VLNative")
        // Интерфейс не заходит под строку состояния, вырез камеры и панель навигации — на всех экранах;
        // клавиатура поднимает низ страницы (поле комментария остается видно)
        val root = FrameLayout(this)
        root.setBackgroundColor(Color.WHITE)
        root.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = true        // темные значки на белой строке состояния
            isAppearanceLightNavigationBars = true
        }
        web.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            notifPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        SyncService.start(this)
    }

    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); handleIntent(intent) }
    /** Приложение открыто: подключаем VPN и проверяем реестры (каждые 20 с, пока открыто). */
    override fun onStart() {
        super.onStart()
        App.inForeground = true
        io.execute { vpn.connectIfReady() }
        SyncService.start(this)
        sendEvent("resume", "{}")
        sendEvent("vpn", JSONObject().put("state", vpn.state()).toString())
    }

    /** Приложение закрыто или свернуто: последняя проверка и отключение VPN; дальше — проверка раз в минуту. */
    override fun onStop() {
        if (!isChangingConfigurations) {
            App.inForeground = false
            SyncService.start(this, SyncService.ACTION_LEAVE)
        }
        super.onStop()
    }
    override fun onDestroy() { if (instance === this) instance = null; speech.cancel(); io.shutdown(); super.onDestroy() }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("(function(){var b=document.querySelector('[data-act=sheet-close],[data-act=close]');if(b&&b.offsetParent){b.click();return 1}return 0})()") { r ->
            if (r != "1") @Suppress("DEPRECATION") super.onBackPressed()
        }
    }

    private fun handleIntent(i: Intent?) {
        i?.getStringExtra("registerId")?.let { sendEvent("openRegister", JSONObject().put("id", it).toString()); i.removeExtra("registerId") }
        if (i?.action == Intent.ACTION_VIEW && i.data != null) onOvpnPicked(i.data, notify = true)
    }

    fun sendEvent(name: String, json: String) = runOnUiThread {
        web.evaluateJavascript("window.VL&&VL.onEvent(${JSONObject.quote(name)},${JSONObject.quote(json)})", null)
    }

    private fun reply(id: String, result: JSONObject) = runOnUiThread {
        web.evaluateJavascript("window.VL&&VL.onNative(${JSONObject.quote(id)},${JSONObject.quote(result.toString())})", null)
    }

    private fun ignoringBattery() = getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)

    private fun onOvpnPicked(uri: Uri?, notify: Boolean = false) {
        val id = pickId; pickId = null
        if (uri == null) { if (id != null) reply(id, JSONObject().put("error", "cancel")); return }
        io.execute {
            val result = try {
                var name = "профиль.ovpn"
                contentResolver.query(uri, null, null, null, null)?.use { c ->
                    val col = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (col >= 0 && c.moveToFirst()) name = c.getString(col)
                }
                val text = contentResolver.openInputStream(uri)!!.use { it.readBytes().toString(Charsets.UTF_8) }
                require(text.length < 200_000) { "Файл слишком большой для профиля .ovpn" }
                val p = vpn.saveProfile(name, text)
                JSONObject().put("name", p.name).put("server", p.server).put("routes", JSONArray(p.routes))
                    .put("certUntil", p.certUntil ?: "").put("needsKeyPassword", p.needsKeyPassword)
                    .put("needsLogin", p.needsLogin).put("hasChallenge", p.hasChallenge)
            } catch (e: Exception) { JSONObject().put("error", e.message ?: "Не удалось прочитать файл") }
            if (id != null) reply(id, result) else if (notify) sendEvent("profile", result.toString())
        }
    }

    private fun startListening(id: String) = runOnUiThread {
        listenId = id
        speech.listen { text, offline, err ->
            if (listenId != id) return@listen
            listenId = null
            reply(id, if (text != null) JSONObject().put("text", text).put("offline", offline) else JSONObject().put("error", err ?: "cancel"))
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun call(json: String) {
            val req = JSONObject(json)
            val id = req.getString("id")
            val a = req.optJSONObject("args") ?: JSONObject()
            when (req.getString("op")) {
                "http" -> io.execute {
                    val res = try {
                        val r = api.request(a.getString("method"), a.getString("path"), a.optString("body").ifEmpty { null }, a.optString("etag"))
                        JSONObject().put("status", r.status).put("body", r.body).put("etag", r.etag)
                    } catch (e: Exception) { JSONObject().put("error", "Нет связи с ERP: " + (e.message ?: e.javaClass.simpleName)) }
                    reply(id, res)
                }
                "saveConnection" -> reply(id, try {
                    api.save(a.getString("url"), a.getString("device"), a.getString("key")); JSONObject().put("ok", true)
                } catch (e: Exception) { JSONObject().put("error", e.message) })
                "getConnection" -> reply(id, JSONObject().put("connected", api.hasConnection()).put("url", api.url() ?: "").put("device", api.device() ?: "")
                    .put("login", api.login() ?: ""))
                "setLogin" -> reply(id, try {
                    api.setLogin(a.optString("login"), a.optString("password")); JSONObject().put("ok", true).put("login", api.login() ?: "")
                } catch (e: Exception) { JSONObject().put("error", e.message) })
                "forget" -> {
                    api.forget(); SyncService.reset(this@MainActivity)
                    stopService(Intent(this@MainActivity, SyncService::class.java))
                    io.execute { vpn.disconnect() }
                    reply(id, JSONObject().put("ok", true))
                }
                "syncNow" -> { SyncService.start(this@MainActivity); reply(id, JSONObject().put("ok", true)) }   // значок и уведомления — сразу
                "appInfo" -> reply(id, JSONObject().put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
                    .put("os", "Android ${Build.VERSION.RELEASE}").put("version", BuildConfig.VERSION_NAME))
                "setPoll" -> {
                    SyncService.setPoll(this@MainActivity, a.optInt("foreground", 20), a.optInt("background", 60),
                        a.optString("nightFrom", "21:00"), a.optString("nightTo", "07:00"))
                    SyncService.start(this@MainActivity)
                    reply(id, JSONObject().put("ok", true))
                }
                "scanQr" -> runOnUiThread {
                    scanId = id
                    scanLauncher.launch(ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                        .setPrompt("Наведите камеру на QR-код из настроек платежного календаря").setBeepEnabled(false).setOrientationLocked(false))
                }
                "listen" -> runOnUiThread {
                    if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) startListening(id)
                    else { pendingMicId = id; micPermission.launch(Manifest.permission.RECORD_AUDIO) }
                }
                "listenCancel" -> runOnUiThread {
                    speech.cancel()
                    listenId?.let { reply(it, JSONObject().put("error", "cancel")) }; listenId = null
                    reply(id, JSONObject().put("ok", true))
                }
                "pickOvpn" -> runOnUiThread { pickId = id; pickLauncher.launch(arrayOf("*/*")) }
                "vpnLog" -> io.execute {
                    val fmt = SimpleDateFormat("HH:mm:ss", Locale.US)
                    val text = try {
                        VpnStatus.getlogbuffer().takeLast(200).joinToString("\n") { fmt.format(Date(it.logtime)) + "  " + it.getString(this@MainActivity) }
                    } catch (e: Exception) { "Журнал недоступен: " + e.message }
                    reply(id, JSONObject().put("text", text).put("state", vpn.state()))
                }
                "probe" -> io.execute {
                    val res = JSONObject()
                    try {
                        val u = URI(a.optString("url").ifEmpty { null } ?: api.url() ?: throw IllegalStateException("Адрес сервиса не известен — отсканируйте QR-код"))
                        val port = if (u.port > 0) u.port else if (u.scheme == "https") 443 else 80
                        res.put("target", "${u.host}:$port")
                        android.net.TrafficStats.setThreadStatsTag(ApiClient.TRAFFIC_TAG)
                        val t0 = System.currentTimeMillis()
                        Socket().use { it.connect(InetSocketAddress(u.host, port), 5000) }
                        res.put("ok", true).put("ms", System.currentTimeMillis() - t0)
                    } catch (e: Exception) {
                        res.put("ok", false).put("error", e.javaClass.simpleName + ": " + (e.message ?: ""))
                    }
                    reply(id, res)
                }
                "copy" -> runOnUiThread {
                    getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("VectrLab", a.optString("text")))
                    reply(id, JSONObject().put("ok", true))
                }
                "vpnState" -> reply(id, JSONObject().put("state", vpn.state()).put("message", VpnState.message))
                "vpnConnect" -> runOnUiThread {
                    vpn.saveSecrets(a.optString("keyPassword"), a.optString("login"), a.optString("password"))
                    val consent = vpn.consentIntent(this@MainActivity)
                    if (consent != null) { vpnId = id; vpnConsent.launch(consent) }
                    else reply(id, try { JSONObject().put("state", vpn.connect()) } catch (e: Exception) { JSONObject().put("error", e.message) })
                }
                "requestIgnoreBattery" -> runOnUiThread {
                    if (ignoringBattery()) reply(id, JSONObject().put("ignored", true))
                    else {
                        batteryId = id
                        @SuppressLint("BatteryLife")
                        val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))
                        batteryLauncher.launch(i)
                    }
                }
                else -> reply(id, JSONObject().put("error", "Неизвестная операция"))
            }
        }
    }

    companion object { @Volatile var instance: MainActivity? = null }
}
