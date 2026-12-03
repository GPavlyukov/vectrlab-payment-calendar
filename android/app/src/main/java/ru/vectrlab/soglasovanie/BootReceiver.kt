package ru.vectrlab.soglasovanie

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** После перезагрузки устройства — VPN и опрос реестров (если устройство подключено). */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            VpnController(context).connectIfReady()
            SyncService.start(context)
        }
    }
}
