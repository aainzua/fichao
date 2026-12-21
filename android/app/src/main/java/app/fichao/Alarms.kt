package app.fichao

import android.app.*
import android.content.*
import android.os.Build
import java.time.*
import kotlin.random.Random
import org.json.JSONArray
import org.json.JSONObject

object Alarms {
    private const val FIRE = "app.fichao.FIRE"
    private const val TAP = "app.fichao.PUNCH"
    private const val WINDOW_SECONDS = 150L
    private const val GRACE = 900000L
    private const val RETRY = 60000L

    private fun alarm(c: Context) = c.getSystemService(AlarmManager::class.java)

    fun exact(c: Context) = Build.VERSION.SDK_INT < 31 || alarm(c).canScheduleExactAlarms()

    private fun pending(c: Context) =
        PendingIntent.getBroadcast(
            c,
            1,
            Intent(c, ClockReceiver::class.java).setAction(FIRE),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    fun cancel(c: Context) {
        alarm(c).cancel(pending(c))
        c.getSystemService(NotificationManager::class.java).cancelAll()
    }

    fun skip(e: Attendance) {
        val n = e.data.optJSONObject("next") ?: return
        finish(e, n)
        plan(e)
    }

    private fun finish(e: Attendance, n: JSONObject) {
        val done = e.data.optJSONArray("done") ?: JSONArray()
        val keys = (0 until done.length()).map { done.getString(it) }.takeLast(96)
        val id = n.getString("id")
        e.data.put("done", JSONArray(keys - id + id))
        if (e.data.optJSONObject("next")?.optString("id") == id) e.data.remove("next")
        e.save()
    }

    private fun schedule(e: Attendance, n: JSONObject) {
        val manager = alarm(e.context)
        val time = n.getLong("when")
        if (exact(e.context))
            manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, pending(e.context))
        else manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, pending(e.context))
    }

    /** After an event, [since] keeps the rules that came due while it was being processed. */
    fun plan(e: Attendance, since: Long = System.currentTimeMillis()) {
        alarm(e.context).cancel(pending(e.context))
        if (
            e.company.isEmpty() ||
                e.session.optBoolean("expired") ||
                !e.data.optBoolean("enabled") ||
                !e.permitted()
        )
            return
        if (!e.data.has("next"))
            pick(e, since)?.let {
                e.data.put("next", it)
                e.save()
            }
        due(e)?.let { schedule(e, it) }
    }

    private fun pick(e: Attendance, since: Long): JSONObject? {
        val notifyEnabled = e.modeEnabled("notify")
        val autoEnabled = e.modeEnabled("auto")
        val rules = e.data.rows("rules")
        val today = Instant.ofEpochMilli(since).atZone(e.zone).toLocalDate()
        val start =
            maxOf(
                today,
                e.data.optString("pause").takeIf { it.isNotBlank() }?.let(LocalDate::parse) ?: today,
            )
        val dates =
            ((0L..(8L + rules.size)).map(start::plusDays) +
                    rules
                        .mapNotNull {
                            it.optString("date").takeIf(String::isNotEmpty)?.let(LocalDate::parse)
                        }
                        .filter { it >= start })
                .distinct()
                .sorted()
        val done = e.data.optJSONArray("done") ?: JSONArray()
        val consumed = (0 until done.length()).map { done.getString(it) }.toSet()
        val now = System.currentTimeMillis()
        for (date in dates) {
            val overrides = rules.filter { it.optString("date") == date.toString() }
            val applicable =
                overrides.ifEmpty {
                    rules.filter {
                        it.optString("date").isEmpty() && it.optInt("day") == date.dayOfWeek.value
                    }
                }
            for (rule in applicable.sortedBy { it.getString("at") }) {
                val mode = rule.getString("mode")
                if (mode == "off" || (mode == "auto" && !autoEnabled) ||
                    (mode == "notify" && !notifyEnabled)) continue
                val local = date.atTime(LocalTime.parse(rule.getString("at")))
                val nominal = local.atZone(e.zone).toInstant().toEpochMilli()
                val id = "$local/" + rule.getString("action")
                if (id in consumed) continue
                val auto = rule.getString("mode") == "auto"
                val window = if (auto) WINDOW_SECONDS * 1000 else 0L
                if (nominal + window < since) continue
                val fire =
                    if (auto) {
                        val from = nominal - window
                        val to = nominal + window
                        Random.nextLong(if (to < now) from else maxOf(now, from), to + 1)
                    } else nominal
                return JSONObject(rule.toString())
                    .put("id", id)
                    .put("when", fire)
                    .put("start", nominal - window)
                    .put("end", nominal + window)
                    .put("date", date.toString())
            }
        }
        return null
    }

    private fun notify(e: Attendance, message: String, action: JSONObject? = null) {
        val c = e.context
        val nm = c.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(
                "attendance",
                c.getString(R.string.channel),
                NotificationManager.IMPORTANCE_DEFAULT,
            )
        )
        val open =
            PendingIntent.getActivity(
                c,
                0,
                Intent(c, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE,
            )
        val builder =
            Notification.Builder(c, "attendance")
                .setSmallIcon(R.drawable.ic_clock)
                .setContentTitle("Fichao")
                .setContentText(message)
                .setStyle(Notification.BigTextStyle().bigText(message))
                .setAutoCancel(true)
                .setContentIntent(open)
        if (action != null) {
            val intent =
                Intent(c, ClockReceiver::class.java)
                    .setAction(TAP)
                    .putExtra("token", action.getString("token"))
            val tap =
                PendingIntent.getBroadcast(
                    c,
                    2,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                )
            builder.addAction(
                Notification.Action.Builder(
                        null,
                        c.getString(R.string.clock_at, action.getString("at")),
                        tap,
                    )
                    .build()
            )
        }
        nm.notify(2, builder.build())
    }

    fun receive(e: Attendance, i: Intent) {
        if (e.company.isEmpty() || e.session.optBoolean("expired")) return
        val c = e.context
        if (i.action == TAP) {
            val tap = e.data.optJSONObject("tap") ?: return
            if (
                tap.optString("token") != i.getStringExtra("token") ||
                    tap.optString("date") != e.now.toLocalDate().toString()
            )
                return
            e.data.remove("tap")
            e.save()
            try {
                val date = LocalDate.parse(tap.getString("date"))
                val time = LocalTime.parse(tap.getString("at"))
                val offset = Random.nextLong(-WINDOW_SECONDS, WINDOW_SECONDS + 1)
                e.scheduledPunch(tap.getString("action"), date.atTime(time).plusSeconds(offset))
            } catch (ex: Exception) {
                if (ex is Problem && e.endsSession(ex.code)) e.authFailed(ex.code)
            }
            notify(e, c.getString(R.string.review_status))
            return
        }
        if (!e.data.optBoolean("enabled")) return
        val n = due(e)
        if (n == null || n.getLong("when") > System.currentTimeMillis() + 500) {
            plan(e)
            return
        }
        val auto = n.getString("mode") == "auto"
        // Retries move "when", so the time drawn inside the window is kept apart.
        if (!n.has("planned"))
            n.put("planned", n.getLong("when").coerceIn(n.getLong("start"), n.getLong("end")))
        val limit = n.getLong("end") + GRACE
        val inTime = System.currentTimeMillis() <= limit
        // Android may stop the process while the service answers, so the retry is stored first.
        if (auto) {
            putRetry(e, n, limit)
            schedule(e, e.data.getJSONObject("retry"))
        }
        finish(e, n)
        val since = minOf(System.currentTimeMillis(), n.getLong("start"))
        plan(e, since)
        val action = n.getString("action")
        val label = c.getString(if (action == "in") R.string.entry else R.string.exit_work)
        var keepRetry = false
        try {
            if (!auto) {
                if (!inTime) throw Problem("missed")
                if (action == e.expected()) {
                    val tap =
                        JSONObject(n.toString())
                            .put("token", java.util.UUID.randomUUID().toString())
                    e.data.put("tap", tap)
                    e.save()
                    notify(e, c.getString(R.string.reminder, label, tap.getString("at")), tap)
                }
            } else {
                val attempt = n.optJSONObject("punch")?.punch()
                if (!inTime && attempt == null) throw Problem("missed")
                fun recorded() =
                    e.data.rows("history").any { it.punch() == attempt }
                if (!recorded()) e.refresh()
                if (attempt != null && recorded()) {
                    // An earlier try reached the service although its answer was lost.
                    notify(e, c.getString(R.string.confirmed, label, attempt.time.substring(11, 16)))
                    return
                }
                if (System.currentTimeMillis() > limit) throw Problem("missed")
                val queue = e.data.rows("queue")
                val resend = attempt != null && queue.singleOrNull()?.punch() == attempt
                if (!resend && queue.isNotEmpty()) throw Problem("conflict")
                if (resend || action == e.expected()) {
                    val p =
                        attempt?.takeIf { resend }
                            ?: Punch(
                                // A delayed alarm records the time planned inside the window.
                                (if (System.currentTimeMillis() <= n.getLong("end")) e.now
                                    else Instant.ofEpochMilli(n.getLong("planned")).atZone(e.zone))
                                    .format(stamp),
                                action,
                            )
                    n.put("punch", p.json())
                    // Persist the attempt before sending so a lost response can be reconciled.
                    e.data.put("queue", JSONArray(listOf(p.json())))
                    putRetry(e, n, limit)
                    e.save()
                    e.backend.punch(e.account, e.company, p)
                    e.data
                        .put("queue", JSONArray())
                        .put("history", JSONArray(e.data.rows("history") + p.json()))
                        .remove("retry")
                    e.save()
                    notify(e, c.getString(R.string.confirmed, label, p.time.substring(11, 16)))
                }
            }
        } catch (ex: Exception) {
            // Connectivity drops (e.g. right after Doze) are retried until the grace period ends.
            val transient = ex is java.io.IOException || (ex is Problem && ex.code == "service")
            if (transient && auto && System.currentTimeMillis() < limit) {
                keepRetry = true
                putRetry(e, n, limit)
                e.save()
            } else {
                e.data.put("missed", JSONObject(n.toString()))
                if (auto) e.data.remove("retry")
                e.save()
                if (ex is Problem && e.endsSession(ex.code)) e.authFailed(ex.code)
                notify(e, c.getString(R.string.missed, label, n.getString("at")))
            }
        } finally {
            if (auto && !keepRetry && e.data.has("retry")) {
                e.data.remove("retry")
                e.save()
            }
            plan(e, since)
        }
    }

    private fun putRetry(e: Attendance, n: JSONObject, limit: Long) {
        // The last one falls just after the limit and only reconciles or reports the punch.
        val now = System.currentTimeMillis()
        val time = if (now > limit) now + RETRY else minOf(now + RETRY, limit + 1)
        e.data.put("retry", JSONObject(n.toString()).put("when", time))
    }

    // An automatic punch waits for the pending retry so that they are sent in order.
    private fun due(e: Attendance): JSONObject? {
        val next = e.data.optJSONObject("next")
        val retry = e.data.optJSONObject("retry") ?: return next
        if (next == null || next.optString("mode") == "auto") return retry
        return if (next.getLong("when") <= retry.getLong("when")) next else retry
    }
}

class ClockReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val result = goAsync()
        worker.execute {
            try {
                Alarms.receive(Attendance(context.applicationContext), intent)
            } catch (ex: Exception) {
                android.util.Log.w("Fichao", "Alarm operation interrupted")
            } finally {
                result.finish()
                ClockModule.changed()
            }
        }
    }
}
