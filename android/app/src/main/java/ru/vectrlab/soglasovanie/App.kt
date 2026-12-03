package ru.vectrlab.soglasovanie

import de.blinkt.openvpn.core.ICSOpenVPNApplication
import de.blinkt.openvpn.core.VpnStatus
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

/** Наследует приложение OpenVPN: оно инициализирует службу VPN (процесс :openvpn) и передачу ее состояния. */
class App : ICSOpenVPNApplication() {
    override fun onCreate() {
        super.onCreate()
        VpnStatus.addStateListener(VpnState)
        if (Build.VERSION.SDK_INT >= 26) {
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(CH_SYNC, getString(R.string.channel_sync), NotificationManager.IMPORTANCE_MIN))
            nm.createNotificationChannel(NotificationChannel(CH_REGISTERS, getString(R.string.channel_registers), NotificationManager.IMPORTANCE_HIGH))
        }
    }

    companion object {
        const val CH_SYNC = "sync"
        const val CH_REGISTERS = "registers"
        @Volatile var inForeground = false
    }
}
