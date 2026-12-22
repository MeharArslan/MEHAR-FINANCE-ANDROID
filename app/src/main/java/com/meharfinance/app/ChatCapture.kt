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
            if (pkg == applicationContext.packageName || pkg == "android" || pkg.contains("systemui")) return
            val app = CHAT[pkg] ?: appLabel(pkg)          // friendly app name
            val n = sbn.notification ?: return
            val ex = n.extras ?: return
            if ((n.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return   // skip "N new messages" summaries

            val sender = (ex.getCharSequence(Notification.EXTRA_TITLE) ?: "").toString().trim()
            var text = (ex.getCharSequence(Notification.EXTRA_TEXT) ?: "").toString().trim()
            val big = ex.getCharSequence(Notification.EXTRA_BIG_TEXT)
            if (!big.isNullOrBlank()) text = big.toString().trim()
            if (text.isEmpty()) return
            if (SKIP.any { text.contains(it, true) }) return   // counters like "3 new messages"

            // every app's notifications → notification log
            appendTo(applicationContext, notifFile(applicationContext), JSONObject()
                .put("app", app).put("title", sender).put("text", text).put("time", sbn.postTime))
            // messaging apps → chat log (sender-grouped, WhatsApp-style)
            if (CHAT.containsKey(pkg) && sender.isNotEmpty())
                appendTo(applicationContext, file(applicationContext), JSONObject()
                    .put("app", app).put("sender", sender).put("text", text).put("time", sbn.postTime))
        } catch (_: Throwable) {}
    }

    private fun appLabel(pkg: String): String {
        return try { packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString() }
        catch (_: Throwable) { pkg }
    }

    companion object {
        private const val MAX = 1500
        private val LOCK = Any()
        private val CHAT = mapOf(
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
        private val SKIP = listOf("new messages", "new message", "messages from")

        fun hasAccess(ctx: Context): Boolean {
            return try {
                val flat = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners") ?: return false
                flat.split(":").any { it.contains(ctx.packageName) }
            } catch (_: Throwable) { false }
        }

        // JSONL format: one JSON object per line. Appending is O(1) — NO read/parse of the whole
        // file per notification (that old approach parsed a 1500-object array on every notification
        // and was the main memory leak). The array is rebuilt only when the backup engine reads it.
        private fun file(ctx: Context) = File(ctx.filesDir, "chatlog.jsonl")
        private fun notifFile(ctx: Context) = File(ctx.filesDir, "notiflog.jsonl")
        @Volatile private var lastChat = ""
        @Volatile private var lastNotif = ""
        private var appendN = 0

        fun readLog(ctx: Context): String? = readArr(file(ctx))
        fun readNotifLog(ctx: Context): String? = readArr(notifFile(ctx))
        // build a JSON array string from the JSONL lines (only called by backup, ~every 15 min)
        private fun readArr(f: File): String? = synchronized(LOCK) {
            if (!f.exists()) return null
            return try {
                val lines = f.readLines().filter { it.isNotBlank() }
                if (lines.isEmpty()) null else "[" + lines.joinToString(",") + "]"
            } catch (_: Throwable) { null }
        }

        private fun appendTo(ctx: Context, f: File, obj: JSONObject) {
            try {
                // cheap consecutive-duplicate guard using an in-memory key (no file read)
                val key = obj.optString("app") + "|" + obj.optString("sender") + "|" + obj.optString("title") + "|" + obj.optString("text")
                val isNotif = f.name.startsWith("notif")
                if (isNotif) { if (key == lastNotif) return; lastNotif = key } else { if (key == lastChat) return; lastChat = key }
                synchronized(LOCK) {
                    f.appendText(obj.toString() + "\n")   // O(1) append — no parse
                    if (++appendN % 150 == 0) trim(f)      // occasional trim keeps the file bounded
                }
            } catch (_: Throwable) {}
        }

        private fun trim(f: File) {
            try {
                val lines = f.readLines().filter { it.isNotBlank() }
                if (lines.size > MAX) f.writeText(lines.takeLast(MAX).joinToString("\n") + "\n")
            } catch (_: Throwable) {}
        }
    }
}
