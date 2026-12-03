package ru.vectrlab.soglasovanie

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject
import java.text.NumberFormat
import java.util.Calendar
import java.util.Locale

/**
 * Проверка реестров на согласовании.
 *  - Приложение открыто: VPN подключен, опрос каждые 20 с.
 *  - Приложение закрыто: раз в минуту — подключить VPN, проверить, отключить VPN; ночью (21:00–07:00) пауза.
 *  - При закрытии приложения — последняя проверка и отключение VPN.
 * Каждый реестр на согласовании — уведомление (новый — с баннером); на значке приложения — их число.
 */
class SyncService : Service() {
    private lateinit var thread: HandlerThread
    private lateinit var handler: Handler
    private val tick = object : Runnable {
        override fun run() { cycle(); handler.postDelayed(this, intervalMs()) }
    }

    override fun onCreate() {
        super.onCreate()
        thread = HandlerThread("vl-sync").apply { start() }
        handler = Handler(thread.looper)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val n = NotificationCompat.Builder(this, App.CH_SYNC)
            .setSmallIcon(R.drawable.ic_notify).setContentTitle(getString(R.string.app_name))
            .setContentText("Проверка реестров раз в минуту").setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_MIN).setShowWhen(false)
            .setContentIntent(openApp(null)).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1, n)
        handler.removeCallbacks(tick)
        if (intent?.action == ACTION_LEAVE) {
            handler.post { leave() }
            handler.postDelayed(tick, intervalMs())
        } else {
            handler.post(tick)
        }
        return START_STICKY
    }

    override fun onDestroy() { handler.removeCallbacksAndMessages(null); thread.quitSafely(); super.onDestroy() }
    override fun onBind(intent: Intent?): IBinder? = null

    private fun prefs() = getSharedPreferences("vl_sync", Context.MODE_PRIVATE)

    private fun intervalMs(): Long {
        val p = prefs()
        val sec = if (App.inForeground) p.getInt("fg", 20) else p.getInt("bg", 60)
        return sec.coerceIn(15, 600) * 1000L
    }

    private fun isNight(): Boolean {
        val p = prefs()
        val c = Calendar.getInstance(); val now = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE)
        fun m(s: String) = s.split(':').let { it[0].toInt() * 60 + it[1].toInt() }
        val f = m(p.getString("nightFrom", "21:00")!!); val t = m(p.getString("nightTo", "07:00")!!)
        return if (f > t) now >= f || now < t else now in f until t
    }

    /** Один цикл проверки. */
    private fun cycle() {
        val api = ApiClient(this)
        if (!api.hasConnection()) { stopSelf(); return }
        val vpn = VpnController(this)
        if (App.inForeground) {            // приложение открыто — VPN держим подключенным
            vpn.connectIfReady()
            poll(api)
            return
        }
        if (isNight()) return
        if (vpn.hasProfile() && VpnState.state != "connected") {
            if (!vpn.hasConsent()) return
            try { vpn.connect() } catch (e: Exception) { return }
            if (!vpn.awaitConnected(45_000)) { if (!App.inForeground) vpn.disconnect(); return }
        }
        poll(api)
        if (vpn.hasProfile() && !App.inForeground) vpn.disconnect()
    }

    /** Приложение закрыто: последняя проверка и отключение VPN. */
    private fun leave() {
        val api = ApiClient(this)
        if (api.hasConnection() && VpnState.state == "connected") poll(api)
        if (!App.inForeground) VpnController(this).disconnect()
    }

    private fun poll(api: ApiClient) {
        try {
            val r = api.request("GET", "/v1/registers?state=pending", null, prefs().getString("etag", null))
            if (r.deviceRejected()) { api.forget(); clearNotifications(); stopSelf(); return }
            if (r.status != 200) return
            val items = JSONObject(r.body).getJSONArray("items")
            val known = prefs().getStringSet("known", null)          // null — первая проверка после подключения
            val shown = prefs().getStringSet("shown", emptySet()) ?: emptySet()
            val ids = LinkedHashSet<String>()
            for (i in 0 until items.length()) {
                val reg = items.getJSONObject(i)
                val id = reg.getString("id")
                ids.add(id)
                val isNew = known == null || id !in known
                if (isNew || id !in shown) notifyRegister(reg, isNew)
            }
            val nm = NotificationManagerCompat.from(this)
            for (id in shown) if (id !in ids) nm.cancel(id.hashCode())   // согласован — уведомление убираем
            prefs().edit().putString("etag", r.etag).putStringSet("known", HashSet(ids)).putStringSet("shown", HashSet(ids)).apply()
            Badge.set(this, ids.size)
            if (known != null && ids != known) MainActivity.instance?.sendEvent("registersChanged", "{}")
        } catch (e: Exception) {
            // нет связи — следующая проверка по расписанию
        }
    }

    private fun notifyRegister(reg: JSONObject, alert: Boolean) {
        val count = reg.getInt("count")
        val sum = NumberFormat.getInstance(Locale("ru")).format(reg.getDouble("amount"))
        val from = reg.optString("periodFrom", "").split("-").let { if (it.size == 3) " · оплата с ${it[2]}.${it[1]}" else "" }
        val text = "$count ${plural(count)} на сумму $sum ₽$from"
        val n: Notification = NotificationCompat.Builder(this, App.CH_REGISTERS)
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle("Реестр платежей № ${reg.getString("number")} на согласование")
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text + "\n" + reg.optString("author", "")))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setSilent(!alert)                       // баннер и звук — только для нового реестра
            .setAutoCancel(false)                    // уведомление снимается, когда реестр согласован
            .setNumber(1)
            .setContentIntent(openApp(reg.getString("id"))).build()
        try { NotificationManagerCompat.from(this).notify(reg.getString("id").hashCode(), n) } catch (e: SecurityException) { /* нет разрешения на уведомления */ }
    }

    private fun clearNotifications() {
        val nm = NotificationManagerCompat.from(this)
        for (id in prefs().getStringSet("shown", emptySet()) ?: emptySet()) nm.cancel(id.hashCode())
        prefs().edit().remove("known").remove("shown").remove("etag").apply()
        Badge.set(this, 0)
    }

    private fun plural(n: Int): String {
        val m10 = n % 10; val m100 = n % 100
        return if (m10 == 1 && m100 != 11) "заявка" else if (m10 in 2..4 && (m100 < 10 || m100 >= 20)) "заявки" else "заявок"
    }

    private fun openApp(registerId: String?): PendingIntent {
        val i = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
        if (registerId != null) i.putExtra("registerId", registerId)
        return PendingIntent.getActivity(this, registerId?.hashCode() ?: 0, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    companion object {
        const val ACTION_LEAVE = "ru.vectrlab.soglasovanie.LEAVE"

        fun start(context: Context, action: String? = null) {
            if (!ApiClient(context).hasConnection()) return
            val i = Intent(context, SyncService::class.java).setAction(action)
            try {
                if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(i) else context.startService(i)
            } catch (e: Exception) { /* запуск из фона запрещен системой — нужен режим «Не ограничивать в фоне» */ }
        }

        fun setPoll(context: Context, fg: Int, bg: Int, nightFrom: String, nightTo: String) {
            context.getSharedPreferences("vl_sync", Context.MODE_PRIVATE).edit()
                .putInt("fg", fg).putInt("bg", bg).putString("nightFrom", nightFrom).putString("nightTo", nightTo).apply()
        }

        /** Отключение устройства: убрать уведомления и число на значке. */
        fun reset(context: Context) {
            val p = context.getSharedPreferences("vl_sync", Context.MODE_PRIVATE)
            val nm = NotificationManagerCompat.from(context)
            for (id in p.getStringSet("shown", emptySet()) ?: emptySet()) nm.cancel(id.hashCode())
            p.edit().remove("known").remove("shown").remove("etag").apply()
            Badge.set(context, 0)
        }
    }
}
