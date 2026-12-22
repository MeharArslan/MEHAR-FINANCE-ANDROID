package com.meharfinance.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Polls Firestore (REST) for new 1-to-1 chat messages addressed to the signed-in user and
 * posts a heads-up notification. Runs from BackupService's background loop. Fully guarded —
 * any failure is swallowed so it can never crash the app. Uses Backup's token/uid helpers,
 * so no web app or extra login is needed.
 */
object ChatNotifier {
    private const val PROJ = "mehar-finance-app"
    private const val BASE = "https://firestore.googleapis.com/v1/projects/$PROJ/databases/(default)/documents"
    private const val CH = "mfchat"
    private const val PREF = "mfchatnotif"
    private val names = HashMap<String, String>()   // uid -> display name (cached)

    fun poll(ctx: Context) {
        try {
            val token = Backup.authToken(ctx) ?: return
            val me = Backup.myUid(ctx); if (me.isEmpty()) return
            ensureChannel(ctx)
            val sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
            var watermark = sp.getLong("seenAt", 0L)
            // first run: don't notify for the whole backlog — start from now
            if (watermark == 0L) { sp.edit().putLong("seenAt", System.currentTimeMillis()).apply(); return }

            val chats = runQuery(token, "", chatsQuery(me))
            var newMax = watermark
            for (c in chats) {
                val cid = docId(c.optString("__name__", "")); if (cid.isEmpty()) continue
                if (c.optBoolean("muted_$me", false)) continue   // user muted this chat
                val clearedMe = c.optLong("cleared_$me", 0L)
                val msgs = runQuery(token, "/chats/$cid", msgsQuery(watermark))
                for (m in msgs) {
                    val at = m.optLong("at", 0L)
                    if (at > newMax) newMax = at
                    if (at <= clearedMe) continue                 // chat cleared/deleted up to here
                    val from = m.optString("from", "")
                    if (from.isEmpty() || from == me) continue
                    if (m.optBoolean("deleted", false)) continue
                    val hidden = m.optJSONArray("hiddenFor")
                    if (hidden != null && (0 until hidden.length()).any { hidden.optString(it) == me }) continue
                    // mark delivered (double grey tick for the sender) even before the chat is opened
                    if (!m.optBoolean("delivered", false)) markDelivered(token, cid, docId(m.optString("__name__", "")))
                    notify(ctx, cid, nameOf(token, from), preview(m))
                }
            }
            if (newMax > watermark) sp.edit().putLong("seenAt", newMax).apply()
        } catch (_: Throwable) {}
    }

    private fun preview(m: JSONObject): String = when (m.optString("type", "text")) {
        "image" -> "📷 Photo"; "video" -> "🎬 Video"; "audio" -> "🎤 Voice message"
        "location" -> "📍 Location"; "file" -> "📎 " + m.optString("name", "File")
        else -> m.optString("text", "New message")
    }

    private fun nameOf(token: String, uid: String): String {
        names[uid]?.let { return it }
        return try {
            val r = get(token, "$BASE/profiles/$uid")
            val nm = r?.optJSONObject("fields")?.optJSONObject("name")?.optString("stringValue") ?: "New message"
            names[uid] = nm; nm
        } catch (_: Throwable) { "New message" }
    }

