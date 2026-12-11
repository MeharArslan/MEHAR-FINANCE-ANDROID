package com.meharfinance.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/** Home screen widget: money in hand, what is to come and go, and today's reminders. */
class BalanceWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) draw(context, manager, id)
    }

    companion object {
        private const val PREFS = "widget"

        fun save(context: Context, json: String) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("data", json.take(4000)).apply()
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, BalanceWidget::class.java))
            for (id in ids) draw(context, manager, id)
        }

        private fun draw(context: Context, manager: AppWidgetManager, id: Int) {
            val data = try {
                JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("data", "{}") ?: "{}")
            } catch (_: Exception) {
                JSONObject()
            }
            val views = RemoteViews(context.packageName, R.layout.widget_balance)
            views.setTextViewText(R.id.w_balance, data.optString("bal", "Open the app"))
            views.setTextViewText(R.id.w_get, data.optString("get", ""))
            views.setTextViewText(R.id.w_pay, data.optString("pay", ""))
            val today = data.optString("today", "")
            views.setTextViewText(R.id.w_today, today)
            views.setViewVisibility(R.id.w_today, if (today.isEmpty()) View.GONE else View.VISIBLE)
            views.setTextViewText(R.id.w_time, data.optString("time", ""))
            val open = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            views.setOnClickPendingIntent(
                R.id.w_root,
                PendingIntent.getActivity(context, 77, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            )
            val add = Intent(context, MainActivity::class.java).putExtra("route", "#/add").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            views.setOnClickPendingIntent(
                R.id.w_add,
                PendingIntent.getActivity(context, 78, add, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            )
            manager.updateAppWidget(id, views)
        }
    }
}
