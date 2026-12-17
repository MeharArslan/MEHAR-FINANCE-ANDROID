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
            add(context, from, body, System.currentTimeMillis(), false, "sms")
        }
    }

    companion object {
        private const val PREFS = "bank_sms"
        private val AMOUNT = Regex("(?i)((rs|pkr|amt|amount)\\.?\\s*[:=]?\\s*[0-9][0-9,]*(\\.[0-9]{1,2})?|[0-9][0-9,]{2,}(\\.[0-9]{1,2})?\\s*(rs|pkr))")
        private val ACTION = Regex("(?i)(credit|debit|received|sent|transfer|withdr|deposit|paid|purchase|cash ?in|cash ?out|deducted|ibft|raast|funds|atm|pos |payment|charged|refund|reversed|txn|transaction|bill|due)")
        private val SECRET = Regex("(?i)(otp|one.time|password|pin code|verification code|do not share|activation code)")
        private val ASK = Regex("(?i)(cash ?back|offer|discount|% off|reward|bonus|\\bwin\\b|jeet|lucky|promo|chance|apply now|get loan|click here|download app|subscribe|ya zyada|ya ziada|up ?to rs|t&c|terms apply|limited time)")
        private val DONE = Regex("(?i)(debited|credited|received|has been|sent to|transferred|withdrawn|charged|deducted|paid (to|at|for)|deposited|successful)")

        fun isMoney(body: String): Boolean = AMOUNT.containsMatchIn(body) && ACTION.containsMatchIn(body) && !SECRET.containsMatchIn(body) &&
            (!ASK.containsMatchIn(body) || DONE.containsMatchIn(body))

        /** Accounts the person marked as not theirs (a name like "ATIF ALI" or an ending like "*0863"). */
        fun isIgnored(context: Context, body: String): Boolean {
            val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("ignore", "[]") ?: "[]"
            val list = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
            val low = body.lowercase()
            for (i in 0 until list.length()) {
                val k = list.optString(i).trim().lowercase()
                if (k.length >= 3 && low.contains(k)) return true
            }
            return false
        }

        fun setIgnore(context: Context, json: String) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("ignore", json).apply()
        }

        fun setOn(context: Context, on: Boolean) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", on).apply()
        }

        fun isOn(context: Context): Boolean = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("on", false)

        private val IN_WORDS = Regex("(?i)(received|credited|deposited|cash ?in|refund|reversed)")

        /** Keeps one money message for the app. The same text is kept only once, whichever way it arrived. */
        @Synchronized
        fun add(context: Context, from: String, body: String, at: Long, quiet: Boolean = false, via: String = "sms") {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            if (isIgnored(context, body)) return
            val sig = body.replace(Regex("\\s+"), " ").trim().hashCode().toString()
            val seen = try { JSONArray(prefs.getString("sigs", "[]")) } catch (_: Exception) { JSONArray() }
            for (i in 0 until seen.length()) if (seen.optString(i) == sig) return
            seen.put(sig)
            val keepSigs = JSONArray()
            for (i in maxOf(0, seen.length() - 300) until seen.length()) keepSigs.put(seen.get(i))
            val list = try { JSONArray(prefs.getString("list", "[]")) } catch (_: Exception) { JSONArray() }
            val item = JSONObject()
            item.put("from", from.take(40))
            item.put("body", body.take(1500))
            item.put("at", at)
            item.put("via", via)
            list.put(item)
            val keep = JSONArray()
            for (i in maxOf(0, list.length() - 80) until list.length()) keep.put(list.get(i))
            prefs.edit()
                .putString("list", keep.toString())
                .putString("sigs", keepSigs.toString())
                .putLong("seen", maxOf(prefs.getLong("seen", 0L), at))
                .apply()
            if (quiet) return
            val open = MainActivity.bankArrived()
            val amount = AMOUNT.find(body)?.value?.trim() ?: "Bank alert"
            val title = if (IN_WORDS.containsMatchIn(body)) "Money in: $amount" else "Money out: $amount"
            val text = if (open) "Added to Mehar Finance." else "Saved. Mehar Finance adds it to your balance as soon as the app opens."
            Reminders.notify(context, "banksms@$at", title, text, "#/history")
        }

        /** Bank SMS in the inbox newer than [since] that the live listener missed (phone asleep, app stopped). */
        fun scanInbox(context: Context, since: Long): Int {
            var found = 0
            try {
                val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                val from = maxOf(since, prefs.getLong("scanned", 0L) - 600_000L)
                val c = context.contentResolver.query(
                    Telephony.Sms.Inbox.CONTENT_URI,
                    arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE),
                    Telephony.Sms.DATE + " > ?", arrayOf(from.toString()), Telephony.Sms.DATE + " ASC LIMIT 400"
                ) ?: return 0
                c.use {
                    while (it.moveToNext()) {
                        val body = it.getString(1) ?: continue
                        if (!isMoney(body)) continue
                        add(context, it.getString(0) ?: "", body, it.getLong(2), true, "sms")
                        found++
                    }
                }
                prefs.edit().putLong("scanned", System.currentTimeMillis()).apply()
            } catch (_: Exception) {
            }
            return found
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
