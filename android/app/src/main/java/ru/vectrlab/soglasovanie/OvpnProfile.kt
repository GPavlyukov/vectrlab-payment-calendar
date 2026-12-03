package ru.vectrlab.soglasovanie

import java.io.ByteArrayInputStream
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.text.SimpleDateFormat
import java.util.Locale

/** Сведения из профиля .ovpn для экрана подключения (сам разбор для VPN делает ics-openvpn). */
data class OvpnProfile(
    val name: String,
    val server: String,
    val routes: List<String>,
    val certUntil: String?,
    val needsKeyPassword: Boolean,
    val needsLogin: Boolean,
    val hasChallenge: Boolean,
) {
    companion object {
        fun parse(name: String, text: String): OvpnProfile {
            require(text.contains("client") && (text.contains("remote ") || text.contains("<connection>"))) {
                "Файл не похож на профиль OpenVPN (.ovpn)"
            }
            val lines = text.lines().map { it.trim() }
            val remote = lines.firstOrNull { it.startsWith("remote ") }?.split(Regex("\\s+"))
            val server = if (remote != null && remote.size >= 2) remote[1] + (if (remote.size >= 3) ":" + remote[2] else "") else "—"
            val routes = lines.filter { it.startsWith("route ") }.mapNotNull {
                val p = it.split(Regex("\\s+"))
                if (p.size >= 3) p[1] + "/" + maskBits(p[2]) else null
            }
            val certUntil = block(text, "cert")?.let { pem ->
                try {
                    val cf = CertificateFactory.getInstance("X.509")
                    val c = cf.generateCertificate(ByteArrayInputStream(pem.toByteArray())) as X509Certificate
                    SimpleDateFormat("dd.MM.yyyy", Locale("ru")).format(c.notAfter)
                } catch (e: Exception) { null }
            }
            val key = block(text, "key") ?: ""
            return OvpnProfile(
                name = name,
                server = server,
                routes = routes,
                certUntil = certUntil,
                needsKeyPassword = key.contains("ENCRYPTED"),
                needsLogin = lines.any { it == "auth-user-pass" || it.startsWith("auth-user-pass ") },
                hasChallenge = lines.any { it.startsWith("static-challenge") },
            )
        }

        private fun block(text: String, tag: String): String? {
            val a = text.indexOf("<$tag>"); val b = text.indexOf("</$tag>")
            return if (a >= 0 && b > a) text.substring(a + tag.length + 2, b).trim() else null
        }

        private fun maskBits(mask: String): Int =
            mask.split('.').mapNotNull { it.toIntOrNull() }.sumOf { Integer.bitCount(it) }
    }
}
