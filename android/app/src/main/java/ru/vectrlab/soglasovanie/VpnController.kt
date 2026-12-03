package ru.vectrlab.soglasovanie

import android.app.Activity
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.VpnService

/**
 * Встроенный VPN-клиент: модуль main проекта ics-openvpn (OpenVPN 2, GPL v2), подключенный как модуль Gradle.
 * Профиль .ovpn хранится зашифрованным; при подключении:
 *   ConfigParser → VpnProfile; туннель только для этого приложения (mAllowedAppsVpn = наш пакет);
 *   маршруты — из профиля (сети предприятия), остальной трафик устройства идет напрямую.
 *
 * Прототип: вызовы ics-openvpn собраны в connectEmbedded() и закомментированы до подключения модуля
 * (имена классов и сигнатуры сверяются с выбранной версией ics-openvpn при сборке, этап 6).
 * Состояние туннеля до этого определяется по системе: есть ли активная VPN-сеть.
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
    fun consentIntent(activity: Activity) = VpnService.prepare(activity)

    fun state(): String {
        if (!hasProfile()) return "noprofile"
        val cm = context.getSystemService(ConnectivityManager::class.java)
        val vpnUp = cm.allNetworks.any { n -> cm.getNetworkCapabilities(n)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true }
        return if (vpnUp) "connected" else "disconnected"
    }

    fun connect(): String {
        val text = store.get(K_PROFILE) ?: return "noprofile"
        connectEmbedded(text)
        return "connecting"
    }

    @Suppress("UNUSED_PARAMETER")
    private fun connectEmbedded(ovpn: String) {
        /* После подключения модуля :openvpn (settings.gradle.kts, app/build.gradle.kts):
        val cp = de.blinkt.openvpn.core.ConfigParser()
        cp.parseConfig(java.io.StringReader(ovpn))
        val profile = cp.convertProfile()
        profile.mName = "VectrLab"
        profile.mAllowedAppsVpnAreDisallowed = false
        profile.mAllowedAppsVpn = hashSetOf(context.packageName)   // только трафик этого приложения
        store.get(K_KEYPASS)?.let { profile.mKeyPassword = it }
        store.get(K_LOGIN)?.let { profile.mUsername = it }
        store.get(K_PASSWORD)?.let { profile.mPassword = it }
        de.blinkt.openvpn.core.ProfileManager.setTemporaryProfile(context, profile)
        de.blinkt.openvpn.core.VPNLaunchHelper.startOpenVpn(profile, context, "VectrLab", true)
        */
    }

    companion object {
        private const val K_PROFILE = "ovpn"
        private const val K_NAME = "ovpn_name"
        private const val K_KEYPASS = "ovpn_keypass"
        private const val K_LOGIN = "ovpn_login"
        private const val K_PASSWORD = "ovpn_password"
    }
}
