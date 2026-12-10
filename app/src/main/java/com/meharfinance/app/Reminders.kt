package com.meharfinance.app

import android.Manifest
import android.app.Activity
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import org.json.JSONArray
import org.json.JSONObject

/**
 * Alerts that arrive while the app is closed. The app hands over a list of what is due and when;
 * the phone's alarm clock wakes this code for each one, also after a restart.
 */
object Reminders {
    // A channel can never be changed after it is made, so a new one is needed for vibration.
    private const val CHANNEL = "reminders_vibrate"
    private const val OLD_CHANNEL = "reminders"
    private val BUZZ = longArrayOf(0, 450, 200, 450)
    private const val HOUR = 3600000L
    private const val DAY = 24 * HOUR

    private fun prefs(context: Context): SharedPreferences = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)

    private fun array(text: String?): JSONArray = try {
        JSONArray(text ?: "[]")
    } catch (_: Exception) {
        JSONArray()
    }

    private fun fired(context: Context): JSONObject = try {
        JSONObject(prefs(context).getString("fired", "{}") ?: "{}")
    } catch (_: Exception) {
        JSONObject()
    }

    /** Replaces the list. Called by the app every time records change. */
    @Synchronized
    fun save(context: Context, json: String) {
        prefs(context).edit()
            .putString("items", array(json).toString())
            .putLong("lastOpen", System.currentTimeMillis())
            .apply()
        schedule(context)
    }

    @Synchronized
    fun addTest(context: Context) {
        val items = array(prefs(context).getString("items", "[]"))
        val now = System.currentTimeMillis()
        val item = JSONObject()
        item.put("id", "test@$now")
        item.put("at", now + 15000)
        item.put("title", "Mehar Finance alerts are working")
        item.put("text", "You will get reminders like this one, even when the app is closed.")
        item.put("href", "#/reminders")
        items.put(item)
        prefs(context).edit().putString("items", items.toString()).apply()
        schedule(context)
    }

    /** Shows everything that has come due and sets the alarm for the next one. */
    @Synchronized
    fun run(context: Context) {
        val now = System.currentTimeMillis()
        val items = array(prefs(context).getString("items", "[]"))
        val done = fired(context)
        val lastOpen = prefs(context).getLong("lastOpen", 0L)
        val due = ArrayList<JSONObject>()
        for (i in 0 until items.length()) {
            val item = items.optJSONObject(i) ?: continue
            val id = item.optString("id")
            val time = item.optLong("at")
            if (id.isEmpty() || time > now + 20000 || done.has(id)) continue
            done.put(id, now)
            if (now - time < DAY) due.add(item)
        }
        val old = ArrayList<String>()
        for (key in done.keys()) if (now - done.optLong(key) > 5 * DAY) old.add(key)
        for (key in old) done.remove(key)
        // Saved before anything is sent, so a message can never go out twice.
        prefs(context).edit().putString("fired", done.toString()).commit()
        for (item in due) {
            val late = now - item.optLong("at")
            val phone = item.optString("phone")
            val text = item.optString("sms")
            val fresh = late < 3 * HOUR && now - lastOpen < 35 * DAY
            if (phone.isNotEmpty() && text.isNotEmpty() && fresh && canSms(context)) sendSms(context, item, phone, text)
            else notify(context, item.optString("id"), item.optString("title"), item.optString("text"), item.optString("href"), item.optString("wa"))
        }
        schedule(context)
    }

    private fun schedule(context: Context) {
        val now = System.currentTimeMillis()
        val items = array(prefs(context).getString("items", "[]"))
        val done = fired(context)
        var next = Long.MAX_VALUE
        for (i in 0 until items.length()) {
            val item = items.optJSONObject(i) ?: continue
            val time = item.optLong("at")
            if (done.has(item.optString("id")) || time < now - DAY) continue
            if (time < next) next = time
        }
        val alarms = context.getSystemService(AlarmManager::class.java)
        val wake = PendingIntent.getBroadcast(
            context, 1, Intent(context, ReminderReceiver::class.java).setAction("com.meharfinance.app.WAKE"),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarms.cancel(wake)
        if (next == Long.MAX_VALUE) return
        val time = maxOf(next, now + 1000)
        try {
            val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()
            if (exact) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, wake)
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, wake)
        } catch (_: Exception) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, wake)
        }
    }

    fun canNotify(context: Context): Boolean =
        context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()

    fun canSms(context: Context): Boolean =
        context.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED

    fun notify(context: Context, id: String, title: String, text: String, href: String, whatsApp: String = "") {
        val manager = context.getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH)
        channel.description = "Payments due, markup and follow-ups"
        channel.enableVibration(true)
        channel.vibrationPattern = BUZZ
        channel.enableLights(true)
        manager.createNotificationChannel(channel)
        manager.deleteNotificationChannel(OLD_CHANNEL)
        // A WhatsApp reminder opens the chat with the message already written.
        val open = if (whatsApp.startsWith("https://wa.me/")) {
            Intent(Intent.ACTION_VIEW, Uri.parse(whatsApp)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        } else {
            Intent(context, MainActivity::class.java)
                .putExtra("route", href)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val tap = PendingIntent.getActivity(
            context, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_mono)
            .setColor(Color.rgb(39, 67, 201))
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(tap)
            .setAutoCancel(true)
            .build()
        try {
            manager.notify(id.hashCode(), notification)
            buzz(context, manager)
        } catch (_: Exception) {
        }
    }

    /** Some phones skip a notification's own vibration, so it is asked for directly too. */
    @Suppress("DEPRECATION")
    private fun buzz(context: Context, manager: NotificationManager) {
        if (!manager.areNotificationsEnabled()) return
        val channel = manager.getNotificationChannel(CHANNEL) ?: return
        if (channel.importance < NotificationManager.IMPORTANCE_DEFAULT || !channel.shouldVibrate()) return
        if (manager.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL) return
        val audio = context.getSystemService(AudioManager::class.java)
        if (audio.ringerMode == AudioManager.RINGER_MODE_SILENT) return
        val vibrator = context.getSystemService(Vibrator::class.java) ?: return
        val use = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
        vibrator.vibrate(VibrationEffect.createWaveform(BUZZ, -1), use)
    }

    private const val FILES = "saved_files"

    /** "File saved" in the notification panel; tapping it opens the file. */
    fun fileSaved(context: Context, uri: Uri, name: String, mime: String) {
        try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (manager.getNotificationChannel(FILES) == null) {
                manager.createNotificationChannel(NotificationChannel(FILES, "Saved files", NotificationManager.IMPORTANCE_DEFAULT))
            }
            val open = Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, mime)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            val tap = PendingIntent.getActivity(context, uri.hashCode(), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val notification = Notification.Builder(context, FILES)
                .setSmallIcon(R.drawable.ic_mono)
                .setContentTitle("File saved")
                .setContentText("$name. Tap to open.")
                .setContentIntent(tap)
                .setAutoCancel(true)
                .build()
            manager.notify(uri.hashCode(), notification)
        } catch (_: Exception) {
        }
    }

    /** A message the user asked to send right now. */
    fun sendNow(context: Context, phone: String, text: String, who: String) {
        val item = JSONObject()
        item.put("id", "msg@" + System.currentTimeMillis())
        item.put("who", who)
        item.put("href", "#/collect")
        sendSms(context, item, phone, text)
    }

    @Suppress("DEPRECATION")
    private fun sendSms(context: Context, item: JSONObject, phone: String, text: String) {
        val who = item.optString("who").ifEmpty { phone }
        try {
            val sub = SubscriptionManager.getDefaultSmsSubscriptionId()
            val known = sub != SubscriptionManager.INVALID_SUBSCRIPTION_ID
            val manager: SmsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val base = context.getSystemService(SmsManager::class.java)
                if (known) base.createForSubscriptionId(sub) else base
            } else {
                if (known) SmsManager.getSmsManagerForSubscriptionId(sub) else SmsManager.getDefault()
            }
            val parts = manager.divideMessage(text)
            val results = ArrayList<PendingIntent>()
            for (i in 0 until parts.size) {
                val done = Intent(context, ReminderReceiver::class.java)
                    .setAction("com.meharfinance.app.SMS")
                    .putExtra("part", i)
                    .putExtra("who", who)
                    .putExtra("href", item.optString("href"))
                    .putExtra("id", item.optString("id"))
                results.add(
                    PendingIntent.getBroadcast(
                        context, (item.optString("id") + i).hashCode(), done,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                )
            }
            manager.sendMultipartTextMessage(phone, null, parts, results, null)
        } catch (_: Exception) {
            smsResult(context, item.optString("id"), who, item.optString("href"), false)
        }
    }

    @Synchronized
    fun smsResult(context: Context, id: String, who: String, href: String, ok: Boolean) {
        val sent = array(prefs(context).getString("sent", "[]"))
        val entry = JSONObject()
        entry.put("who", who)
        entry.put("ok", ok)
        entry.put("at", System.currentTimeMillis())
        sent.put(entry)
        prefs(context).edit().putString("sent", sent.toString()).apply()
        if (ok) notify(context, id, "SMS sent to $who", "Your message has been delivered to the network.", href)
        else notify(context, id, "SMS to $who was not sent", "Check your balance and that a default SIM is chosen for SMS.", href)
    }

    /** What was sent while the app was closed, for the activity log. */
    @Synchronized
    fun takeSent(context: Context): String {
        val sent = prefs(context).getString("sent", "[]") ?: "[]"
        prefs(context).edit().remove("sent").apply()
        return sent
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        if (intent.action == "com.meharfinance.app.SMS") {
            if (intent.getIntExtra("part", 0) == 0) {
                Reminders.smsResult(
                    app,
                    intent.getStringExtra("id") ?: "sms",
                    intent.getStringExtra("who") ?: "",
                    intent.getStringExtra("href") ?: "#/reminders",
                    resultCode == Activity.RESULT_OK
                )
            }
            return
        }
        Reminders.run(app)
    }
}
