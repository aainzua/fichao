package app.fichao

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import org.json.JSONObject

data class Account(val nif: String, val pin: String, val key: String)

data class Employer(val id: String, val name: String)

data class Punch(val time: String, val action: String) {
    fun json() = JSONObject().put("time", time).put("action", action)
}

interface Backend {
    fun employers(account: Account): List<Employer>

    fun history(account: Account, company: String): List<Punch>

    fun punch(account: Account, company: String, punch: Punch)

    fun correct(account: Account, company: String, original: Punch, proposed: String)
}

class Problem(val code: String) : Exception(code)

object TiqApp : Backend {
    private const val endpoint = "https://www.tiqapp.es/app/tiqapp.aspx"

    private fun encode(value: String) = URLEncoder.encode(value, "UTF-8")

    private fun request(a: Account, op: String, fields: Map<String, String> = emptyMap()): String {
        val form =
            (mapOf("op" to op, "apikey" to a.key, "nif" to a.nif, "pin" to a.pin) + fields)
                .entries
                .joinToString("&") { encode(it.key) + "=" + encode(it.value) }
        val login = op == "VALIDARNIF"
        val conn =
            URL(if (login) "$endpoint?$form" else endpoint).openConnection() as HttpURLConnection
        try {
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 8000
            conn.readTimeout = 10000
            if (!login) {
                conn.requestMethod = "POST"
                conn.doOutput = true
                conn.setRequestProperty(
                    "Content-Type",
                    "application/x-www-form-urlencoded; charset=UTF-8",
                )
                conn.outputStream.use { it.write(form.toByteArray()) }
            }
            if (conn.responseCode in listOf(401, 403)) throw Problem("auth")
            if (conn.responseCode !in 200..299) throw Problem("service")
            return conn.inputStream.bufferedReader().use {
                it.readText().trim().removePrefix("\uFEFF")
            }
        } finally {
            conn.disconnect()
        }
    }

    override fun employers(account: Account): List<Employer> {
        val list =
            JSONObject(request(account, "VALIDARNIF")).optJSONArray("Empresas")
                ?: throw Problem("auth")
        return (0 until list.length())
            .map {
                val row = list.getJSONObject(it)
                Employer(
                    row.getString("CIF"),
                    row.optString("RAZON").ifBlank { row.getString("CIF") },
                )
            }
            .ifEmpty { throw Problem("auth") }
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

    private fun ok(result: String) {
        if (result.trim('"') != "OK") throw Problem("rejected")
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
            )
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
