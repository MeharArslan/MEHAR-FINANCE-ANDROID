package com.meharfinance.app

import android.Manifest
import android.app.Notification
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.provider.Settings
import android.provider.Telephony
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Reads money alerts that bank and wallet apps show as notifications (UBL Digital, HBL Mobile,
 * JazzCash, Easypaisa and others). Chats, email and every other app are ignored, and so are
 * one-time codes. Only works after the person turns on notification access for Mehar Finance.
 */
class BankNotifyListener : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        try {
            handle(sbn)
        } catch (_: Exception) {
        }
    }

    private fun handle(sbn: StatusBarNotification) {
        val ctx = applicationContext
        val pkg = sbn.packageName ?: return
        if (pkg == ctx.packageName || pkg in SKIP) return
        if (!BankSmsReceiver.isOn(ctx)) return
        val n = sbn.notification ?: return
        if ((n.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
        val ex = n.extras ?: return
        val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
        val big = ex.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
        val text = if (big.isNotEmpty()) big else (ex.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: "")
        if (text.isEmpty()) return

        val smsApp = isSmsApp(ctx, pkg)
        if (smsApp) {
            // SMS are read directly when the SMS permission is on; the messages app is only a fallback.
            if (ctx.checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED) return
            if (!BankSmsReceiver.isMoney(text)) return
            BankSmsReceiver.add(ctx, title, text, sbn.postTime, false, "sms")
            return
        }
        val label = appLabel(ctx, n, pkg)
        if (!MONEY_APP.containsMatchIn(pkg) && !MONEY_APP.containsMatchIn(label) && !MONEY_TITLE.containsMatchIn(title)) return
        val body = if (title.isNotEmpty() && !text.startsWith(title)) "$title. $text" else text
        if (!BankSmsReceiver.isMoney(body)) return
        BankSmsReceiver.add(ctx, label, body, sbn.postTime, false, "app")
    }

    companion object {
        private val SKIP = setOf(
            "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "com.facebook.orca", "com.facebook.katana",
            "com.facebook.lite", "com.instagram.android", "com.imo.android.imoim", "org.thoughtcrime.securesms",
            "com.viber.voip", "com.snapchat.android", "com.google.android.gm", "com.microsoft.office.outlook",
            "com.android.email", "com.samsung.android.email.provider", "com.google.android.youtube", "com.zhiliaoapp.musically",
            "com.daraz.android", "com.android.vending", "com.android.chrome", "com.google.android.googlequicksearchbox"
        )
        private val SMS_APPS = setOf(
            "com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms",
            "com.android.messaging", "com.oneplus.mms", "com.coloros.mms", "com.transsion.messaging"
        )
        private val MONEY_APP = Regex(
            "(?i)(bank|pay|cash|wallet|financ|digital|ubl|hbl|mcb|meezan|alfalah|allied|askari|faysal|habib|soneri|nbp|" +
                "\\bbop\\b|jsbl|js bank|sadapay|nayapay|easypaisa|jazz|konnect|upaisa|zindigi|raast|mobilink|silkbank|" +
                "dubai islamic|standard chartered|bankislami|albaraka|samba|summit|sindh|khyber|finja|mobicash|telenor)"
        )
        private val MONEY_TITLE = Regex("(?i)(transaction|debit|credit|fund transfer|payment received|money received)")

        @Volatile private var defSms: String? = null
        @Volatile private var defSmsAt = 0L
        // getDefaultSmsPackage() runs a heavy queryIntentActivities (allocates a list of ALL apps)
        // and was being called on EVERY notification. Cache it for an hour — it almost never changes.
        private fun defaultSms(ctx: Context): String? {
            val now = System.currentTimeMillis()
            if (now - defSmsAt > 3600000L) { defSmsAt = now; defSms = try { Telephony.Sms.getDefaultSmsPackage(ctx) } catch (_: Throwable) { null } }
            return defSms
        }
        fun isSmsApp(ctx: Context, pkg: String): Boolean = pkg in SMS_APPS || pkg == defaultSms(ctx)

        @Suppress("DEPRECATION")
        private fun appLabel(ctx: Context, n: Notification, pkg: String): String {
            val pm = ctx.packageManager
            try {
                val info = n.extras.getParcelable<ApplicationInfo>("android.appInfo")
                if (info != null) return pm.getApplicationLabel(info).toString()
            } catch (_: Exception) {
            }
            return try {
                pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
            } catch (_: Exception) {
                pkg
            }
        }

        fun enabled(ctx: Context): Boolean {
            val list = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners") ?: return false
            return list.split(':').any { it.startsWith(ctx.packageName + "/") }
        }
    }
}
