package ru.vectrlab.soglasovanie

import android.content.Context
import android.net.TrafficStats
import okhttp3.Credentials
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URI
import java.util.concurrent.TimeUnit

/** Запросы к HTTP-сервису 1С: адрес и ключ устройства берутся из защищенного хранилища, в интерфейс не попадают. */
class ApiClient(context: Context) {
    private val store = SecureStore(context)

    data class Result(val status: Int, val body: String, val etag: String) {
        /** 401 от нашего сервиса (ключ неверен, устройство отключено) — в отличие от 401 веб-сервера/платформы 1С при входе. */
        fun deviceRejected() = status == 401 && try {
            org.json.JSONObject(body).optString("error") in setOf("unauthorized", "revoked", "not_activated", "expired")
        } catch (e: Exception) { false }
    }

    fun hasConnection() = store.get(K_URL) != null && store.get(K_KEY) != null
    fun url() = store.get(K_URL)
    fun device() = store.get(K_DEVICE)

    fun save(url: String, device: String, key: String) {
        checkAddress(url)
        store.put(K_URL, url.trimEnd('/')); store.put(K_DEVICE, device); store.put(K_KEY, key)
    }

    fun forget() { store.put(K_URL, null); store.put(K_DEVICE, null); store.put(K_KEY, null) }

    /** ВРЕМЕННО, для теста: вход в публикацию 1С, которая требует аутентификацию 1С.
     *  Хранится отдельно от ключа устройства и не удаляется при отключении устройства.
     *  В продуктиве не нужен: отдельная публикация входит в 1С сама (Usr/Pwd в default.vrd). */
    fun setLogin(login: String?, password: String?) {
        val l = login?.trim().orEmpty()
        store.put(K_LOGIN, l.ifEmpty { null }); store.put(K_PASS, if (l.isEmpty()) null else password.orEmpty())
    }
    fun login() = store.get(K_LOGIN)

    fun request(method: String, path: String, body: String?, etag: String?): Result {
        TrafficStats.setThreadStatsTag(TRAFFIC_TAG)          // учет трафика приложения (без предупреждений StrictMode)
        val url = store.get(K_URL) ?: throw IllegalStateException("Устройство не подключено")
        val b = Request.Builder().url(url + path)
            .header("X-VL-Device", store.get(K_DEVICE) ?: "")
            .header("X-VL-Key", store.get(K_KEY) ?: "")   // не Authorization: его обрабатывают веб-сервер и платформа 1С
            .header("Accept", "application/json")
        store.get(K_LOGIN)?.let { b.header("Authorization", Credentials.basic(it, store.get(K_PASS) ?: "", Charsets.UTF_8)) }
        if (!etag.isNullOrEmpty()) b.header("If-None-Match", etag)
        if (method == "POST") b.post((body ?: "{}").toRequestBody(JSON)) else b.get()
        client.newCall(b.build()).execute().use { r ->
            return Result(r.code, if (r.code == 304) "" else r.body?.string() ?: "", r.header("ETag") ?: "")
        }
    }

    companion object {
        private const val K_URL = "url"
        private const val K_DEVICE = "device"
        private const val K_KEY = "key"
        private const val K_LOGIN = "login1c"
        private const val K_PASS = "pass1c"
        const val TRAFFIC_TAG = 0x564C
        private val JSON = "application/json; charset=utf-8".toMediaType()
        private val client = OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true).build()

        /** HTTP без TLS — только к адресам сети предприятия (внутри VPN). */
        fun checkAddress(url: String) {
            val u = URI(url)
            if (u.scheme == "https") return
            require(u.scheme == "http") { "Адрес сервиса должен начинаться с http:// или https://" }
            val h = u.host ?: ""
            val p = h.split('.').mapNotNull { it.toIntOrNull() }
            val private = p.size == 4 && (p[0] == 10 || (p[0] == 172 && p[1] in 16..31) || (p[0] == 192 && p[1] == 168))
            val local = h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".corp") || !h.contains('.')
            require(private || local) { "HTTP без шифрования разрешен только для адресов сети предприятия (через VPN): $h" }
        }
    }
}
