package ru.vectrlab.soglasovanie

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** После перезагрузки устройства — снова проверка реестров (если устройство подключено). */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            SyncService.start(context)   // проверка раз в минуту: VPN подключается только на время проверки
        }
    }
}
