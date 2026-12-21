package app.fichao

import android.app.NotificationManager
import android.content.Context
import android.os.PowerManager
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject

val worker = Executors.newSingleThreadExecutor()
val stamp: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")

fun JSONArray.rows() = (0 until length()).map { getJSONObject(it) }

fun JSONObject.rows(key: String) = optJSONArray(key)?.rows().orEmpty()

fun JSONObject.punch() = Punch(getString("time"), getString("action"))

class Attendance(val context: Context) {
    val backend = backendFor(context)
    private val vault = Vault(context)
    val session = vault.read("session")
    val company
        get() = session.optString("company")

    private val scope
        get() = "data:" + JSONArray(listOf(session.optString("nif"), company))

    val data = if (company.isEmpty()) JSONObject() else vault.read(scope)
    val zone: ZoneId
        get() = ZoneId.of(data.optString("zone", ZoneId.systemDefault().id))

    val now
        get() = ZonedDateTime.now(zone)

    val account
        get() = Account(session.getString("nif"), session.getString("pin"))

    fun save() {
        if (company.isNotEmpty()) vault.write(scope, data)
    }

    fun saveSession() = vault.write("session", session)

    // Both need the login screen again; the schedule is kept and resumes after signing in.
    fun endsSession(code: String) = code == "auth" || code == "pinChange"

    fun authFailed(code: String) {
        backend.forget()
        session.put("expired", true).put("pinChange", code == "pinChange")
        saveSession()
        Alarms.cancel(context)
    }

    fun state() =
        JSONObject()
            .put("companies", session.optJSONArray("companies") ?: JSONArray())
            .put("company", company)
            .put("expired", session.optBoolean("expired"))
            .put("pinChange", session.optBoolean("pinChange"))
            .put("data", data)
            .put("zone", zone.id)
            .put("permissions", permissions())
            .put("permitted", permitted())
            .put("exact", Alarms.exact(context))
            .put("today", now.toLocalDate().toString())
            .put("version", BuildConfig.VERSION_NAME)
            .put(
                "theme",
                context
                    .getSharedPreferences("fichao_ui", Context.MODE_PRIVATE)
                    .getString("theme", "system"),
            )

    fun login(input: JSONObject) {
        // The local data is stored under the NIF as it was first typed.
        val typed = input.getString("nif").trim()
        val nif = session.optString("nif").takeIf { it.equals(typed, ignoreCase = true) } ?: typed
        val a = Account(nif, input.getString("pin"))
        val companies = backend.employers(a)
        val current = if (session.optString("nif") == a.nif) company else ""
        val chosen = companies.firstOrNull { it.id == current } ?: companies.singleOrNull()
        Alarms.cancel(context)
        session.remove("key") // Stored by versions that used an integration key.
        session
            .put("nif", a.nif)
            .put("pin", a.pin)
            .put("expired", false)
            .put("pinChange", false)
            .put(
                "companies",
                JSONArray(companies.map { JSONObject().put("id", it.id).put("name", it.name) }),
            )
            .put("company", chosen?.id ?: "")
        saveSession()
    }

    fun select(id: String) {
        require(session.rows("companies").any { it.getString("id") == id })
        Alarms.cancel(context)
        data.remove("tap")
        data.remove("next")
        data.remove("retry")
        data.put("enabled", false)
        save()
        session.put("company", id)
        saveSession()
        Attendance(context).apply {
            data.put("enabled", false)
            data.remove("next")
            data.remove("retry")
            save()
        }
    }

    fun logout() {
        data.put("enabled", false)
        data.remove("next")
        data.remove("retry")
        data.remove("tap")
        save()
        Alarms.cancel(context)
        backend.forget()
        vault.write("session", JSONObject())
    }

    fun refresh() {
        val remote = backend.history(account, company)
        val year = now.year.toString()
        val previous = data.rows("history").map { it.punch() }.filter { it.time.take(4) != year }
        val returnedYears = remote.map { it.time.take(4) }.toSet()
        val all =
            (previous.filter { it.time.take(4) !in returnedYears } + remote).sortedBy { it.time }
        data
            .put("history", JSONArray(all.map { it.json() }))
            .put("updated", System.currentTimeMillis())
        val years = (data.optJSONArray("years") ?: JSONArray())
        if ((0 until years.length()).none { years.getString(it) == year }) years.put(year)
        data.put("years", years)
        val confirmed = remote.toSet()
        data.put("queue", JSONArray(data.rows("queue").filter { it.punch() !in confirmed }))
        data.put(
            "corrections",
            JSONArray(
                data.rows("corrections").filter { c ->
                    remote.none {
                        it.action == c.getString("action") &&
                            it.time.take(16) == c.getString("proposed").take(16)
                    } || c.punch() in confirmed
                }
            ),
        )
        save()
    }

