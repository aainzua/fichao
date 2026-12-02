package app.fichao

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import org.json.JSONObject

object Updater {
    private val allowedHosts =
        setOf(
            "github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com",
        )

    private fun parseVersion(raw: String): List<Int> =
        raw.trim().removePrefix("v").removePrefix("V").substringBefore("-").split(".").map {
            it.toIntOrNull() ?: 0
        }

    fun isNewer(remote: String, current: String): Boolean {
        val a = parseVersion(remote)
        val b = parseVersion(current)
        val len = maxOf(a.size, b.size)
        for (i in 0 until len) {
            val av = a.getOrElse(i) { 0 }
            val bv = b.getOrElse(i) { 0 }
            if (av != bv) return av > bv
        }
        return false
    }

    private fun fetchText(url: String): Pair<Int, String> {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.instanceFollowRedirects = true
            conn.connectTimeout = 8000
            conn.readTimeout = 10000
            conn.setRequestProperty("Accept", "application/vnd.github+json")
            conn.setRequestProperty("User-Agent", "Fichao/${BuildConfig.VERSION_NAME}")
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            return code to body
        } finally {
            conn.disconnect()
        }
    }

    fun check(): JSONObject {
        val repo = BuildConfig.UPDATE_REPO
        val current = BuildConfig.VERSION_NAME
        val base =
            JSONObject()
                .put("current", current)
                .put("repo", repo)
                .put("available", false)

        if (repo.isBlank()) return base

        val (code, body) = fetchText("https://api.github.com/repos/$repo/releases/latest")
        if (code == 404) return base
        if (code !in 200..299) throw Problem("service")

        val release = JSONObject(body)
        val tag = release.optString("tag_name")
        val latest = tag.removePrefix("v").removePrefix("V")
        val assets = release.optJSONArray("assets")?.rows().orEmpty()
        val preferred = if (BuildConfig.DEMO) "Fichao-demo.apk" else "Fichao.apk"
        val apkAsset =
            assets.firstOrNull { it.optString("name").equals(preferred, ignoreCase = true) }
                ?: assets.firstOrNull {
                    val name = it.optString("name").lowercase()
                    name.endsWith(".apk") && (BuildConfig.DEMO == name.contains("demo"))
                }
                ?: assets.firstOrNull { it.optString("name").endsWith(".apk", ignoreCase = true) }

        val assetName = apkAsset?.optString("name").orEmpty()
        val assetUrl = apkAsset?.optString("browser_download_url").orEmpty()
        var sha256 = ""

        val sumsAsset =
            assets.firstOrNull {
                it.optString("name").equals("SHA256SUMS.txt", ignoreCase = true)
            }
        if (sumsAsset != null && assetName.isNotEmpty()) {
            val sumsUrl = sumsAsset.optString("browser_download_url")
            if (sumsUrl.startsWith("https://")) {
                runCatching {
                    val (sc, text) = fetchText(sumsUrl)
                    if (sc in 200..299) {
                        for (line in text.lineSequence()) {
                            val parts = line.trim().split(Regex("\\s+"))
                            if (parts.size >= 2 && parts.last().endsWith(assetName, true)) {
                                sha256 = parts.first().lowercase()
                                break
                            }
                        }
                    }
                }
            }
        }

        val available = tag.isNotEmpty() && assetUrl.isNotEmpty() && isNewer(latest, current)
        return base
            .put("latest", latest)
            .put("available", available)
            .put("notes", release.optString("body").trim())
            .put("url", release.optString("html_url"))
            .put("assetUrl", assetUrl)
            .put("sha256", sha256)
    }

    fun install(context: Context, assetUrl: String, expectedSha256: String): String {
        val parsed = URL(assetUrl)
        if (parsed.protocol != "https" || parsed.host.lowercase() !in allowedHosts) {
            throw Problem("invalid")
        }

        if (Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()) {
            context.startActivity(
                Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + context.packageName),
                    )
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
            return "permission"
        }

        val dir = File(context.cacheDir, "updates").apply { mkdirs() }
        val target = File(dir, "Fichao-update.apk")
        val digest = MessageDigest.getInstance("SHA-256")

        val conn = parsed.openConnection() as HttpURLConnection
        try {
            conn.instanceFollowRedirects = true
            conn.connectTimeout = 10000
            conn.readTimeout = 30000
            conn.setRequestProperty("User-Agent", "Fichao/${BuildConfig.VERSION_NAME}")
            if (conn.responseCode !in 200..299) throw Problem("service")
            conn.inputStream.use { input ->
                target.outputStream().use { output ->
                    val buffer = ByteArray(16384)
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        output.write(buffer, 0, read)
                        if (expectedSha256.isNotEmpty()) digest.update(buffer, 0, read)
                    }
                }
            }
        } catch (ex: Exception) {
            target.delete()
            throw ex
        } finally {
            conn.disconnect()
        }

        if (expectedSha256.isNotEmpty()) {
            val actual = digest.digest().joinToString("") { "%02x".format(it) }
            if (!actual.equals(expectedSha256, ignoreCase = true)) {
                target.delete()
                throw Problem("checksum")
            }
        }

        val uri = FileProvider.getUriForFile(context, "${context.packageName}.updater", target)
        val intent =
            Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        return "started"
    }
}
