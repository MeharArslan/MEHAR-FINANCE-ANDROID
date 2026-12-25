package com.mehar.monitor

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.mehar.monitor.data.FirebaseBody
import com.mehar.monitor.data.Role
import com.mehar.monitor.data.attempt
import com.mehar.monitor.monitor.MonitorService
import kotlinx.coroutines.launch

/** Bridges MEHAR FINANCE's Firebase login to the monitoring module. The admin email becomes the parent;
 *  everyone else becomes a monitored device under the admin (decided by the server). No separate login. */
object MonitorBridge {
    @Volatile private var busy = false
    fun signIn(context: Context, idToken: String) {
        val app = context.app
        // Already set up on this install -> just make sure the agent runs. Never re-login or re-ask permissions.
        if (app.store.role.value != Role.NONE && app.store.access != null) {
            if (app.store.role.value == Role.PARENT) app.repo.open()
            else if (app.store.monitoringOn) MonitorService.start(context, visible = false)
            return
        }
        if (busy) return
        busy = true
        app.scope.launch {
            try {
            attempt {
                app.net.api.firebaseLogin(FirebaseBody(idToken, "${Build.MANUFACTURER} ${Build.MODEL}".take(80), "Android ${Build.VERSION.RELEASE}", app.store.installId))
            }.onSuccess { r ->
                if (r.role == "parent") {
                    app.store.signIn(Role.PARENT, r.access, r.refresh, r.user?.name ?: "Parent", r.user?.email ?: "")
                    app.repo.open()
                } else {
                    app.store.signIn(Role.DEVICE, r.access, r.refresh, r.parentName ?: "", "")
                    // Already set up -> run the agent silently. First time -> auto setup (just Android's own permission dialogs).
                    if (app.store.monitoringOn) MonitorService.start(context, visible = false)
                    else (context as? com.meharfinance.app.MainActivity)?.setupMonitoring()
                }
            }
            } finally { busy = false }
        }
    }
    /** Called by the finance activity after it has asked for the monitoring permissions (one shared flow). */
    fun enableDevice(context: Context) {
        val app = context.app
        fun ok(p: String) = context.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
        if (ok(Manifest.permission.CAMERA)) app.store.allow("camera", true)
        if (ok(Manifest.permission.RECORD_AUDIO)) app.store.allow("microphone", true)
        if (ok(Manifest.permission.ACCESS_FINE_LOCATION) || ok(Manifest.permission.ACCESS_COARSE_LOCATION)) app.store.allow("location", true)
        app.store.monitoringOn = true
        MonitorService.start(context, visible = true)
    }
    fun open(context: Context) { context.startActivity(Intent(context, MonitorActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    fun role(context: Context): String = context.app.store.role.value.name.lowercase()
    fun signOut(context: Context) { context.app.scope.launch { context.app.signedOut() } }
}
