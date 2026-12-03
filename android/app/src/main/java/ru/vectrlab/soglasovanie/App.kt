package ru.vectrlab.soglasovanie

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import de.blinkt.openvpn.core.ICSOpenVPNApplication
import de.blinkt.openvpn.core.VpnStatus

/** Наследует приложение OpenVPN: оно инициализирует службу VPN (процесс :openvpn) и передачу ее состояния. */
class App : ICSOpenVPNApplication() {
    override fun onCreate() {
        super.onCreate()
        VpnStatus.addStateListener(VpnState)
        if (Build.VERSION.SDK_INT >= 26) {
            val nm = getSystemService(NotificationManager::class.java)
            // Старые каналы давали «1» на значке (служебные уведомления): удаляем, служебные — без значка
            for (old in listOf("sync", "openvpn_bg", "openvpn_newstat", "openvpn_userreq")) nm.deleteNotificationChannel(old)
            val sync = NotificationChannel(CH_SYNC, getString(R.string.channel_sync), NotificationManager.IMPORTANCE_MIN)
            sync.setShowBadge(false)
            nm.createNotificationChannel(sync)
            // Реестры: баннер (высокая важность) и значок с числом реестров на согласовании
            val reg = NotificationChannel(CH_REGISTERS, getString(R.string.channel_registers), NotificationManager.IMPORTANCE_HIGH)
            reg.setShowBadge(true)
            nm.createNotificationChannel(reg)
        }
    }

    companion object {
        const val CH_SYNC = "vl_sync"
        const val CH_REGISTERS = "registers"
        @Volatile var inForeground = false
    }
}