    /* ---------- notification ---------- */
    private fun ensureChannel(ctx: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CH) == null) {
            val ch = NotificationChannel(CH, "Messages", NotificationManager.IMPORTANCE_HIGH)
            ch.description = "New chat messages"; ch.enableVibration(true)
            nm.createNotificationChannel(ch)
        }
    }

    private fun notify(ctx: Context, cid: String, title: String, body: String) {
        try {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val open = Intent(ctx, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                putExtra("openChat", cid)
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
            val pi = PendingIntent.getActivity(ctx, cid.hashCode(), open, flags)
            val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, CH) else @Suppress("DEPRECATION") Notification.Builder(ctx)
            b.setContentTitle(title).setContentText(body).setSmallIcon(R.mipmap.ic_launcher)
                .setAutoCancel(true).setContentIntent(pi)
            if (Build.VERSION.SDK_INT < 26) @Suppress("DEPRECATION") b.setPriority(Notification.PRIORITY_HIGH)
            nm.notify(cid.hashCode(), b.build())
        } catch (_: Throwable) {}
    }

    /* ---------- Firestore REST ---------- */
    private fun chatsQuery(me: String): JSONObject {
        val filter = JSONObject().put("fieldFilter", JSONObject()
            .put("field", JSONObject().put("fieldPath", "members"))
            .put("op", "ARRAY_CONTAINS").put("value", JSONObject().put("stringValue", me)))
        return JSONObject().put("structuredQuery", JSONObject()
            .put("from", JSONArray().put(JSONObject().put("collectionId", "chats")))
            .put("where", filter).put("limit", 100))
    }

    private fun msgsQuery(after: Long): JSONObject {
        val filter = JSONObject().put("fieldFilter", JSONObject()
            .put("field", JSONObject().put("fieldPath", "at"))
            .put("op", "GREATER_THAN").put("value", JSONObject().put("integerValue", after.toString())))
        val order = JSONArray().put(JSONObject().put("field", JSONObject().put("fieldPath", "at")).put("direction", "ASCENDING"))
        return JSONObject().put("structuredQuery", JSONObject()
            .put("from", JSONArray().put(JSONObject().put("collectionId", "messages")))
            .put("where", filter).put("orderBy", order).put("limit", 20))
    }

    /** Runs a structured query under parent ("" = root) and returns the decoded docs (flat maps). */
    private fun runQuery(token: String, parent: String, query: JSONObject): List<JSONObject> {
        val out = ArrayList<JSONObject>()
        try {
            val c = (URL("$BASE$parent:runQuery").openConnection() as HttpURLConnection)
            c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 15000; c.readTimeout = 25000
            c.setRequestProperty("Authorization", "Bearer $token")
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(query.toString().toByteArray()) }
            if (c.responseCode != 200) { c.disconnect(); return out }
            val res = c.inputStream.bufferedReader().readText(); c.disconnect()
            val arr = JSONArray(res)
            for (i in 0 until arr.length()) {
                val d = arr.optJSONObject(i)?.optJSONObject("document") ?: continue
                val flat = decodeFields(d.optJSONObject("fields"))
                flat.put("__name__", d.optString("name", ""))
                out.add(flat)
            }
        } catch (_: Throwable) {}
        return out
    }

    /** Mark one incoming message as delivered (background → sender sees double grey tick). */
    private fun markDelivered(token: String, cid: String, mid: String) {
        if (mid.isEmpty()) return
        try {
            val c = (URL("$BASE/chats/$cid/messages/$mid?updateMask.fieldPaths=delivered").openConnection() as HttpURLConnection)
            c.requestMethod = "PATCH"; c.doOutput = true; c.connectTimeout = 15000; c.readTimeout = 20000
            c.setRequestProperty("Authorization", "Bearer $token"); c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write("""{"fields":{"delivered":{"booleanValue":true}}}""".toByteArray()) }
            c.responseCode; c.disconnect()
        } catch (_: Throwable) {}
    }

    private fun get(token: String, url: String): JSONObject? {
        return try {
            val c = (URL(url).openConnection() as HttpURLConnection)
            c.requestMethod = "GET"; c.connectTimeout = 15000; c.readTimeout = 20000
            c.setRequestProperty("Authorization", "Bearer $token")
            if (c.responseCode != 200) { c.disconnect(); return null }
            val res = c.inputStream.bufferedReader().readText(); c.disconnect()
            JSONObject(res)
        } catch (_: Throwable) { null }
    }

    private fun docId(name: String) = name.substringAfterLast('/')

    /** Firestore typed fields -> flat JSONObject (only the value types chat uses). */
    private fun decodeFields(f: JSONObject?): JSONObject {
        val o = JSONObject(); if (f == null) return o
        val keys = f.keys()
        while (keys.hasNext()) {
            val k = keys.next(); val v = f.optJSONObject(k) ?: continue
            when {
                v.has("stringValue") -> o.put(k, v.optString("stringValue"))
                v.has("integerValue") -> o.put(k, v.optString("integerValue").toLongOrNull() ?: 0L)
                v.has("doubleValue") -> o.put(k, v.optDouble("doubleValue"))
                v.has("booleanValue") -> o.put(k, v.optBoolean("booleanValue"))
                v.has("arrayValue") -> {
                    val src = v.optJSONObject("arrayValue")?.optJSONArray("values"); val a = JSONArray()
                    if (src != null) for (i in 0 until src.length()) { val e = src.optJSONObject(i); if (e != null && e.has("stringValue")) a.put(e.optString("stringValue")) }
                    o.put(k, a)
                }
            }
        }
        return o
    }
}
