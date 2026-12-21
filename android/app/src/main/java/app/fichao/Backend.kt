package app.fichao

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.json.JSONException
import org.json.JSONObject

data class Account(val nif: String, val pin: String)

data class Employer(val id: String, val name: String)

data class Punch(val time: String, val action: String) {
    fun json() = JSONObject().put("time", time).put("action", action)
}

interface Backend {
    fun employers(account: Account): List<Employer>

    fun history(account: Account, company: String): List<Punch>

    fun punch(account: Account, company: String, punch: Punch)

    fun correct(account: Account, company: String, original: Punch, proposed: String)

    /** Drops anything kept in memory about the account. */
    fun forget() {}
}

class Problem(val code: String) : Exception(code)

object TiqApp : Backend {
    private const val endpoint = "https://www.tiqapp.es/app/tiqapp.aspx"

    private fun encode(value: String) = URLEncoder.encode(value, "UTF-8")

    // The token lasts five minutes, so it stays in memory and is never stored.
    private var token: Pair<Account, String>? = null

    override fun forget() {
        token = null
    }

    private class Reply(val status: Int, val body: String, val token: String?, val mustChangePin: Boolean)

    private fun post(fields: Map<String, String>, header: Pair<String, String>): Reply {
        val form = fields.entries.joinToString("&") { encode(it.key) + "=" + encode(it.value) }
        val conn = URL(endpoint).openConnection() as HttpURLConnection
        try {
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 8000
            conn.readTimeout = 10000
            conn.requestMethod = "POST"
            conn.doOutput = true
            conn.setRequestProperty(
                "Content-Type",
                "application/x-www-form-urlencoded; charset=UTF-8",
            )
            conn.setRequestProperty(header.first, header.second)
            conn.outputStream.use { it.write(form.toByteArray()) }
            val status = conn.responseCode
            val body =
                if (status in 200..299)
                    conn.inputStream.bufferedReader().use { it.readText() }.trim().removePrefix("\uFEFF")
                else ""
            return Reply(
                status,
                body,
                conn.getHeaderField("X-Tiq-Token")?.takeIf(String::isNotBlank),
                conn.getHeaderField("X-Tiq-Debe-Cambiar").equals("true", ignoreCase = true),
            )
        } finally {
            conn.disconnect()
        }
    }

    // Only rejected credentials may report "auth": it ends the session and cancels the alarms.
    private fun checked(reply: Reply): Reply {
        if (reply.status == 403) throw Problem("rejected")
        if (reply.status !in 200..299) throw Problem("service")
        return reply
    }

    private fun login(a: Account): Reply {
        token = null
        val reply =
            post(
                mapOf("op" to "VALIDARNIF", "nif" to a.nif.uppercase(Locale.ROOT), "pin" to a.pin),
                "X-Tiq-Device" to "1",
            )
        if (reply.status == 401) throw Problem("auth")
        checked(reply)
        if (reply.mustChangePin) throw Problem("pinChange")
        token = a to (reply.token ?: throw Problem("service"))
        return reply
    }

    private fun request(a: Account, op: String, fields: Map<String, String>): String {
        fun send(): Reply {
            val current = token?.takeIf { it.first == a } ?: run { login(a); token!! }
            return post(
                mapOf("op" to op, "nif" to a.nif.uppercase(Locale.ROOT)) + fields,
                "Authorization" to "Bearer " + current.second,
            )
        }
        var reply = send()
        if (reply.status == 401) {
            // An expired token is refused before the operation runs, so repeating it is safe.
            token = null
            reply = send()
            if (reply.status == 401) token = null
        }
        return checked(reply).body
    }

    private fun json(body: String) =
        try {
            JSONObject(body)
        } catch (ex: JSONException) {
            throw Problem("service")
        }

    override fun employers(account: Account): List<Employer> {
        val list = json(login(account).body).optJSONArray("Empresas") ?: throw Problem("service")
        return (0 until list.length())
            .map {
                val row = list.getJSONObject(it)
                Employer(
                    row.getString("CIF"),
                    row.optString("RAZON").ifBlank { row.getString("CIF") },
                )
            }
            .ifEmpty { throw Problem("service") }
    }

    private val formats =
        listOf(
                "yyyy-MM-dd HH:mm:ss",
                "yyyy-MM-dd'T'HH:mm:ss",
                "dd/MM/yyyy HH:mm:ss",
                "dd/MM/yyyy H:mm",
                "yyyy-MM-dd HH:mm",
            )
            .map(DateTimeFormatter::ofPattern)

    override fun history(account: Account, company: String): List<Punch> {
        val list =
            JSONObject(request(account, "REGISTRO", mapOf("cif" to company, "tipo" to "ANO")))
                .getJSONArray("Registro")
        return (0 until list.length())
            .map {
                val row = list.getJSONObject(it)
                val action =
                    when (row.getString("accion").trim().lowercase()) {
                        "entrada" -> "in"
                        "salida" -> "out"
                        else -> throw Problem("format")
                    }
                val raw = row.getString("marcatiempo").trim()
                val date =
                    formats.firstNotNullOfOrNull { fmt ->
                        runCatching { LocalDateTime.parse(raw, fmt) }.getOrNull()
                    } ?: throw Problem("format")
                Punch(date.format(formats.first()), action)
            }
            .sortedBy { it.time }
    }

    private fun fields(company: String, p: Punch) =
        mapOf(
            "cif" to company,
            "Accion" to if (p.action == "in") "Entrada" else "Salida",
            "MarcaTiempo" to p.time,
        )

    private fun ok(result: String, vararg accepted: String = arrayOf("OK")) {
        if (result.trim('"') !in accepted) throw Problem("rejected")
    }

    override fun punch(account: Account, company: String, punch: Punch) {
        ok(
            request(
                account,
                "FICHAR",
                fields(company, punch) +
                    mapOf(
                        "Equipo" to "Android",
                        "Usuario" to account.nif,
                        "GeoLocation" to "",
                        "FingerPrint" to "",
                        "Motivo" to "",
                        "PictureJPG_Base64" to "",
                    ),
            ),
            "OK",
            "OK_CLOSE", // Also recorded; it asks a shared terminal to end the session.
        )
    }

    override fun correct(account: Account, company: String, original: Punch, proposed: String) {
        ok(
            request(
                account,
                "INCIDENCIA",
                fields(company, original) +
                    mapOf(
                        "fecha_propuesta" to proposed.take(10),
                        "hora_propuesta" to proposed.substring(11, 16),
                    ),
            )
        )
    }
}

// Replace this binding to supply another attendance service.
fun backendFor(context: android.content.Context): Backend =
    if (BuildConfig.DEMO) DemoBackend(context) else TiqApp
