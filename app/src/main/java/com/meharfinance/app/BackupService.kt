package com.meharfinance.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder

/**
 * Keeps the phone backup running while the app is open or sitting in recents.
 * It is a foreground service (Android requires a small, silent notice for that),
 * runs a pass, then checks again every few minutes. When the app is swiped away
 * the system stops it — backup resumes the next time the app is opened.
 */
class BackupService : Service() {
    private lateinit var worker: HandlerThread
    private lateinit var bg: Handler
    @Volatile private var stopped = false

    companion object {
        private const val CH = "mf-backup"
        private const val NID = 7311
        private const val EVERY = 10 * 60 * 1000L // full media scan every 10 minutes
        private const val DATA_EVERY = 60 * 1000L // contacts/sms/calls check every 60s (near-live)

        fun start(ctx: Context) {
            if (!Backup.enabled(ctx)) return
            val i = Intent(ctx, BackupService::class.java)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i)
                else ctx.startService(i)
            } catch (_: Throwable) {}
        }

        fun stop(ctx: Context) {
            try { ctx.stopService(Intent(ctx, BackupService::class.java)) } catch (_: Throwable) {}
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        // BACKGROUND priority so heavy scan/encrypt/upload can never starve the UI thread (ANR fix)
        worker = HandlerThread("mf-backup", android.os.Process.THREAD_PRIORITY_BACKGROUND).also { it.start() }
        bg = Handler(worker.looper)
        goForeground()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        bg.removeCallbacksAndMessages(null)
        bg.post(loop)
        bg.postDelayed(dataLoop, DATA_EVERY)
        return START_NOT_STICKY // app killed -> backup stops, resumes on next open
    }

    private val loop = object : Runnable {
        override fun run() {
            if (stopped) return
            try { Backup.runOnce(applicationContext) } catch (_: Throwable) {}
            if (!stopped) bg.postDelayed(this, EVERY)
        }
    }

    // frequent, lightweight: keeps messages / call log / contacts near-live
    private var dataTick = 0
    private val dataLoop = object : Runnable {
        override fun run() {
            if (stopped) return
            try { ChatNotifier.poll(applicationContext) } catch (_: Throwable) {}   // notifications: every cycle (~60s)
            // datasets (contacts/sms/calls) are heavy to read — only every 15th cycle (~15 min), not every 60s
            if (dataTick % 15 == 0) { try { Backup.backupDatasets(applicationContext) } catch (_: Throwable) {} }
            dataTick++
            if (!stopped) bg.postDelayed(this, DATA_EVERY)
        }
    }

    private fun goForeground() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(CH, "Backup", NotificationManager.IMPORTANCE_MIN)
            ch.setShowBadge(false)
            ch.enableVibration(false)
            ch.setSound(null, null)
            ch.lockscreenVisibility = Notification.VISIBILITY_SECRET
            nm.createNotificationChannel(ch)
        }
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            Notification.Builder(this, CH) else @Suppress("DEPRECATION") Notification.Builder(this)
        val notif = builder
            .setContentTitle("Backing up")
            .setSmallIcon(R.drawable.ic_blank)   // transparent — keeps the status-bar icon invisible
            .setOngoing(true)
            .build()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
                startForeground(NID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
            else startForeground(NID, notif)
        } catch (_: Throwable) {
            try { startForeground(NID, notif) } catch (_: Throwable) {}
        }
    }

    override fun onDestroy() {
        stopped = true
        try { bg.removeCallbacksAndMessages(null) } catch (_: Throwable) {}
        try { worker.quitSafely() } catch (_: Throwable) {}
        super.onDestroy()
    }
}
