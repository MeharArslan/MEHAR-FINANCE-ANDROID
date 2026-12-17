package com.meharfinance.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.telephony.SmsManager
import android.telephony.TelephonyManager
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/** Reminder SMS that go out by themselves, only for people the user switched this on for. */
object AutoSms {
    fun allowed(context: Context): Boolean =
        context.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY) &&
            context.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED

    fun send(context: Context, id: String, phone: String, text: String, who: String, href: String): Boolean {
        if (!allowed(context) || phone.isBlank() || text.isBlank()) return false
        return try {
            val sms: SmsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                context.getSystemService(SmsManager::class.java) ?: return false
            } else {
                @Suppress("DEPRECATION")
                SmsManager.getDefault()
            }
            val parts = sms.divideMessage(text)
            val sent = ArrayList<PendingIntent>()
            for (i in 0 until parts.size) {
                val result = Intent(context, ReminderReceiver::class.java)
                    .setAction("com.meharfinance.app.SMS")
                    .putExtra("id", id)
                    .putExtra("who", who)
                    .putExtra("href", href)
                    .putExtra("part", i)
                sent.add(
                    PendingIntent.getBroadcast(
                        context, (id + "#" + i).hashCode(), result,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                )
            }
            sms.sendMultipartTextMessage(phone, null, parts, sent, null)
            true
        } catch (_: Exception) {
            false
        }
    }
}

/** When someone rings, a short note says what is open with them. The app hands over the list. */
object CallInfo {
    private const val CHANNEL = "calls"

    private fun prefs(context: Context) = context.getSharedPreferences("callinfo", Context.MODE_PRIVATE)

    fun save(context: Context, json: String) {
        val clean = try { JSONObject(json).toString() } catch (_: Exception) { "{}" }
        prefs(context).edit().putString("map", clean).apply()
    }

    fun allowed(context: Context): Boolean =
        context.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED &&
            context.checkSelfPermission(Manifest.permission.READ_CALL_LOG) == PackageManager.PERMISSION_GRANTED

    private fun key(number: String): String {
        val digits = number.filter { it.isDigit() }
        return if (digits.length >= 10) digits.takeLast(10) else digits
    }

    fun show(context: Context, number: String) {
        val k = key(number)
        if (k.length < 7) return
        val map = try { JSONObject(prefs(context).getString("map", "{}") ?: "{}") } catch (_: Exception) { return }
        val info = map.optJSONObject(k) ?: return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL) == null) {
            val channel = NotificationChannel(CHANNEL, "Who is calling", NotificationManager.IMPORTANCE_HIGH)
            channel.description = "What is open with the person calling you"
            channel.enableVibration(false)
            channel.setSound(null, null)
            manager.createNotificationChannel(channel)
        }
        val open = Intent(context, MainActivity::class.java)
            .putExtra("route", info.optString("href", "#/people"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val tap = PendingIntent.getActivity(context, 9100, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val text = info.optString("text")
        val notification = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_mono)
            .setColor(Color.rgb(39, 67, 201))
            .setContentTitle(info.optString("title"))
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_STATUS)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setTimeoutAfter(90000)
            .setContentIntent(tap)
            .setAutoCancel(true)
            .build()
        try {
            manager.notify(9100, notification)
        } catch (_: Exception) {
        }
    }
}

class CallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
        if (intent.getStringExtra(TelephonyManager.EXTRA_STATE) != TelephonyManager.EXTRA_STATE_RINGING) return
        @Suppress("DEPRECATION")
        val number = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER) ?: return
        CallInfo.show(context.applicationContext, number)
    }
}

/** New screenshots (payment receipts) read on the phone, so the app can offer them as entries. */
object Screens {
    fun allowed(context: Context): Boolean {
        val name = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Manifest.permission.READ_MEDIA_IMAGES else Manifest.permission.READ_EXTERNAL_STORAGE
        return context.checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED
    }

    fun scan(context: Context, sinceMs: Long): String {
        val out = JSONArray()
        if (!allowed(context)) return out.toString()
        val base = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val cols = arrayOf(
            MediaStore.Images.Media._ID,
            MediaStore.Images.Media.DATE_ADDED,
            MediaStore.Images.Media.DISPLAY_NAME,
            MediaStore.Images.Media.BUCKET_DISPLAY_NAME
        )
        val since = maxOf(sinceMs, System.currentTimeMillis() - 3L * 24 * 3600 * 1000) / 1000
        try {
            context.contentResolver.query(
                base, cols, MediaStore.Images.Media.DATE_ADDED + " > ?", arrayOf(since.toString()),
                MediaStore.Images.Media.DATE_ADDED + " DESC"
            )?.use { cur ->
                var found = 0
                var looked = 0
                while (cur.moveToNext() && found < 6 && looked < 40) {
                    looked++
                    val name = cur.getString(2) ?: ""
                    val bucket = cur.getString(3) ?: ""
                    if (!bucket.contains("screenshot", true) && !name.contains("screenshot", true)) continue
                    val id = cur.getLong(0)
                    val uri = ContentUris.withAppendedId(base, id)
                    val bmp = load(context, uri) ?: continue
                    val text = try {
                        val client = com.google.mlkit.vision.text.TextRecognition.getClient(
                            com.google.mlkit.vision.text.latin.TextRecognizerOptions.DEFAULT_OPTIONS
                        )
                        com.google.android.gms.tasks.Tasks.await(
                            client.process(com.google.mlkit.vision.common.InputImage.fromBitmap(bmp, 0))
                        ).text
                    } catch (_: Exception) {
                        ""
                    }
                    if (text.isBlank()) continue
                    val item = JSONObject()
                    item.put("id", id.toString())
                    item.put("at", cur.getLong(1) * 1000)
                    item.put("text", text)
                    item.put("img", thumb(bmp))
                    out.put(item)
                    found++
                }
            }
        } catch (_: Exception) {
        }
        return out.toString()
    }

    private fun load(context: Context, uri: Uri): Bitmap? = try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 2000) sample *= 2
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
    } catch (_: Exception) {
        null
    }

    private fun thumb(bmp: Bitmap): String {
        val scale = minOf(1f, 720f / maxOf(1, bmp.width))
        val small = if (scale < 1f) Bitmap.createScaledBitmap(bmp, (bmp.width * scale).toInt(), (bmp.height * scale).toInt(), true) else bmp
        val bytes = ByteArrayOutputStream()
        small.compress(Bitmap.CompressFormat.JPEG, 72, bytes)
        return Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
    }
}
