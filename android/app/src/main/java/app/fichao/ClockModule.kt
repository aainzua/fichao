package app.fichao

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import org.json.JSONArray
import org.json.JSONObject

class ClockPackage : ReactPackage {
    override fun createNativeModules(ctx: ReactApplicationContext): List<NativeModule> =
        listOf(ClockModule(ctx))

    override fun createViewManagers(ctx: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}

class ClockModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    companion object {
        private var active = java.lang.ref.WeakReference<ReactApplicationContext>(null)

        fun changed() {
            active
                .get()
                ?.takeIf { it.hasActiveReactInstance() }
                ?.getJSModule(
                    com.facebook.react.modules.core.DeviceEventManagerModule
                            .RCTDeviceEventEmitter::class
                        .java
                )
                ?.emit("attendanceChanged", null)
        }
    }

    init {
        active = java.lang.ref.WeakReference(ctx)
    }

    @ReactMethod
    fun ready() {
        currentActivity?.let { activity -> activity.runOnUiThread { activity.reportFullyDrawn() } }
    }

    override fun getName() = "Attendance"

    @ReactMethod
    fun checkUpdate(promise: Promise) {
        Thread {
            try {
                promise.resolve(Updater.check().toString())
            } catch (ex: Exception) {
                val code =
                    when (ex) {
                        is Problem -> ex.code
                        is java.io.IOException -> "network"
                        else -> "service"
                    }
                promise.reject(code, code)
            }
        }.start()
    }

    @ReactMethod
    fun installUpdate(url: String, sha256: String, promise: Promise) {
        Thread {
            try {
                promise.resolve(Updater.install(ctx, url, sha256))
            } catch (ex: Exception) {
                val code =
                    when (ex) {
                        is Problem -> ex.code
                        is java.io.IOException -> "network"
                        else -> "service"
                    }
                promise.reject(code, code)
            }
        }.start()
    }

    @ReactMethod
    fun run(command: String, payload: String, promise: Promise) {
        val requestedAt = java.time.Instant.now()
        worker.execute {
            try {
                val e = Attendance(ctx)
                val args = JSONObject(payload)
                when (command) {
                    "login" -> {
                        e.login(args)
                        Alarms.plan(Attendance(ctx))
                    }
                    "select" -> e.select(args.getString("id"))
                    "logout" -> e.logout()
                    "refresh" -> e.refresh()
                    "punch" -> e.manual(args.getString("action"), requestedAt)
                    "send" -> e.sendFirst()
                    "discard" -> {
                        // Earlier versions kept the retry in "next".
                        for (slot in listOf("retry", "next")) {
                            val attempt = e.data.optJSONObject(slot)?.optJSONObject("punch")
                            if (attempt?.optString("time") == args.getString("time"))
                                e.data.remove(slot)
                        }
                        e.data.put(
                            "queue",
                            JSONArray(
                                e.data.rows("queue").filter {
                                    it.optString("time") != args.getString("time")
                                }
                            ),
                        )
                        e.save()
                    }
                    "correct" -> e.correct(args)
                    "configure" -> e.configure(args)
                    "skip" -> Alarms.skip(e)
                    "exact" ->
                        if (Build.VERSION.SDK_INT >= 31 && !Alarms.exact(ctx))
                            ctx.startActivity(
                                Intent(
                                        Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                        Uri.parse("package:" + ctx.packageName),
                                    )
                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            )
                    "battery" ->
                        if (!e.permissions().getBoolean("battery"))
                            ctx.startActivity(
                                Intent(
                                        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                                        Uri.parse("package:" + ctx.packageName),
                                    )
                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            )
                    "notifications" ->
                        if (!e.permissions().getBoolean("notifications"))
                            ctx.startActivity(
                                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                    .putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName)
                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            )
                    "resume" -> Alarms.plan(e)
                    "reviewed" -> {
                        e.data.remove("missed")
                        e.save()
                    }
                    "theme" -> {
                        val value = args.getString("value")
                        require(value in listOf("system", "light", "dark", "oled"))
                        ctx.getSharedPreferences("fichao_ui", android.content.Context.MODE_PRIVATE)
                            .edit()
                            .putString("theme", value)
                            .apply()
                    }
                    "state" -> Unit
                    else -> throw Problem("invalid")
                }
                promise.resolve(Attendance(ctx).state().toString())
            } catch (ex: Exception) {
                val code =
                    when (ex) {
                        is Problem -> ex.code
                        is java.io.IOException -> "network"
                        is IllegalArgumentException, is java.time.DateTimeException -> "invalid"
                        else -> "service"
                    }
                if (command != "login")
                    runCatching {
                        Attendance(ctx).apply { if (endsSession(code)) authFailed(code) }
                    }
                promise.reject(code, code)
            }
        }
    }
}
