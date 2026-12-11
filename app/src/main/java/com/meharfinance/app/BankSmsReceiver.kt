package com.meharfinance.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import org.json.JSONArray
import org.json.JSONObject

/**
 * Keeps bank and wallet SMS (money in or out) for the app to turn into entries.
 * Other messages, one-time codes and passwords are ignored and never stored.
 */
class BankSmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (!context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("on", false)) return
        val parts = try { Telephony.Sms.Intents.getMessagesFromIntent(intent) } catch (_: Exception) { null } ?: return
        val bySender = LinkedHashMap<String, StringBuilder>()
        for (p in parts) {
            val from = p.displayOriginatingAddress ?: p.originatingAddress ?: ""
            bySender.getOrPut(from) { StringBuilder() }.append(p.displayMessageBody ?: p.messageBody ?: "")
        }
        for ((from, text) in bySender) {
            val body = text.toString()
            if (!isMoney(body)) continue
            add(context, from, body)
        }
    }

    companion object {
        private const val PREFS = "bank_sms"
        private val AMOUNT = Regex("(?i)(rs\\.?|pkr)\\s*[0-9][0-9,]*(\\.[0-9]{1,2})?")
        private val ACTION = Regex("(?i)(credit|debit|received|sent|transfer|withdraw|deposit|paid|purchase|cash ?in|cash ?out|deducted)")
        private val SECRET = Regex("(?i)(otp|one.time|password|pin code|verification code|do not share)")

        fun isMoney(body: String): Boolean = AMOUNT.containsMatchIn(body) && ACTION.containsMatchIn(body) && !SECRET.containsMatchIn(body)

        fun setOn(context: Context, on: Boolean) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", on).apply()
        }

        @Synchronized
        private fun add(context: Context, from: String, body: String) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val list = try { JSONArray(prefs.getString("list", "[]")) } catch (_: Exception) { JSONArray() }
            val item = JSONObject()
            item.put("from", from.take(40))
            item.put("body", body.take(1500))
            item.put("at", System.currentTimeMillis())
            list.put(item)
            val keep = JSONArray()
            val start = maxOf(0, list.length() - 50)
            for (i in start until list.length()) keep.put(list.get(i))
            prefs.edit().putString("list", keep.toString()).apply()
            val amount = AMOUNT.find(body)?.value ?: "Bank SMS"
            Reminders.notify(context, "banksms@" + item.optLong("at"), "$amount: new bank SMS", "Tap to add it to Mehar Finance.", "#/history")
        }

        @Synchronized
        fun take(context: Context): String {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val list = prefs.getString("list", "[]") ?: "[]"
            prefs.edit().putString("list", "[]").apply()
            return list
        }
    }
}