    private fun latestPunch() =
        (data.rows("history") + data.rows("queue")).maxByOrNull { it.getString("time") }?.punch()

    fun expected(): String = if (latestPunch()?.action == "in") "out" else "in"

    fun manual(action: String, requestedAt: Instant) {
        queuePunch(Punch(requestedAt.atZone(zone).format(stamp), action))
    }

    fun scheduledPunch(action: String, scheduledAt: LocalDateTime) {
        val p = Punch(scheduledAt.format(stamp), action)
        val latest = latestPunch()
        if (latest != null && latest.time >= p.time) throw Problem("conflict")
        queuePunch(p)
    }

    private fun queuePunch(p: Punch) {
        require(p.action == expected())
        val queued = data.rows("queue")
        data.put("queue", JSONArray(queued + p.json()))
        save()
        fun covers(event: JSONObject?) =
            event?.optString("action") == p.action && event.optString("date") == p.time.take(10)
        if (covers(data.optJSONObject("retry"))) {
            data.remove("retry")
            save()
            Alarms.plan(this)
        } else if (covers(data.optJSONObject("next"))) Alarms.skip(this)
        if (queued.isEmpty()) sendFirst()
    }

    fun sendFirst() {
        val target = data.rows("queue").firstOrNull()?.punch() ?: return
        refresh()
        if (data.rows("queue").none { it.punch() == target }) return
        val latest = data.rows("history").lastOrNull()?.punch()
        if (latest != null && (latest.time >= target.time || latest.action == target.action))
            throw Problem("conflict")
        backend.punch(account, company, target)
        data.put("history", JSONArray(data.rows("history") + target.json()))
        data.put("queue", JSONArray(data.rows("queue").drop(1)))
        save()
    }

    fun correct(input: JSONObject) {
        val original = input.punch()
        require(data.rows("history").any { it.punch() == original })
        val proposed = LocalDateTime.parse(input.getString("proposed"), stamp).format(stamp)
        require(proposed.take(16) != original.time.take(16))
        backend.correct(account, company, original, proposed)
        data.put(
            "corrections",
            JSONArray(data.rows("corrections") + original.json().put("proposed", proposed)),
        )
        save()
    }

    // Background punches are only reliable with on-time alarms, no battery restrictions and a
    // way to report the result, so both modes stay inactive until all of them are granted.
    fun permissions(): JSONObject =
        JSONObject()
            .put(
                "notifications",
                context.getSystemService(NotificationManager::class.java).areNotificationsEnabled(),
            )
            .put("exact", Alarms.exact(context))
            .put(
                "battery",
                context
                    .getSystemService(PowerManager::class.java)
                    .isIgnoringBatteryOptimizations(context.packageName),
            )

    fun permitted() = permissions().let { p -> p.keys().asSequence().all(p::getBoolean) }

    // What the user configured, regardless of whether permissions currently allow it.
    fun wanted(mode: String): Boolean =
        data.optBoolean("enabled") &&
            data.optBoolean(mode + "Enabled", data.rows("rules").any { it.optString("mode") == mode })

    fun modeEnabled(mode: String): Boolean = wanted(mode) && permitted()

    fun configure(input: JSONObject) {
        // A field can finish editing while its company is being closed.
        if (company.isEmpty() || company != input.getString("company")) return
        val notify = input.optBoolean("notifyEnabled", wanted("notify"))
        val auto = input.optBoolean("autoEnabled", wanted("auto"))
        if (input.has("zone")) ZoneId.of(input.getString("zone"))
        input.optString("pause").takeIf { it.isNotBlank() }?.let { LocalDate.parse(it) }
        val rules = input.rows("rules")
        rules.forEach {
            LocalTime.parse(it.getString("at"))
            require(it.getString("mode") in listOf("notify", "auto", "off"))
            require(it.getString("action") in listOf("in", "out"))
            if (it.optString("date").isNotEmpty()) LocalDate.parse(it.getString("date"))
            else require(it.getInt("day") in 1..7)
        }
        require(
            rules
                .distinctBy {
                    listOf(
                        it.optString("date"),
                        it.optInt("day"),
                        it.getString("at"),
                        it.getString("action"),
                    )
                }
                .size == rules.size
        )
        listOf("zone", "pause", "rules").filter(input::has).forEach { data.put(it, input.get(it)) }
        if (input.has("notifyEnabled")) data.put("notifyConfigured", true)
        data.put("notifyEnabled", notify).put("autoEnabled", auto).put("enabled", notify || auto)
        data.remove("next")
        data.remove("retry")
        data.remove("tap")
        save()
        Alarms.cancel(context)
        Alarms.plan(this)
    }
}
