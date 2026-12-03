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
 * Опрос реестров на согласовании: 20 с при открытом приложении, 60 с в фоне, ночная пауза.
 * Запрос с ETag — без изменений сервис отвечает 304 без тела. Новый реестр — уведомление.
 * Прототип: отдельная служба; на этапе 6 опрос переносится в службу VPN (одно уведомление в шторке, п. 6.5 ТЗ).
 */
class SyncService : Service() {
    private lateinit var thread: HandlerThread
    private lateinit var handler: Handler
    private val tick = object : Runnable {
        override fun run() { poll(); handler.postDelayed(this, intervalMs()) }
    }

    override fun onCreate() {
        super.onCreate()
        thread = HandlerThread("vl-sync").apply { start() }
        handler = Handler(thread.looper)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val n = NotificationCompat.Builder(this, App.CH_SYNC)
            .setSmallIcon(R.drawable.ic_app).setContentTitle("VectrLab Согласование")
            .setContentText("Проверка реестров на согласование").setOngoing(true)
            .setContentIntent(openApp(null)).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1, n)
        handler.removeCallbacks(tick); handler.post(tick)
        return START_STICKY
    }

    override fun onDestroy() { handler.removeCallbacksAndMessages(null); thread.quitSafely(); super.onDestroy() }
    override fun onBind(intent: Intent?): IBinder? = null

    private fun prefs() = getSharedPreferences("vl_sync", Context.MODE_PRIVATE)

    private fun intervalMs(): Long {
        val p = prefs()
        if (!App.inForeground && isNight(p.getString("nightFrom", "21:00")!!, p.getString("nightTo", "07:00")!!)) return 10 * 60_000L
        val sec = if (App.inForeground) p.getInt("fg", 20) else p.getInt("bg", 60)
        return sec.coerceIn(15, 180) * 1000L
    }

    private fun isNight(from: String, to: String): Boolean {
        val c = Calendar.getInstance(); val now = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE)
        fun m(s: String) = s.split(':').let { it[0].toInt() * 60 + it[1].toInt() }
        val f = m(from); val t = m(to)
        return if (f > t) now >= f || now < t else now in f until t
    }

    private fun poll() {
        val api = ApiClient(this)
        if (!api.hasConnection()) { stopSelf(); return }
        if (!App.inForeground && isNight(prefs().getString("nightFrom", "21:00")!!, prefs().getString("nightTo", "07:00")!!)) return
        VpnController(this).connectIfReady()   // туннель упал и не поднялся сам — поднимаем
        try {
            val r = api.request("GET", "/v1/registers?state=pending", null, prefs().getString("etag", null))
            if (r.status == 401) { api.forget(); stopSelf(); return }
            if (r.status != 200) return
            prefs().edit().putString("etag", r.etag).apply()
            val items = JSONObject(r.body).getJSONArray("items")
            val known = prefs().getStringSet("known", null)
            val ids = HashSet<String>()
            for (i in 0 until items.length()) {
                val reg = items.getJSONObject(i)
                ids.add(reg.getString("id"))
                if (known != null && reg.getString("id") !in known) notifyRegister(reg)
            }
            prefs().edit().putStringSet("known", ids).apply()
            if (known != null && ids != known) MainActivity.instance?.sendEvent("registersChanged", "{}")
        } catch (e: Exception) {
            // нет VPN или ERP недоступна — следующий опрос по расписанию
        }
    }

    private fun notifyRegister(reg: JSONObject) {
        val count = reg.getInt("count")
        val sum = NumberFormat.getInstance(Locale("ru")).format(reg.getDouble("amount"))
        val text = "${count} ${plural(count)} на сумму $sum ₽"
        val n: Notification = NotificationCompat.Builder(this, App.CH_REGISTERS)
            .setSmallIcon(R.drawable.ic_app)
            .setContentTitle("Реестр платежей № ${reg.getString("number")} на согласование")
            .setContentText(text).setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(openApp(reg.getString("id"))).build()
        try { NotificationManagerCompat.from(this).notify(reg.getString("id").hashCode(), n) } catch (e: SecurityException) { /* нет разрешения на уведомления */ }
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
        fun start(context: Context) {
            if (!ApiClient(context).hasConnection()) return
            val i = Intent(context, SyncService::class.java)
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(i) else context.startService(i)
        }
        fun setPoll(context: Context, fg: Int, bg: Int, nightFrom: String, nightTo: String) {
            context.getSharedPreferences("vl_sync", Context.MODE_PRIVATE).edit()
                .putInt("fg", fg).putInt("bg", bg).putString("nightFrom", nightFrom).putString("nightTo", nightTo).apply()
        }
    }
}
