package ru.vectrlab.soglasovanie

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.net.VpnService
import android.os.IBinder
import de.blinkt.openvpn.core.ConfigParser
import de.blinkt.openvpn.core.ConnectionStatus
import de.blinkt.openvpn.core.IOpenVPNServiceInternal
import de.blinkt.openvpn.core.OpenVPNService
import de.blinkt.openvpn.core.ProfileManager
import de.blinkt.openvpn.core.VPNLaunchHelper
import de.blinkt.openvpn.core.VpnStatus
import org.json.JSONObject
import java.io.StringReader
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Встроенный VPN-клиент: модуль main проекта ics-openvpn (OpenVPN 2, GPL v2).
 * Профиль .ovpn хранится зашифрованным; при подключении из него собирается профиль OpenVPN:
 * туннель только для этого приложения (mAllowedAppsVpn = наш пакет), маршруты — из профиля
 * (сети предприятия), остальной трафик устройства идет напрямую.
 */
class VpnController(private val context: Context) {
    private val store = SecureStore(context)

    fun hasProfile() = store.get(K_PROFILE) != null

    fun saveProfile(name: String, text: String): OvpnProfile {
        val info = OvpnProfile.parse(name, text)
        store.put(K_PROFILE, text); store.put(K_NAME, name)
        return info
    }

    fun profileInfo(): OvpnProfile? {
        val text = store.get(K_PROFILE) ?: return null
        return try { OvpnProfile.parse(store.get(K_NAME) ?: "профиль.ovpn", text) } catch (e: Exception) { null }
    }

    fun saveSecrets(keyPassword: String?, login: String?, password: String?) {
        if (!keyPassword.isNullOrEmpty()) store.put(K_KEYPASS, keyPassword)
        if (!login.isNullOrEmpty()) store.put(K_LOGIN, login)
        if (!password.isNullOrEmpty()) store.put(K_PASSWORD, password)
    }

    /** Intent разрешения VPN (однократно) или null, если разрешение уже дано. */
    fun consentIntent(activity: Activity): Intent? = VpnService.prepare(activity)

    fun hasConsent() = VpnService.prepare(context) == null

    fun state(): String = if (!hasProfile()) "noprofile" else VpnState.state

    /** Запуск туннеля. Ошибка разбора профиля — исключение с текстом для пользователя. */
    fun connect(): String {
        val text = store.get(K_PROFILE) ?: return "noprofile"
        val cp = ConfigParser()
        try {
            cp.parseConfig(StringReader(text))
        } catch (e: ConfigParser.ConfigParseError) {
            throw IllegalArgumentException("Профиль .ovpn не разобран: " + (e.message ?: ""))
        }
        val profile = cp.convertProfile()
        profile.mName = "VectrLab"
        profile.mAllowedAppsVpnAreDisallowed = false
        profile.mAllowedAppsVpn = hashSetOf(context.packageName)   // только трафик этого приложения
        store.get(K_KEYPASS)?.let { profile.mKeyPassword = it }
        store.get(K_LOGIN)?.let { profile.mUsername = it }
        store.get(K_PASSWORD)?.let { profile.mPassword = it }
        ProfileManager.setTemporaryProfile(context, profile)
        VPNLaunchHelper.startOpenVpn(profile, context, "VectrLab", true)
        return "connecting"
    }

    /** Ждать подключения туннеля (вызывать не на главном потоке). */
    fun awaitConnected(timeoutMs: Long): Boolean {
        val until = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < until) {
            when (VpnState.state) {
                "connected" -> return true
                "error" -> return false
            }
            Thread.sleep(500)
        }
        return VpnState.state == "connected"
    }

    /** Отключить туннель (вызывать не на главном потоке). */
    fun disconnect() {
        if (VpnState.state == "disconnected") return
        try { ProfileManager.setConnectedVpnProfileDisconnected(context) } catch (e: Exception) { }
        val latch = CountDownLatch(1)
        val conn = object : ServiceConnection {
            override fun onServiceConnected(name: ComponentName?, service: IBinder?) {
                try { IOpenVPNServiceInternal.Stub.asInterface(service).stopVPN(false) } catch (e: Exception) { }
                latch.countDown()
            }
            override fun onServiceDisconnected(name: ComponentName?) {}
        }
        val i = Intent(context, OpenVPNService::class.java).setAction(OpenVPNService.START_SERVICE)
        if (context.bindService(i, conn, Context.BIND_AUTO_CREATE)) {
            latch.await(5, TimeUnit.SECONDS)
            try { context.unbindService(conn) } catch (e: Exception) { }
        }
    }

    /** Подключить, если профиль есть, разрешение дано и туннель не поднят (открытие приложения). */
    fun connectIfReady() {
        if (hasProfile() && hasConsent() && VpnState.state != "connected" && VpnState.state != "connecting") {
            try { connect() } catch (e: Exception) { /* ошибка видна на экране подключения */ }
        }
    }

    companion object {
        private const val K_PROFILE = "ovpn"
        private const val K_NAME = "ovpn_name"
        private const val K_KEYPASS = "ovpn_keypass"
        private const val K_LOGIN = "ovpn_login"
        private const val K_PASSWORD = "ovpn_password"
    }
}

/** Состояние туннеля из OpenVPN → интерфейс (событие vpn). */
object VpnState : VpnStatus.StateListener {
    @Volatile var state = "disconnected"
    @Volatile var message = ""

    override fun updateState(st: String?, logmessage: String?, localizedResId: Int, level: ConnectionStatus?, intent: Intent?) {
        state = when (level) {
            ConnectionStatus.LEVEL_CONNECTED -> "connected"
            ConnectionStatus.LEVEL_START, ConnectionStatus.LEVEL_CONNECTING_SERVER_REPLIED,
            ConnectionStatus.LEVEL_CONNECTING_NO_SERVER_REPLY_YET, ConnectionStatus.LEVEL_WAITING_FOR_USER_INPUT -> "connecting"
            ConnectionStatus.LEVEL_AUTH_FAILED -> "error"
            else -> "disconnected"
        }
        message = if (level == ConnectionStatus.LEVEL_AUTH_FAILED) "Сервер VPN отклонил сертификат или пароль" else (logmessage ?: "")
        MainActivity.instance?.sendEvent("vpn", JSONObject().put("state", state).put("message", message).toString())
    }

    override fun setConnectedVPN(uuid: String?) {}
}
