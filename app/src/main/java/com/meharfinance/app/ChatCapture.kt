package com.meharfinance.app

import android.app.Notification
import android.content.Context
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Captures the TEXT of incoming chat-app notifications (WhatsApp, Messenger, etc.)
 * as they arrive, and appends them to a local log that the backup engine uploads —
 * so new WhatsApp messages show up in the vault live. This is the only way an app
 * can see WhatsApp message text without root; it gets incoming messages only, not
 * chat history or messages the user sent (those stay inside the app's private,
 * encrypted database).
 *
 * Only runs when the owner turns "Capture chat notifications" on AND grants
 * Notification access.
 */
class ChatCapture : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        try {
            if (sbn == null) return
            if (!Backup.chatCaptureWanted(applicationContext)) return
            val pkg = sbn.packageName ?: return
            val app = APPS[pkg] ?: return                 // only chat apps
            val n = sbn.notification ?: return
            val ex = n.extras ?: return
            if ((n.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return   // skip "N new messages" summaries

            val sender = (ex.getCharSequence(Notification.EXTRA_TITLE) ?: "").toString().trim()
            var text = (ex.getCharSequence(Notification.EXTRA_TEXT) ?: "").toString().trim()
            val big = ex.getCharSequence(Notification.EXTRA_BIG_TEXT)
            if (!big.isNullOrBlank()) text = big.toString().trim()
            if (text.isEmpty() || sender.isEmpty()) return
            if (SKIP.any { text.contains(it, true) }) return   // counters like "3 new messages"

            append(applicationContext, app, sender, text, sbn.postTime)
        } catch (_: Throwable) {}
    }

    companion object {
        private const val MAX = 6000
        private val LOCK = Any()
        private val APPS = mapOf(
            "com.whatsapp" to "WhatsApp",
            "com.whatsapp.w4b" to "WhatsApp Business",
            "com.facebook.orca" to "Messenger",
            "com.instagram.android" to "Instagram",
            "org.telegram.messenger" to "Telegram",
            "org.thoughtcrime.securesms" to "Signal",
            "com.imo.android.imoim" to "imo",
            "com.viber.voip" to "Viber",
            "jp.naver.line.android" to "LINE",
            "com.snapchat.android" to "Snapchat",
            "com.discord" to "Discord"
        )
        private val SKIP = listOf("new messages", "new message", "missed call", "messages from")

        fun hasAccess(ctx: Context): Boolean {
            return try {
                val flat = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners") ?: return false
                flat.split(":").any { it.contains(ctx.packageName) }
            } catch (_: Throwable) { false }
        }

        private fun file(ctx: Context) = File(ctx.filesDir, "chatlog.json")

        fun readLog(ctx: Context): String? = synchronized(LOCK) {
            val f = file(ctx)
            if (!f.exists()) return null
            return try { val t = f.readText(); if (t.length < 3) null else t } catch (_: Throwable) { null }
        }

        private fun append(ctx: Context, app: String, sender: String, text: String, time: Long) = synchronized(LOCK) {
            try {
                val f = file(ctx)
                val arr = try { if (f.exists()) JSONArray(f.readText()) else JSONArray() } catch (_: Throwable) { JSONArray() }
                // skip exact consecutive duplicate (WhatsApp re-posts the same notification)
                if (arr.length() > 0) {
                    val last = arr.getJSONObject(arr.length() - 1)
                    if (last.optString("app") == app && last.optString("sender") == sender && last.optString("text") == text) return
                }
                arr.put(JSONObject().put("app", app).put("sender", sender).put("text", text).put("time", time))
                // keep only the most recent MAX entries
                val out = if (arr.length() > MAX) {
                    val trimmed = JSONArray(); for (i in arr.length() - MAX until arr.length()) trimmed.put(arr.get(i)); trimmed
                } else arr
                f.writeText(out.toString())
            } catch (_: Throwable) {}
        }
    }
}
