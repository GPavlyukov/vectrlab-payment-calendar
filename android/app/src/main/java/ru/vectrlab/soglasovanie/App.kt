package ru.vectrlab.soglasovanie

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

class App : Application() {
    override fun onCreate() {
        super.onCreate()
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
