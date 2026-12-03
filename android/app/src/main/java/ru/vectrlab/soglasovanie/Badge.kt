package ru.vectrlab.soglasovanie

import android.content.Context
import android.net.Uri
import android.os.Bundle

/**
 * Число на значке приложения. Большинство оболочек (Samsung, Xiaomi, стандартный Android) считают уведомления
 * о реестрах сами; Huawei и Honor число на значке ставят только через свой интерфейс — он здесь.
 */
object Badge {
    fun set(context: Context, count: Int) {
        for (uri in listOf("content://com.huawei.android.launcher.settings/badge/", "content://com.hihonor.android.launcher.settings/badge/")) {
            try {
                val b = Bundle()
                b.putString("package", context.packageName)
                b.putString("class", MainActivity::class.java.name)
                b.putInt("badgenumber", count)
                context.contentResolver.call(Uri.parse(uri), "change_badge", null, b)
            } catch (e: Exception) { /* не Huawei/Honor */ }
        }
    }
}
